from pathlib import Path
from fastapi.testclient import TestClient
from tests.doubles.simulated_provider import SimulatedProvider
import pytest

ROOT = Path(__file__).resolve().parents[3]/".github"/"skills"
TOKEN = "a"*32
BODY = {"profile":"GUIDED","sourceText":"Las plantas utilizan la luz."}
HEADERS = {"Authorization":"Bearer "+TOKEN}


def make_client(root=ROOT, provider=None):
    from app.core.config import Settings
    from app.main import create_app
    settings = Settings.from_env({"OLLAMA_MODEL":"test-model:local","AGENT_SERVICE_TOKEN":TOKEN,"SKILL_ROOT":str(root)})
    return TestClient(create_app(settings=settings, provider=provider or SimulatedProvider()))


def test_health_and_openapi():
    with make_client() as client:
        assert client.get("/health").status_code == 200
        paths = client.get("/openapi.json").json()["paths"]
        assert "/api/v1/generate/summary" in paths
        assert "/api/v1/generate/flashcards" in paths


@pytest.mark.parametrize("headers", [{}, {"Authorization":"Bearer wrong"}, {"Authorization":TOKEN}])
def test_internal_auth(headers):
    provider=SimulatedProvider()
    with make_client(provider=provider) as client:
        resp=client.post("/api/v1/generate/summary",json=BODY,headers=headers)
        assert resp.status_code == 401
        assert resp.json()["error"]["code"] == "UNAUTHORIZED_SERVICE"
    assert provider.calls == []


def test_summary_api_returns_compatible_json():
    with make_client() as client:
        result = client.post("/api/v1/generate/summary",json=BODY,headers=HEADERS)
        assert result.status_code==200, result.text
        assert result.json()["metadata"]["profile"]=="GUIDED"
        assert result.json()["payload"]["sourceRefs"][0]["quote"] in BODY["sourceText"]


@pytest.mark.parametrize("body", [{"profile":"adult","sourceText":"SENSITIVE"}, {"profile":"GUIDED","sourceText":12}, {"profile":"GUIDED","sourceText":"SENSITIVE","skillPath":"../../secret"}, {"profile":"GUIDED"}])
def test_invalid_requests_do_not_echo_input(body):
    with make_client() as client:
        response=client.post("/api/v1/generate/summary",json=body,headers=HEADERS)
        assert response.status_code==422
        assert response.json()["error"]["code"]=="INVALID_REQUEST"
        assert "SENSITIVE" not in response.text


def test_missing_skill_unavailable(tmp_path):
    provider = SimulatedProvider()
    with make_client(root=tmp_path,provider=provider) as client:
        assert client.get("/health").status_code == 503
        response=client.post("/api/v1/generate/summary",json=BODY,headers=HEADERS)
        assert response.status_code==503
        assert response.json()["error"]["code"]=="SKILL_UNAVAILABLE"
    assert provider.calls==[]


def test_flashcard_endpoint_and_documented_errors():
    provider=SimulatedProvider({"status":"ok","payload":{"flashcards":[{
        "question":"¿Qué utilizan?", "answer":"Luz", "explanation":"Captan luz.", "sourceRef":{"quote":"Las plantas"}
    }]}})
    with make_client(provider=provider) as client:
        result=client.post("/api/v1/generate/flashcards",json=BODY,headers=HEADERS)
        assert result.status_code==200
        assert result.json()["payload"]["flashcards"][0]["sourceRef"]["quote"]=="Las plantas"
        operation=client.get("/openapi.json").json()["paths"]["/api/v1/generate/flashcards"]["post"]
        assert set(["401","422","502","503","504"]).issubset(operation["responses"])
        assert operation["security"]==[{"InternalServiceToken": []}]


def test_actual_application_fails_closed_when_model_unavailable():
    from app.core.config import Settings
    from app.main import create_app
    # Non-listening loopback endpoint, no external network or simulated provider.
    # Bind a socket without listening to reserve a genuinely unavailable port.
    import socket
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        port=sock.getsockname()[1]
        settings=Settings.from_env({"OLLAMA_MODEL":"test:local","AGENT_SERVICE_TOKEN":TOKEN,"OLLAMA_BASE_URL":f"http://127.0.0.1:{port}"})
        with TestClient(create_app(settings=settings)) as client:
            health=client.get("/health")
            assert health.status_code==503
            reply=client.post("/api/v1/generate/summary",json=BODY,headers=HEADERS)
            assert reply.status_code==503
            assert reply.json()["error"]["code"]=="MODEL_UNAVAILABLE"
