"""HTTP-only adapter for preinstalled local Ollama models."""
import re
import httpx

from app.core.config import Settings
from app.core.exceptions import AgentError, invalid_generation
from app.providers.base import InferenceResult, ModelIdentity


def unavailable() -> AgentError:
    return AgentError("MODEL_UNAVAILABLE", "El modelo local configurado no está disponible.", 503)


def timed_out() -> AgentError:
    return AgentError("GENERATION_TIMEOUT", "El modelo superó el tiempo máximo de generación.", 504)


class OllamaProvider:
    def __init__(self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None):
        self.settings = settings
        self.client = httpx.AsyncClient(
            base_url=settings.ollama_base_url,
            timeout=httpx.Timeout(settings.model_timeout_seconds, connect=5.0),
            trust_env=False, follow_redirects=False, transport=transport,
        )

    async def check_health(self) -> ModelIdentity:
        """Read the local model catalog only; never download or infer."""
        try:
            response = await self.client.get("/api/tags")
            if response.status_code != 200:
                raise unavailable()
            body = response.json()
            models = body.get("models") if isinstance(body, dict) else None
            if not isinstance(models, list):
                raise unavailable()
            for item in models:
                if not isinstance(item, dict):
                    continue
                name = item.get("name", item.get("model"))
                digest = item.get("digest")
                if name == self.settings.model and isinstance(digest, str):
                    if re.fullmatch(r"(?:sha256:)?[0-9a-fA-F]{64}", digest):
                        return ModelIdentity(name, digest)
            raise unavailable()
        except (httpx.HTTPError, ValueError):
            raise unavailable() from None

    async def generate(self, messages: list[dict[str, str]], schema: dict) -> InferenceResult:
        identity = await self.check_health()
        try:
            response = await self.client.post("/api/chat", json={
                "model": identity.name,
                "messages": messages,
                "stream": False,
                "format": schema,
                "options": {
                    "temperature": self.settings.model_temperature,
                    "num_ctx": self.settings.model_context_size,
                    "num_predict": self.settings.max_output_tokens,
                },
            })
            if response.status_code in (404, 429, 503):
                raise unavailable()
            if response.status_code != 200 or len(response.content) > 1_000_000:
                raise invalid_generation()
            body = response.json()
            if not isinstance(body, dict) or body.get("model") != identity.name or body.get("done") is not True:
                raise invalid_generation()
            message = body.get("message")
            if not isinstance(message, dict) or message.get("role") != "assistant":
                raise invalid_generation()
            content = message.get("content")
            if not isinstance(content, str) or not content.strip() or body.get("done_reason") != "stop":
                raise invalid_generation()
            return InferenceResult(content, identity, "ollama", "stop")
        except httpx.TimeoutException:
            raise timed_out() from None
        except httpx.HTTPError:
            raise unavailable() from None
        except ValueError:
            raise invalid_generation() from None

    async def aclose(self) -> None:
        await self.client.aclose()
