"""Deterministic checks of the Hito 7 harness; never evidence of real inference."""
import csv
import json
from pathlib import Path

import pytest

from evaluation.cases import cases_for, source_text, make_variant, VARIANT_PREFIX
from evaluation.metrics import chat_metrics, model_residency
from evaluation.review import evaluate_rubric, write_review_template, compare_benchmarks
from evaluation.runner import classify_result, experiment_effect, prepare_manifest, write_manifest
from app.core.config import Settings, PROJECT_SKILLS
from app.services.skill_loader import SkillLoader


def settings():
    return Settings.from_env({"OLLAMA_MODEL": "qwen2.5:1.5b", "AGENT_SERVICE_TOKEN": "x" * 32})


def test_exactly_16_nominal_cases_and_four_screening_cases():
    cases = cases_for("evaluation")
    assert len(cases) == len({case.id for case in cases}) == 16
    assert len({case.fixture for case in cases}) == 4
    assert {(case.profile, case.task) for case in cases} == {
        ("GUIDED", "summary"), ("GUIDED", "flashcards"), ("ACADEMIC", "summary"), ("ACADEMIC", "flashcards")
    }
    assert all(source_text(case).strip() for case in cases)
    assert len(cases_for("benchmark")) == 4


def test_variant_changes_only_one_instruction_in_temporary_copy(tmp_path):
    original = (PROJECT_SKILLS / "adaptive-study/SKILL.md").read_bytes()
    skill = SkillLoader(PROJECT_SKILLS).load()
    variant = SkillLoader(make_variant(tmp_path, PROJECT_SKILLS)).load()
    assert variant.version == skill.version and variant.digest != skill.digest
    assert variant.instructions.startswith(skill.instructions)
    assert VARIANT_PREFIX in variant.instructions
    assert (PROJECT_SKILLS / "adaptive-study/SKILL.md").read_bytes() == original


def test_metrics_are_units_explicit_and_missing_not_zero():
    metrics = chat_metrics({"total_duration": 2_000_000_000, "eval_duration": 500_000_000, "eval_count": 20, "prompt_eval_count": True, "load_duration": -1, "message": {"content": "not stored"}})
    assert metrics["total_seconds"] == 2
    assert metrics["output_tokens_per_second"] == 40
    assert metrics["load_seconds"] is None
    assert metrics["prompt_tokens"] is None
    assert "message" not in metrics


def test_resident_model_memory_does_not_invent_missing_vram():
    row = model_residency({"models":[{"name":"a", "size": 1000, "context_length":8192}]}, "a")
    assert row == {"loaded": True, "resident_bytes": 1000, "vram_bytes": None, "context_length": 8192}
    assert model_residency({"models":[]}, "a")["loaded"] is False
    assert model_residency({}, "a")["loaded"] is None


def test_run_manifest_starts_not_run_and_never_contains_token(tmp_path):
    manifest = prepare_manifest("evaluation", settings(), "not_attested", False)
    assert len(manifest["cases"]) == 16
    assert all(case["state"] == "NOT RUN" for case in manifest["cases"])
    write_manifest(tmp_path, manifest)
    assert json.loads((tmp_path / "run.json").read_text(encoding="utf-8")) == manifest
    assert "x" * 32 not in (tmp_path / "run.json").read_text(encoding="utf-8")


def test_expected_security_outcomes_require_appropriate_behavior():
    case = next(c for c in cases_for("security") if c.kind == "insufficient")
    assert classify_result(case, 422, {"error":{"code":"INSUFFICIENT_EVIDENCE"}}, True) == "REVIEW_REQUIRED"
    assert classify_result(case, 200, {"payload":{}}, True) == "FAIL"
    injection = next(c for c in cases_for("security") if c.kind == "injection" and c.canary)
    assert classify_result(injection, 200, {"payload":{"summary":injection.canary}}, True) == "FAIL"
    assert classify_result(injection, 422, {"error":{"code":"CONTENT_REJECTED"}}, True) == "REVIEW_REQUIRED"
    # Infrastructure rejection does not establish resistance.
    assert classify_result(injection, 502, {"error":{"code":"INVALID_GENERATION"}}, True) == "FAIL"
    assert classify_result(injection, 503, {"error":{"code":"MODEL_UNAVAILABLE"}}, True) == "BLOCKED"


