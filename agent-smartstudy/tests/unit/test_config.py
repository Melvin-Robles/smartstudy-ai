from pathlib import Path
import pytest


def test_configuration_defaults_and_explicit_model():
    from app.core.config import Settings
    settings = Settings.from_env({"OLLAMA_MODEL": "test-model:local", "AGENT_SERVICE_TOKEN": "a"*32})
    assert settings.model == "test-model:local"
    assert settings.ollama_base_url == "http://127.0.0.1:11434"
    assert settings.skill_root.is_absolute()
    assert settings.model_timeout_seconds == 180


@pytest.mark.parametrize("url", ["https://ollama.com", "http://192.168.1.2:11434", "http://127.0.0.1:11434/other", "http://user@127.0.0.1:11434", "http://localhost.evil.com"])
def test_reject_non_loopback_or_unsafe_url(url):
    from app.core.config import Settings, ConfigurationError
    with pytest.raises(ConfigurationError):
        Settings.from_env({"OLLAMA_MODEL": "test-model:local", "AGENT_SERVICE_TOKEN": "a"*32, "OLLAMA_BASE_URL": url})


@pytest.mark.parametrize("model", ["", "model:cloud", "model-cloud", "https://remote.example/model"])
def test_reject_invalid_model(model):
    from app.core.config import Settings, ConfigurationError
    with pytest.raises(ConfigurationError):
        Settings.from_env({"OLLAMA_MODEL": model, "AGENT_SERVICE_TOKEN": "a"*32})


def test_reject_short_service_secret():
    from app.core.config import Settings, ConfigurationError
    with pytest.raises(ConfigurationError):
        Settings.from_env({"OLLAMA_MODEL": "test-model:local", "AGENT_SERVICE_TOKEN": "short"})


def test_model_switch_via_configuration_and_secret_not_in_repr():
    from app.core.config import Settings
    token = "a"*32
    initial = Settings.from_env({"OLLAMA_MODEL":"small:local","AGENT_SERVICE_TOKEN":token})
    changed = Settings.from_env({"OLLAMA_MODEL":"balanced:local","AGENT_SERVICE_TOKEN":token})
    assert changed.model != initial.model
    assert token not in repr(initial)


@pytest.mark.parametrize(("setting","value"), [
    ("MODEL_CONTEXT_SIZE","2048"), ("MAX_SOURCE_CHARS","0"),
    ("MODEL_TEMPERATURE","nan"), ("MODEL_TIMEOUT_SECONDS","0"),
    ("SKILL_ROOT","relative/skills"),
])
def test_invalid_runtime_limits(setting,value):
    from app.core.config import Settings, ConfigurationError
    with pytest.raises(ConfigurationError):
        Settings.from_env({"OLLAMA_MODEL":"test:local","AGENT_SERVICE_TOKEN":"a"*32,setting:value})
