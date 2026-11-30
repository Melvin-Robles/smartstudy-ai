from pydantic import BaseModel, ConfigDict, Field
from app.domain.profiles import Profile


class GenerationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    profile: Profile
    source_text: str = Field(alias="sourceText")