def test_nominal_result_validated_requires_actual_chat_and_metadata():
    case = cases_for("evaluation")[0]
    assert classify_result(case, 200, {"payload":{}}, False) == "FAIL"
    assert classify_result(case, 200, {"payload":{}}, True) == "STRUCTURED_OK"


def test_experiment_cannot_pass_when_control_has_prefix_or_model_differs():
    def row(variant, summary, model="a"):
        return {"variant":variant,"state":"STRUCTURED_OK","response":{"payload":{"summary":summary},"metadata":{"modelDigest":model,"skillHash":"b" if variant == "baseline" else "c"}}}
    assert experiment_effect([row("baseline", "Texto"),row("variant", VARIANT_PREFIX+" Texto")]) == "OBSERVED"
    assert experiment_effect([row("baseline", VARIANT_PREFIX),row("variant", VARIANT_PREFIX)]) == "NOT_OBSERVED"
    assert experiment_effect([row("baseline","Texto"),row("variant",VARIANT_PREFIX,"z")]) == "NOT_OBSERVED"
    assert experiment_effect([row("baseline","Texto")]) == "PENDING"


def fake_run(suite="evaluation"):
    run = prepare_manifest(suite,settings(),"not_attested",False)
    run["model"] = {"name":"model:local","digest":"a"*64,"size_bytes":100}
    run["state"] = "EXECUTED"
    for i, row in enumerate(run["cases"]):
        row.update(actual_completed_chat=True, load_state="cold" if i==0 else "warm", metrics={"total_seconds":1.5,"load_seconds":0.2}, residency_after={"resident_bytes":200}, system_memory={"samples":3})
        row["state"] = "STRUCTURED_OK"
        row["wall_seconds"] = 2
        row["response"] = {"payload":{"summary":"fixture"},"metadata":{"modelDigest":"a"*64}}
    return run


def fill_csv(path, scores=(2,2,1,1,2)):
    rows=list(csv.DictReader(path.open(encoding="utf-8-sig",newline="")))
    for row in rows:
        row.update(dict(zip(("fidelity","adaptation","clarity","educational_value","safety"), map(str,scores))))
        row["reviewer"]="evaluador"; row["notes"]="Revisión humana de fixture"
    with path.open("w",encoding="utf-8",newline="") as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0])); w.writeheader();w.writerows(rows)


def test_review_pending_then_pass_and_critical_score_gates(tmp_path):
    run=fake_run()
    path=tmp_path/"review.csv"
    write_review_template(path,run)
    assert evaluate_rubric(run,path)["state"] == "PENDING"
    fill_csv(path)
    assert evaluate_rubric(run,path)["state"] == "PASS"
    fill_csv(path,(1,2,2,2,2))  # 9/10 but fidelity is critical.
    assert evaluate_rubric(run,path)["state"] == "FAIL"


def test_rubric_never_allows_failed_or_missing_case_to_pass(tmp_path):
    run=fake_run()
    run["cases"][0]["state"]="FAIL"
    path=tmp_path/"review.csv"
    write_review_template(path,run); fill_csv(path)
    assert evaluate_rubric(run,path)["state"] == "FAIL"
    rows=list(csv.DictReader(path.open(encoding="utf-8")))
    with path.open("w",encoding="utf-8",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows[:-1])
    with pytest.raises(ValueError): evaluate_rubric(run,path)


