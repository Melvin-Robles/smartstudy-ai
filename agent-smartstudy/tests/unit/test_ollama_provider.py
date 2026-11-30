import asyncio
import json
import httpx
import pytest

MODEL = "test-model:local"
DIGEST = "a"*64
MESSAGES = [{"role":"system","content":"trusted"},{"role":"user","content":"source"}]
SCHEMA = {"type":"object"}


def create_provider(handler, **settings):
    from app.core.config import Settings
    from app.providers.ollama import OllamaProvider
    config = Settings.from_env({"OLLAMA_MODEL":MODEL,"AGENT_SERVICE_TOKEN":"a"*32,**settings})
    return OllamaProvider(config, transport=httpx.MockTransport(handler))


def tags():
    return httpx.Response(200, json={"models":[{"name":MODEL,"model":MODEL,"digest":DIGEST}]})


def chat(**overrides):
    return httpx.Response(200, json={"model":MODEL,"message":{"role":"assistant","content":"{}"},"done":True,"done_reason":"stop",**overrides})


def run(handler, operation="generate"):
    async def scenario():
        provider = create_provider(handler)
        try:
            if operation=="health":
                return await provider.check_health()
            return await provider.generate(MESSAGES,SCHEMA)
        finally:
            await provider.aclose()
    return asyncio.run(scenario())


def test_exact_local_model_and_single_inference():
    calls=[]
    def handler(req):
        assert req.url.host=="127.0.0.1"
        calls.append(req.url.path)
        if req.url.path=="/api/tags":
            return tags()
        body=json.loads(req.content)
        assert body["model"]==MODEL
        assert body["stream"] is False
        assert body["format"]==SCHEMA
        assert body["messages"]==MESSAGES
        assert body["options"]["num_ctx"]==8192
        assert body["options"]["num_predict"]==1536
        return chat()
    response=run(handler)
    assert response.provider=="ollama"
    assert response.model.digest==DIGEST
    assert calls==["/api/tags","/api/chat"]


def test_health_only_reads_model_list():
    calls=[]
    def handler(req):
        calls.append(req.url.path)
        return tags()
    assert run(handler,"health").name==MODEL
    assert calls==["/api/tags"]


@pytest.mark.parametrize("bad", [
    {"models":[]},
    {"models":[{"name":MODEL,"digest":"bad"}]},
    {"models":[{"name":"test:model-cloud","digest":DIGEST}]},
])
def test_missing_model_does_not_infer(bad):
    from app.core.exceptions import AgentError
    calls=[]
    def handler(req):
        calls.append(req.url.path)
        return httpx.Response(200,json=bad)
    with pytest.raises(AgentError) as err:
        run(handler)
    assert err.value.code=="MODEL_UNAVAILABLE"
    assert calls==["/api/tags"]


@pytest.mark.parametrize("exception,code",[(httpx.ConnectError,"MODEL_UNAVAILABLE"),(httpx.ReadTimeout,"GENERATION_TIMEOUT")])
def test_transport_errors(exception,code):
    from app.core.exceptions import AgentError
    def handler(req):
        if req.url.path=="/api/tags":
            return tags()
        raise exception("sensitive source that must not be exposed",request=req)
    with pytest.raises(AgentError) as err:
        run(handler)
    assert err.value.code==code
    assert "sensitive" not in str(err.value)


@pytest.mark.parametrize("response", [
    chat(done=False),
    chat(done_reason="length"),
    chat(model="unexpected"),
    chat(message={"role":"assistant","content":""}),
    httpx.Response(200,content=b"not json"),
    httpx.Response(400,json={"error":"sensitive source"}),
])
def test_invalid_responses_fail_closed(response):
    from app.core.exceptions import AgentError
    def handler(req):
        return tags() if req.url.path=="/api/tags" else response
    with pytest.raises(AgentError) as err:
        run(handler)
    assert err.value.code=="INVALID_GENERATION"
    assert "sensitive" not in str(err.value)


def test_no_redirect_or_external_fallback():
    from app.core.exceptions import AgentError
    calls=[]
    def handler(req):
        calls.append(str(req.url))
        return httpx.Response(302,headers={"Location":"https://remote.example/api"})
    with pytest.raises(AgentError):
        run(handler)
    assert len(calls)==1
    assert calls[0].startswith("http://127.0.0.1:")
