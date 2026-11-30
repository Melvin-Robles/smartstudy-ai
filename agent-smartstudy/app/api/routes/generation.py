from fastapi import APIRouter, Depends
from app.api.dependencies import require_service, get_agent
from app.agents.study_agent import StudyAgent
from app.schemas.requests import GenerationRequest
from app.schemas.responses import SummaryResponse, FlashcardsResponse, ErrorResponse

router = APIRouter(
    prefix="/api/v1/generate", tags=["generation"], dependencies=[Depends(require_service)],
    responses={
        401: {"model": ErrorResponse, "description": "Credencial interna inválida"},
        422: {"model": ErrorResponse, "description": "Entrada inválida, evidencia insuficiente o contenido rechazado"},
        502: {"model": ErrorResponse, "description": "Respuesta del modelo inválida"},
        503: {"model": ErrorResponse, "description": "Skill/modelo no disponible o generación ocupada"},
        504: {"model": ErrorResponse, "description": "Timeout de generación"},
    },
)


@router.post("/summary", response_model=SummaryResponse, response_model_exclude_none=True,
             summary="Generar un resumen educativo adaptado")
async def summary(request: GenerationRequest, agent: StudyAgent = Depends(get_agent)):
    return await agent.generate_summary(request)


@router.post("/flashcards", response_model=FlashcardsResponse, response_model_exclude_none=True,
             summary="Generar flashcards educativas adaptadas")
async def flashcards(request: GenerationRequest, agent: StudyAgent = Depends(get_agent)):
    return await agent.generate_flashcards(request)
