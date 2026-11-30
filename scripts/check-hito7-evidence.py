#!/usr/bin/env python3
"""Verifica la carpeta de evidencias del Hito 7 (solo biblioteca estándar, sin red ni inferencia).

Lee los archivos que ya produjo el evaluador y el operador; NO genera, completa ni infiere resultados.
Una evidencia ausente es MISSING, una sin calificar es PENDING y nunca se interpreta como aprobada.

Uso (desde la raíz del repositorio):
    python scripts/check-hito7-evidence.py evaluation-results/<fecha-hora> [--json]

Código de salida: 0 = todos los controles automáticos en PASS (el cierre sigue requiriendo la
aprobación del equipo); 2 = hay controles MISSING, PENDING, FAIL o BLOCKED.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

REGRESSION_LOGS = [
    "pytest.txt", "nest.txt", "angular-core.txt", "karma.txt",
    "pytest-offline.txt", "nest-offline.txt", "angular-core-offline.txt", "karma-offline.txt",
]
SUITE_DIRS = {  # carpeta -> suite esperada en run.json
    "benchmark-first": "benchmark",
    "benchmark-second": "benchmark",
    "formal": "evaluation",
    "security": "security",
    "experiment": "experiment",
}
EXPECTED_CASES = {"benchmark-first": 4, "benchmark-second": 4, "formal": 16, "security": 12, "experiment": 4}
MANUAL_PATTERNS = {
    "Evidencia de versión de Windows/Chrome y estado offline": ["environment*", "entorno*", "windows*", "offline-evidence*"],
    "Checklist de navegador con fecha, alias y resultado": ["browser-checklist*", "checklist*", "navegador*"],
    "Capturas del navegador": ["screenshots", "capturas", "*.png"],
}


def read_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8")), None
    except FileNotFoundError:
        return None, "MISSING"
    except (OSError, ValueError):
        return None, "INVALID"


def check_suite(results: Path, folder: str, suite: str) -> list[dict]:
    out = []
    run, err = read_json(results / folder / "run.json")
    if err:
        return [{"check": f"{folder}/run.json", "status": err, "detail": "archivo ausente o JSON inválido"}]
    detail = f"suite={run.get('suite')} modelo={run.get('model')} estado={run.get('state')}"
    status = "PASS" if run.get("state") == "EXECUTED" and run.get("suite") == suite else (
        "BLOCKED" if run.get("state") == "BLOCKED" else "PENDING" if run.get("state") == "NOT RUN" else "FAIL")
    cases = run.get("cases") or []
    expected = EXPECTED_CASES[folder]
    if status == "PASS" and len(cases) != expected:
        status, detail = "FAIL", detail + f"; casos={len(cases)} (esperados {expected})"
    out.append({"check": f"{folder}/run.json", "status": status, "detail": detail})
    review, err = read_json(results / folder / "review.json")
    if err:
        out.append({"check": f"{folder}/review.json", "status": err, "detail": "ejecuta `grade` tras calificar review.csv"})
    else:
        state = review.get("state")
        out.append({"check": f"{folder}/review.json", "status": "PASS" if state == "PASS" else (state or "INVALID"),
                    "detail": f"estado de calificación humana={state}"})
    return out


def run_checks(results: Path) -> list[dict]:
    checks: list[dict] = []
    for name in REGRESSION_LOGS:
        present = (results / name).is_file() and (results / name).stat().st_size > 0
        checks.append({"check": name, "status": "REVIEW" if present else "MISSING",
                       "detail": "presente; revisa manualmente que no haya FAIL" if present else "no entregado"})
    for folder, suite in SUITE_DIRS.items():
        checks.extend(check_suite(results, folder, suite))
    comparison, err = read_json(results / "comparison.json")
    if err:
        checks.append({"check": "comparison.json", "status": err, "detail": "ejecuta `evaluation compare`"})
    else:
        state = comparison.get("state")
        model = comparison.get("recommended_for_full_evaluation")
        checks.append({"check": "comparison.json", "status": "PASS" if state == "RECOMMENDED" and model else (state or "INVALID"),
                       "detail": f"estado={state} modelo recomendado={model}"})
        models = set()
        for folder in ("formal", "security", "experiment"):
            run, _ = read_json(results / folder / "run.json")
            if run:
                models.add(run.get("model"))
        if models:
            ok = models == {model}
            checks.append({"check": "modelo único en formal/security/experiment", "status": "PASS" if ok else "FAIL",
                           "detail": f"modelos={sorted(map(str, models))} recomendado={model}"})
    e2e, err = read_json(results / "e2e-services.json")
    checks.append({"check": "e2e-services.json", "status": "REVIEW" if not err else err,
                   "detail": "presente; revisa que no contenga FAIL/BLOCKED" if not err else "smoke real no entregado"})
    unavailable = results / "smoke-unavailable.txt"
    checks.append({"check": "smoke-unavailable.txt", "status": "REVIEW" if unavailable.is_file() and unavailable.stat().st_size else "MISSING",
                   "detail": "revisa el código de salida y el resultado"})
    for label, patterns in MANUAL_PATTERNS.items():
        found = [p.name for pattern in patterns for p in results.glob(pattern)]
        checks.append({"check": label, "status": "REVIEW" if found else "MISSING",
                       "detail": ("archivos: " + ", ".join(sorted(set(found))[:5])) if found else "no entregado"})
    return checks


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("results", type=Path, help="carpeta evaluation-results/<fecha-hora>")
    parser.add_argument("--json", action="store_true", help="salida JSON")
    args = parser.parse_args(argv)
    if not args.results.is_dir():
        print(f"La carpeta no existe: {args.results}", file=sys.stderr)
        return 2
    checks = run_checks(args.results)
    # REVIEW = presente, pendiente de revisión humana; no cuenta como aprobado ni como fallo automático.
    blocking = [c for c in checks if c["status"] not in ("PASS", "REVIEW")]
    summary = {"results": str(args.results), "checks": checks, "blocking": len(blocking),
               "verdict": "CRITERIOS AUTOMÁTICOS CUMPLIDOS: falta la revisión humana de los REVIEW y la aprobación del equipo"
               if not blocking else "HITO 7 NO PUEDE CERRARSE: hay evidencias MISSING, PENDING, FAIL o BLOCKED"}
    if args.json:
        print(json.dumps(summary, ensure_ascii=False, indent=2))
    else:
        for c in checks:
            print(f"[{c['status']:<7}] {c['check']} — {c['detail']}")
        print("\n" + summary["verdict"])
    return 0 if not blocking else 2


if __name__ == "__main__":
    sys.exit(main())
