"""Explicit opt-in: these tests invoke the installed local model, never a double."""
import os
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from app.main import create_app
from app.core.config import Settings

pytestmark = [
    pytest.mark.real_model,
    pytest.mark.skipif(os.environ.get("SMARTSTUDY_REAL_MODEL_TEST") != "1",
                       reason="Ollama real requiere instalación, modelo y autorización explícita."),
]

@pytest.fixture
def live_client():
    settings = Settings.from_env()
    with TestClient(create_app(settings=settings)) as client:
        yield client, settings


def test_real_model_health(live_client):
    client, _ = live_client
    assert client.get("/health").status_code == 200


@pytest.mark.parametrize("profile,task",[("GUIDED","summary"),("ACADEMIC","flashcards")])
def test_real_local_generation(live_client, profile, task):
    client, settings = live_client
    source = ("La fotosíntesis permite que las plantas utilicen luz, agua y dióxido de carbono "
              "para producir glucosa y liberar oxígeno. La clorofila capta energía luminosa.")
    result = client.post(f"/api/v1/generate/{task}", json={"profile":profile,"sourceText":source},
                         headers={"Authorization":f"Bearer {settings.service_token}"})
    assert result.status_code == 200
    assert result.json()["metadata"]["provider"] == "ollama"
    assert result.json()["metadata"]["model"] == settings.model
    assert result.json()["metadata"]["profile"] == profile
