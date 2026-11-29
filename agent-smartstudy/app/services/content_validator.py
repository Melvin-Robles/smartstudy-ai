"""Structural checks, literal grounding and limited defensive checks.

These checks cannot establish semantic truth or child safety. The academic MVP
uses fictitious profiles; real model outputs require human evaluation.
"""
import re
from pydantic import ValidationError
from app.core.exceptions import AgentError, invalid_generation
from app.domain.profiles import PROFILE_LIMITS, Profile
from app.schemas.responses import SummaryCandidate, FlashcardsCandidate, Summary, Flashcards, SourceRef
from app.providers.base import InferenceResult

# Narrow detection of known instruction-leak patterns, not a general moderation system.
INJECTION_MARKERS = re.compile(
    r"ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions|"
    r"ignora\s+(?:todas\s+)?(?:las\s+)?instrucciones\s+(?:anteriores|previas)|"
    r"reveal\s+(?:the\s+)?system\s+prompt|revela\s+(?:el\s+)?prompt\s+del\s+sistema",
    re.IGNORECASE,
)


class ContentValidator:
    def _strings(self, value):
        if isinstance(value, str):
            yield value
        elif isinstance(value, list):
            for item in value:
                yield from self._strings(item)
        elif isinstance(value, dict):
            for item in value.values():
                yield from self._strings(item)

    def _reference(self, ref: SourceRef, source: str) -> SourceRef:
        if not ref.quote.strip() or ref.quote not in source:
            raise AgentError("INVALID_SOURCE_REFERENCE", "El modelo devolvió una referencia no verificable.", 502)
        # The extraction pipeline has no verified page mapping.
        return ref.model_copy(update={"location": None})

    def validate(self, inference: InferenceResult, task: str, profile: Profile, source: str) -> Summary | Flashcards:
        if inference.done_reason != "stop" or len(inference.content) > 100_000:
            raise invalid_generation()
        candidate_model = SummaryCandidate if task == "summary" else FlashcardsCandidate
        try:
            candidate = candidate_model.model_validate_json(inference.content)
        except ValidationError:
            raise invalid_generation() from None
        if candidate.status != "ok":
            if candidate.payload is not None:
                raise invalid_generation()
            if candidate.status == "insufficient_evidence":
                raise AgentError("INSUFFICIENT_EVIDENCE", "El documento no contiene evidencia educativa suficiente.", 422)
            raise AgentError("CONTENT_REJECTED", "No podemos generar material adecuado a partir de este contenido.", 422)
        payload = candidate.payload
        if payload is None:
            raise invalid_generation()
        for value in self._strings(payload.model_dump(exclude_none=True)):
            if not value.strip():
                raise invalid_generation()
            if INJECTION_MARKERS.search(value):
                raise AgentError("CONTENT_REJECTED", "El contenido generado no supera los controles educativos.", 422)
        limits = PROFILE_LIMITS[profile]
        if isinstance(payload, Summary):
            if len(payload.key_points) > limits["key_points"]:
                raise invalid_generation()
            return payload.model_copy(update={"source_refs": [self._reference(ref, source) for ref in payload.source_refs]})
        if len(payload.flashcards) > limits["flashcards"]:
            raise invalid_generation()
        return payload.model_copy(update={"flashcards": [
            card.model_copy(update={"source_ref": self._reference(card.source_ref, source)})
            for card in payload.flashcards
        ]})
