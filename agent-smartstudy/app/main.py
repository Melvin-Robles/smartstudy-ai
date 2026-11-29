"""FastAPI application factory; only tests can explicitly inject a provider."""
from contextlib import asynccontextmanager
from fastapi import FastAPI
from app.core.config import Settings
from app.core.exceptions import AgentError
from app.agents.study_agent import StudyAgent
from app.providers.base import LLMProvider
from app.providers.ollama import OllamaProvider
from app.services.skill_loader import SkillLoader
from app.api.error_handlers import install_error_handlers
from app.api.routes import health, generation


def create_app(settings: Settings | None = None, provider: LLMProvider | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        selected_settings = settings if settings is not None else Settings.from_env()
        selected_provider = provider if provider is not None else OllamaProvider(selected_settings)
        app.state.settings = selected_settings
        app.state.agent = None
        try:
            try:
                skill = SkillLoader(selected_settings.skill_root).load()
            except AgentError:
                # Allow local diagnostics, but generation remains disabled.
                skill = None
            if skill is not None:
                app.state.agent = StudyAgent(selected_settings, skill, selected_provider)
            yield
        finally:
            await selected_provider.aclose()

    app = FastAPI(title="SmartStudyAI Adaptive Study Agent", version="1.0.0",
                  description="API interna de generación educativa local.", lifespan=lifespan)
    install_error_handlers(app)
    app.include_router(health.router)
    app.include_router(generation.router)
    return app


app = create_app()