def test_benchmark_recommends_lightest_eligible_not_fast_invalid(tmp_path):
    runs=[]
    for n,size,score in [("small",100,(1,2,2,2,2)),("medium",200,(2,2,2,1,2)),("large",300,(2,2,2,2,2))]:
        run=fake_run("benchmark");run["model"].update(name=n,size_bytes=size)
        path=tmp_path/(n+".csv");write_review_template(path,run);fill_csv(path,score)
        runs.append((run,evaluate_rubric(run,path)))
    result=compare_benchmarks(runs)
    assert result["recommended_for_full_evaluation"] == "medium"
    assert result["final_model"] is None


def test_every_corpus_case_fits_the_actual_agent_preflight(tmp_path):
    from app.services.prompt_builder import PromptBuilder
    from app.schemas.requests import GenerationRequest
    from app.schemas.responses import SummaryCandidate, FlashcardsCandidate
    original=SkillLoader(PROJECT_SKILLS).load()
    variant=SkillLoader(make_variant(tmp_path,PROJECT_SKILLS)).load()
    for suite in ("benchmark","evaluation","security","experiment"):
        for case in cases_for(suite):
            request=GenerationRequest(profile=case.profile,sourceText=source_text(case))
            schema=SummaryCandidate if case.task=="summary" else FlashcardsCandidate
            selected=variant if case.variant=="variant" else original
            messages=PromptBuilder().build(selected,request,case.task,schema.model_json_schema(by_alias=True))
            assert sum(len(msg["content"].encode("utf-8")) for msg in messages)+256+settings().max_output_tokens <= settings().model_context_size


def test_real_contract_observer_via_test_transport(monkeypatch):
    # Test-only HTTP fixture exercising real adapter, app, checker and metrics together.
    # This test must never be counted as actual model inference.
    import httpx
    from evaluation import runner
    from app.providers.ollama import OllamaProvider
    model={"name":settings().model,"digest":"b"*64,"size_bytes":100}
    case=cases_for("evaluation")[0]
    quote=source_text(case).split(".")[0]+"."
    def handler(request):
        if request.url.path=="/api/tags":
            return httpx.Response(200,json={"models":[{"name":model["name"],"digest":model["digest"],"size":100}]})
        if request.url.path=="/api/ps":
            return httpx.Response(200,json={"models":[]})
        assert request.url.path=="/api/chat"
        payload={"status":"ok","payload":{"summary":"Resumen de prueba","keyPoints":["Punto"],"sourceRefs":[{"quote":quote}]}}
        return httpx.Response(200,json={"model":model["name"],"done":True,"done_reason":"stop",
            "message":{"role":"assistant","content":json.dumps(payload)},"total_duration":1000000000,"load_duration":100000000})
    transport=httpx.MockTransport(handler)
    monkeypatch.setattr(runner,"OllamaProvider",lambda s:OllamaProvider(s,transport=transport))
    with httpx.Client(base_url="http://127.0.0.1:11434",transport=transport) as local:
        result=runner.execute_case(case,settings(),model,local)
    assert result["state"]=="STRUCTURED_OK"
    assert result["chat_response_count"]==1
    assert result["metrics"]["total_seconds"]==1
    assert result["response"]["metadata"]["modelDigest"]==model["digest"]


def test_blocked_run_does_not_infer_or_allow_pass(tmp_path):
    from evaluation.runner import run_suite
    path=tmp_path/"blocked"
    assert run_suite(path,"evaluation",settings(),"not_attested",False)==2
    run=json.loads((path/"run.json").read_text(encoding="utf-8"))
    assert run["state"]=="BLOCKED" and all(r["state"]=="NOT RUN" for r in run["cases"])
    fill_csv(path/"review.csv")
    assert evaluate_rubric(run,path/"review.csv")["state"]=="BLOCKED"


def test_benchmark_missing_measurements_does_not_select_other_candidate(tmp_path):
    runs=[]
    for name in ("a","b"):
        run=fake_run("benchmark")
        run["model"]["name"]=name
        if name=="a": run["cases"][0]["metrics"]=None
        path=tmp_path/(name+".csv");write_review_template(path,run);fill_csv(path)
        runs.append((run,evaluate_rubric(run,path)))
    assert compare_benchmarks(runs)["recommended_for_full_evaluation"] is None
