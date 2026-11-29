"""Deterministic provider for tests only; never part of runtime configuration."""
import json


class SimulatedProvider:
    def __init__(self, response=None):
        self.response = response
        self.calls = []
        self.closed = False

    async def check_health(self):
        from app.providers.base import ModelIdentity
        return ModelIdentity("test-model:local", "a"*64)

    async def generate(self, messages, schema):
        from app.providers.base import InferenceResult
        self.calls.append((messages, schema))
        body = self.response
        if body is None:
            body = {"status": "ok", "payload": {
                "summary": "Las plantas utilizan la luz.",
                "keyPoints": ["Las plantas utilizan la luz."],
                "sourceRefs": [{"quote": "Las plantas utilizan la luz"}],
            }}
        content = body if isinstance(body, str) else json.dumps(body, ensure_ascii=False)
        return InferenceResult(content, await self.check_health(), "simulated", "stop")

    async def aclose(self):
        self.closed = True
