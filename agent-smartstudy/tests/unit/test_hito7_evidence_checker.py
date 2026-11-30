"""Pruebas del verificador de evidencias del Hito 7.

Los archivos creados aquí son fixtures sintéticos que solo ejercitan la lógica del verificador;
no son evidencia de inferencia, calidad educativa ni validación en Windows.
"""
import importlib.util
import json
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[3] / "scripts" / "check-hito7-evidence.py"
spec = importlib.util.spec_from_file_location("check_hito7_evidence", SCRIPT)
checker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(checker)

CASES = {"benchmark-first": 4, "benchmark-second": 4, "formal": 16, "security": 12, "experiment": 4}


def write(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(data if isinstance(data, str) else json.dumps(data), encoding="utf-8")


def populate(root: Path, model: str = "m:1b") -> None:
    for name in checker.REGRESSION_LOGS + ["smoke-unavailable.txt", "environment.txt", "browser-checklist.md"]:
        write(root / name, "contenido")
    write(root / "capturas" / "uno.png", "x")
    write(root / "e2e-services.json", {"state": "EXECUTED"})
    for folder, suite in checker.SUITE_DIRS.items():
        write(root / folder / "run.json", {"suite": suite, "model": model, "state": "EXECUTED", "cases": [{}] * CASES[folder]})
        write(root / folder / "review.json", {"state": "PASS"})
    write(root / "comparison.json", {"state": "RECOMMENDED", "recommended_for_full_evaluation": model})


def statuses(root: Path) -> dict:
    return {c["check"]: c["status"] for c in checker.run_checks(root)}


def test_empty_folder_is_never_approved(tmp_path):
    assert checker.main([str(tmp_path)]) == 2
    assert set(statuses(tmp_path).values()) == {"MISSING"}


def test_missing_folder_fails(tmp_path):
    assert checker.main([str(tmp_path / "no-existe")]) == 2


def test_complete_synthetic_structure_still_requires_human_review(tmp_path, capsys):
    populate(tmp_path)
    assert checker.main([str(tmp_path)]) == 0
    assert "revisión humana" in capsys.readouterr().out


def test_pending_or_blocked_runs_block_closure(tmp_path):
    populate(tmp_path)
    write(tmp_path / "formal" / "run.json", {"suite": "evaluation", "model": "m:1b", "state": "NOT RUN", "cases": [{}] * 16})
    write(tmp_path / "security" / "run.json", {"suite": "security", "model": "m:1b", "state": "BLOCKED", "cases": [{}] * 12})
    result = statuses(tmp_path)
    assert result["formal/run.json"] == "PENDING"
    assert result["security/run.json"] == "BLOCKED"
    assert checker.main([str(tmp_path)]) == 2


def test_ungraded_review_is_pending(tmp_path):
    populate(tmp_path)
    write(tmp_path / "experiment" / "review.json", {"state": "PENDING"})
    assert statuses(tmp_path)["experiment/review.json"] == "PENDING"


def test_wrong_case_count_or_suite_fails(tmp_path):
    populate(tmp_path)
    write(tmp_path / "formal" / "run.json", {"suite": "evaluation", "model": "m:1b", "state": "EXECUTED", "cases": [{}] * 15})
    write(tmp_path / "security" / "run.json", {"suite": "benchmark", "model": "m:1b", "state": "EXECUTED", "cases": [{}] * 12})
    result = statuses(tmp_path)
    assert result["formal/run.json"] == "FAIL"
    assert result["security/run.json"] == "FAIL"


def test_different_models_across_formal_suites_fail(tmp_path):
    populate(tmp_path)
    write(tmp_path / "experiment" / "run.json", {"suite": "experiment", "model": "otro:3b", "state": "EXECUTED", "cases": [{}] * 4})
    assert statuses(tmp_path)["modelo único en formal/security/experiment"] == "FAIL"


def test_comparison_without_recommendation_blocks(tmp_path):
    populate(tmp_path)
    write(tmp_path / "comparison.json", {"state": "NO_ELIGIBLE_MODEL", "recommended_for_full_evaluation": None})
    assert statuses(tmp_path)["comparison.json"] == "NO_ELIGIBLE_MODEL"
