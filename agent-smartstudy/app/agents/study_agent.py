"""Orchestrate one authorized skill and at most one inference at a time."""
import asyncio
from threading import Lock

from app.core.config import Settings
from app.core.exceptions import AgentError
from app.providers.base import LLMProvider
from app.schemas.requests import GenerationRequest
from app.schemas.responses import (
    SummaryCandidate, FlashcardsCandidate, SummaryResponse, FlashcardsResponse, GenerationMetadata,
)
from app.services.skill_loader import Skill
from app.services.prompt_builder import PromptBuilder, PROMPT_VERSION
from app.services.content_validator import ContentValidator


class StudyAgent:
    def __init__(self, settings: Settings, skill: Skill, provider: LLMProvider):
        self.settings = settings
        self.skill = skill
        self.provider = provider
        self.builder = PromptBuilder()
        self.validator = ContentValidator()
        self._lock = Lock()

    async def generate_summary(self, request: GenerationRequest) -> SummaryResponse:
        return await self._generate(request, "summary")

    async def generate_flashcards(self, request: GenerationRequest) -> FlashcardsResponse:
        return await self._generate(request, "flashcards")

    async def _generate(self, request: GenerationRequest, task: str):
        source = request.source_text
        if not source.strip():
            raise AgentError("INVALID_REQUEST", "El texto fuente no puede estar vacío.", 422)
        source_error = AgentError("SOURCE_TOO_LONG", "El documento excede el contexto configurado para el modelo.", 422)
        if len(source) > self.settings.max_source_chars:
            raise source_error
        schema = (SummaryCandidate if task == "summary" else FlashcardsCandidate).model_json_schema(by_alias=True)
        messages = self.builder.build(self.skill, request, task, schema)
        # Conservative byte budget plus chat-template overhead. The final model/context
        # must be benchmarked; this is a preflight bound, not an exact tokenizer.
        budget = sum(len(msg["content"].encode("utf-8")) for msg in messages) + 256
        if budget + self.settings.max_output_tokens > self.settings.model_context_size:
            raise source_error
        if not self._lock.acquire(blocking=False):
            raise AgentError("GENERATION_BUSY", "Ya hay una generación en curso. Inténtalo después.", 503)
        try:
            try:
                async with asyncio.timeout(self.settings.model_timeout_seconds):
                    inference = await self.provider.generate(messages, schema)
            except TimeoutError:
                raise AgentError("GENERATION_TIMEOUT", "El modelo superó el tiempo máximo de generación.", 504) from None
            payload = self.validator.validate(inference, task, request.profile, source)
            metadata = GenerationMetadata(
                profile=request.profile, provider=inference.provider, model=inference.model.name,
                modelDigest=inference.model.digest, skill=self.skill.name,
                skillVersion=self.skill.version, skillHash=self.skill.digest, promptVersion=PROMPT_VERSION,
            )
            response_model = SummaryResponse if task == "summary" else FlashcardsResponse
            return response_model(payload=payload, metadata=metadata)
        finally:
            self._lock.release()
