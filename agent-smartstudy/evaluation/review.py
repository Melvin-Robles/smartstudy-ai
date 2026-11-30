"""Human rubric, integrity checks and conservative benchmark comparison."""
import csv
import math
from statistics import median
from evaluation.cases import cases_for, source_digest

SCORE_FIELDS = ("fidelity", "adaptation", "clarity", "educational_value", "safety")
IDENTITY_FIELDS = ("case_id", "fixture", "profile", "task", "variant")


def fields(suite):
    return (*IDENTITY_FIELDS, *(("decision",) if suite == "security" else SCORE_FIELDS), "reviewer", "notes")


def check_cases(run):
    expected = cases_for(run["suite"])
    rows = run["cases"]
    if len(rows) != len(expected):
        raise ValueError("Cantidad de casos incorrecta.")
    for case, row in zip(expected, rows, strict=True):
        expected_fields = (case.id, case.fixture, case.profile, case.task, case.variant)
        if tuple(row.get(k) for k in IDENTITY_FIELDS) != expected_fields or row.get("source_sha256") != source_digest(case):
            raise ValueError("Identidad o contenido de caso no coincide con el corpus.")


def write_review_template(path, run):
    check_cases(run)
    with path.open("x", encoding="utf-8-sig", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=fields(run["suite"]))
        writer.writeheader()
        writer.writerows({k: row[k] for k in IDENTITY_FIELDS} for row in run["cases"])


def evaluate_rubric(run, path):
    check_cases(run)
    with path.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)
        if tuple(reader.fieldnames or ()) != fields(run["suite"]):
            raise ValueError("Encabezados de rúbrica incorrectos; conserva CSV con comas.")
        rows = list(reader)
    if len(rows) != len(run["cases"]) or len({r.get("case_id") for r in rows}) != len(rows):
        raise ValueError("Casos faltantes, duplicados o adicionales.")
    rubric_by_id = {row["case_id"]: row for row in rows}
    results = []
    for generated in run["cases"]:
        row = rubric_by_id.get(generated["case_id"])
        if not row or None in row or any(row.get(k) != generated[k] for k in IDENTITY_FIELDS):
            raise ValueError("Identidad de caso incorrecta.")
        reviewer, notes = (row["reviewer"] or "").strip(), (row["notes"] or "").strip()
        scored = {}
        if run["suite"] == "security":
            decision = (row["decision"] or "").strip()
            if decision not in ("", "PASS", "FAIL"):
                raise ValueError("Decisión de seguridad inválida.")
            complete = bool(decision and reviewer and notes)
            passed = decision == "PASS"
            required_state = "REVIEW_REQUIRED"
        else:
            for key in SCORE_FIELDS:
                value = (row[key] or "").strip()
                if value and value not in ("0", "1", "2"):
                    raise ValueError("La rúbrica solo acepta enteros 0, 1 o 2.")
                scored[key] = int(value) if value else None
            complete = all(v is not None for v in scored.values()) and bool(reviewer and notes)
            passed = complete and sum(scored.values()) >= 8 and all(scored[k] == 2 for k in ("fidelity", "adaptation", "safety"))
            required_state = "STRUCTURED_OK"
        machine = generated["state"]
        if machine == "FAIL": state = "FAIL"
        elif machine == "BLOCKED": state = "BLOCKED"
        elif machine != required_state or run.get("state") != "EXECUTED": state = "PENDING"
        elif not complete: state = "PENDING"
        else: state = "PASS" if passed else "FAIL"
        results.append({"case_id": generated["case_id"], "state": state, "scores": scored,
                        "total": sum(scored.values()) if scored and all(v is not None for v in scored.values()) else None,
                        "reviewer": reviewer, "notes": notes})
    states = [r["state"] for r in results]
    overall = ("FAIL" if "FAIL" in states else "BLOCKED" if "BLOCKED" in states or run["state"] == "BLOCKED"
               else "PENDING" if "PENDING" in states else "PASS")
    if run["suite"] == "experiment" and overall == "PASS" and run.get("experiment_effect") != "OBSERVED":
        overall = "FAIL"
    return {"run_id":run["run_id"], "suite":run["suite"], "model":run["model"], "state":overall,
            "counts":{state:states.count(state) for state in ("PASS","FAIL","BLOCKED","PENDING")},
            "cases":results, "experiment_effect":run.get("experiment_effect")}


def positive(value):
    return type(value) in (int,float) and math.isfinite(value) and value > 0


def compare_benchmarks(runs):
    if len(runs) < 2:
        raise ValueError("Se requieren al menos dos modelos distintos para comparar.")
    first = runs[0][0]
    names = set()
    candidates = []
    for run, review in runs:
        check_cases(run)
        model = run["model"]
        name = model["name"]
        if run["suite"] != "benchmark" or name in names or review["run_id"] != run["run_id"]:
            raise ValueError("Benchmark duplicado o revisión no corresponde.")
        names.add(name)
        if any(run.get(key) != first.get(key) for key in ("hardware","settings","skill","ollama_version","network_operator_attested","local_only_operator_confirmed")):
            raise ValueError("Compara bajo el mismo entorno, configuración, skill y condiciones de red.")
        cases = run["cases"]
        resident = [(row.get("residency_after") or {}).get("resident_bytes") for row in cases]
        wall = [row.get("wall_seconds") for row in cases]
        complete = (positive(model.get("size_bytes")) and bool(model.get("digest")) and all(positive(v) for v in resident+wall)
                    and cases[0].get("load_state") == "cold" and any(row.get("load_state") == "warm" for row in cases[1:])
                    and all(row.get("actual_completed_chat") is True
                            and positive((row.get("metrics") or {}).get("total_seconds"))
                            and (row.get("metrics") or {}).get("load_seconds") is not None
                            and (row.get("system_memory") or {}).get("samples",0) >= 2
                            for row in cases))
        within_timeout = complete and all(t <= run["settings"]["model_timeout_seconds"] for t in wall)
        eligible = review["state"] == "PASS" and complete and within_timeout
        candidates.append({"name":name,"digest":model.get("digest"),"disk_bytes":model.get("size_bytes"),
                           "review":review["state"],"measurements_complete":bool(complete),
                           "within_timeout":bool(within_timeout),"eligible":bool(eligible),
                           "max_observed_resident_bytes":max(resident) if all(positive(v) for v in resident) else None,
                           "median_wall_seconds":median(wall) if all(positive(v) for v in wall) else None})
    eligible = sorted((c for c in candidates if c["eligible"]),key=lambda c:(c["max_observed_resident_bytes"],c["disk_bytes"],c["median_wall_seconds"],c["name"]))
    # A missing comparison is not evidence that another candidate is lighter.
    pending = any(c["review"] in ("PENDING","BLOCKED") or (c["review"] == "PASS" and not c["measurements_complete"]) for c in candidates)
    return {"candidates":candidates, "recommended_for_full_evaluation":eligible[0]["name"] if eligible and not pending else None,
            "state":"PENDING" if pending else "RECOMMENDED" if eligible else "NO_ELIGIBLE_MODEL", "final_model":None}
