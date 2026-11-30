"""Stable public errors; never include source text or credentials."""

class AgentError(Exception):
    def __init__(self, code: str, message: str, status: int):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def invalid_generation() -> AgentError:
    return AgentError("INVALID_GENERATION", "La respuesta del modelo no cumple el contrato.", 502)
