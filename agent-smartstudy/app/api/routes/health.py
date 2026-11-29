from fastapi import APIRouter, Request
from app.core.exceptions import AgentError
from app.schemas.responses import ErrorResponse
import asyncio

router = APIRouter(tags=["health"])


@router.get("/health", summary="Disponibilidad de la skill y modelo local",
            responses={503: {"model": ErrorResponse, "description": "Skill o modelo no disponible"}})
async def health(request: Request):
    agent = request.app.state.agent
    if agent is None:
        raise AgentError("SKILL_UNAVAILABLE", "La skill educativa no está disponible o es inválida.", 503)
    try:
        async with asyncio.timeout(min(5, request.app.state.settings.model_timeout_seconds)):
            await agent.provider.check_health()
    except TimeoutError:
        raise AgentError("MODEL_UNAVAILABLE", "El modelo local no está disponible.", 503) from None
    return {"status": "ready"}
