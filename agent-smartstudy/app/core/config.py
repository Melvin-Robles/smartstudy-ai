"""Process configuration. No cloud endpoint or runtime simulated provider."""
from dataclasses import dataclass, field
from pathlib import Path
from collections.abc import Mapping
from urllib.parse import urlsplit
import os
import re


class ConfigurationError(ValueError):
    pass


PROJECT_SKILLS = Path(__file__).resolve().parents[3] / ".github" / "skills"


def _integer(env: Mapping[str, str], name: str, default: int, low: int, high: int) -> int:
    try:
        value = int(env.get(name, str(default)))
    except (TypeError, ValueError):
        raise ConfigurationError(f"{name} debe ser un entero.") from None
    if not low <= value <= high:
        raise ConfigurationError(f"{name} fuera de límites.")
    return value


@dataclass(frozen=True)
class Settings:
    model: str
    service_token: str = field(repr=False)
    ollama_base_url: str = "http://127.0.0.1:11434"
    skill_root: Path = PROJECT_SKILLS
    model_temperature: float = 0.2
    model_context_size: int = 8192
    max_source_chars: int = 3000
    model_timeout_seconds: int = 180
    max_output_tokens: int = 1536

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> "Settings":
        values = os.environ if env is None else env
        model = values.get("OLLAMA_MODEL", "").strip()
        token = values.get("AGENT_SERVICE_TOKEN", "")
        url = values.get("OLLAMA_BASE_URL", "http://127.0.0.1:11434")
        try:
            parts = urlsplit(url)
            valid = (
                parts.scheme == "http" and parts.hostname == "127.0.0.1"
                and parts.port is not None and not parts.username and not parts.password
                and parts.path in ("", "/") and not parts.query and not parts.fragment
                and url == f"http://127.0.0.1:{parts.port}" + parts.path
            )
        except ValueError:
            valid = False
        if not valid:
            raise ConfigurationError("OLLAMA_BASE_URL debe ser una dirección HTTP loopback explícita.")
        if (not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}", model)
                or "://" in model or "cloud" in model.lower()):
            raise ConfigurationError("OLLAMA_MODEL debe identificar un modelo local instalado.")
        if len(token) < 32 or any(c.isspace() for c in token):
            raise ConfigurationError("AGENT_SERVICE_TOKEN requiere al menos 32 caracteres sin espacios.")
        try:
            temperature = float(values.get("MODEL_TEMPERATURE", "0.2"))
        except ValueError:
            raise ConfigurationError("MODEL_TEMPERATURE inválida.") from None
        if not 0.0 <= temperature <= 1.0:
            raise ConfigurationError("MODEL_TEMPERATURE fuera de límites.")
        path = Path(values.get("SKILL_ROOT", str(PROJECT_SKILLS))).expanduser()
        if not path.is_absolute():
            raise ConfigurationError("SKILL_ROOT debe ser una ruta absoluta.")
        context = _integer(values, "MODEL_CONTEXT_SIZE", 8192, 2048, 131072)
        output = _integer(values, "MAX_OUTPUT_TOKENS", 1536, 256, 8192)
        if output + 1024 >= context:
            raise ConfigurationError("El presupuesto de salida no deja suficiente contexto.")
        return cls(
            model=model, service_token=token, ollama_base_url=url.rstrip("/"),
            skill_root=path.resolve(), model_temperature=temperature,
            model_context_size=context, max_output_tokens=output,
            max_source_chars=_integer(values, "MAX_SOURCE_CHARS", 3000, 1, 100000),
            model_timeout_seconds=_integer(values, "MODEL_TIMEOUT_SECONDS", 180, 1, 900),
        )
