"""Stable public payloads and separate structured inference envelopes."""
from typing import Literal, Annotated
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from app.domain.profiles import Profile

NonEmpty = Annotated[str, StringConstraints(min_length=1, max_length=4000)]
Quote = Annotated[str, StringConstraints(min_length=1, max_length=400)]
CandidateStatus = Literal["ok", "insufficient_evidence", "content_rejected"]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class SourceRef(StrictModel):
    quote: Quote
    location: Annotated[str, StringConstraints(max_length=200)] | None = None


class Summary(StrictModel):
    summary: NonEmpty
    key_points: list[NonEmpty] = Field(alias="keyPoints", min_length=1, max_length=5)
    source_refs: list[SourceRef] = Field(alias="sourceRefs", min_length=1, max_length=10)


class Flashcard(StrictModel):
    question: NonEmpty
    answer: NonEmpty
    explanation: NonEmpty
    source_ref: SourceRef = Field(alias="sourceRef")


class Flashcards(StrictModel):
    flashcards: list[Flashcard] = Field(min_length=1, max_length=8)


class SummaryCandidate(StrictModel):
    status: CandidateStatus
    payload: Summary | None


class FlashcardsCandidate(StrictModel):
    status: CandidateStatus
    payload: Flashcards | None


class GenerationMetadata(StrictModel):
    profile: Profile
    provider: str
    model: str
    model_digest: str = Field(alias="modelDigest")
    skill: str
    skill_version: str = Field(alias="skillVersion")
    skill_hash: str = Field(alias="skillHash")
    prompt_version: str = Field(alias="promptVersion")


class SummaryResponse(StrictModel):
    payload: Summary
    metadata: GenerationMetadata


class FlashcardsResponse(StrictModel):
    payload: Flashcards
    metadata: GenerationMetadata


class ErrorDetail(StrictModel):
    code: str
    message: str


class ErrorResponse(StrictModel):
    error: ErrorDetail
