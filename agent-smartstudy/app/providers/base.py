"""Provider port independent of HTTP and the selected language model."""
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class ModelIdentity:
    name: str
    digest: str


@dataclass(frozen=True)
class InferenceResult:
    content: str
    model: ModelIdentity
    provider: str
    done_reason: str


class LLMProvider(Protocol):
    async def check_health(self) -> ModelIdentity: ...
    async def generate(self, messages: list[dict[str, str]], schema: dict) -> InferenceResult: ...
    async def aclose(self) -> None: ...
