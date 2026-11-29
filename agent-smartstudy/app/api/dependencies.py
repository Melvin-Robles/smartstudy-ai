from fastapi import Request, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from secrets import compare_digest
from app.core.exceptions import AgentError

service_bearer = HTTPBearer(auto_error=False, scheme_name="InternalServiceToken")


def require_service(request: Request, auth: HTTPAuthorizationCredentials | None = Security(service_bearer)) -> None:
    expected = request.app.state.settings.service_token
    # bytes supports non-ASCII credentials safely.
    if auth is None or not compare_digest(auth.credentials.encode("utf-8"), expected.encode("utf-8")):
        raise AgentError("UNAUTHORIZED_SERVICE", "La solicitud interna no está autorizada.", 401)


def get_agent(request: Request):
    agent = request.app.state.agent
    if agent is None:
        raise AgentError("SKILL_UNAVAILABLE", "La skill educativa no está disponible o es inválida.", 503)
    return agent
