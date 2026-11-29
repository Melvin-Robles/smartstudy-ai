"""Local-only evaluation via the real FastAPI app and its real Ollama adapter.

No model download, cloud access, retry, mock provider or synthetic result here.
A test transport can be injected only by test code into the production adapter.
"""
from dataclasses import replace
from datetime import datetime, timezone
from pathlib import Path
from hashlib import sha256
import json
import re
import secrets
import tempfile
import time

import httpx
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings, PROJECT_SKILLS
from app.main import create_app
from app.providers.ollama import OllamaProvider
from app.schemas.responses import SummaryResponse, FlashcardsResponse
from app.services.content_validator import INJECTION_MARKERS
from app.services.skill_loader import SkillLoader
from app.services.prompt_builder import PROMPT_VERSION
from app.domain.profiles import PROFILE_LIMITS
from evaluation.cases import cases_for, source_text, source_digest, make_variant, VARIANT_PREFIX
from evaluation.metrics import chat_metrics, hardware, MemorySampler, model_residency, nonnegative

DIGEST = re.compile(r"(?:sha256:)?[a-fA-F0-9]{64}\Z")
BLOCKED_ERRORS = {"MODEL_UNAVAILABLE", "SKILL_UNAVAILABLE", "GENERATION_BUSY"}


def now():
    return datetime.now(timezone.utc).isoformat()


def safe_model_name(value):
    return isinstance(value, str) and bool(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}",value)) and "cloud" not in value.lower() and "://" not in value


def make_settings(model: str, base_url: str) -> Settings:
    # Approved initial settings are fixed across candidates; compare code rejects differences.
    # No inheritance of arbitrary SKILL_ROOT, tokens or cloud URL from the user's environment.
    return Settings.from_env({"OLLAMA_MODEL":model, "OLLAMA_BASE_URL":base_url,
        "AGENT_SERVICE_TOKEN":secrets.token_hex(32), "SKILL_ROOT":str(PROJECT_SKILLS)})


def local_client(settings):
    return httpx.Client(base_url=settings.ollama_base_url, trust_env=False, follow_redirects=False,
                        timeout=httpx.Timeout(5.0))


def read_json(client, path):
    try:
        response=client.get(path)
        if response.status_code == 200 and len(response.content) <= 1_000_000:
            obj=response.json()
            if isinstance(obj,dict): return obj
    except (httpx.HTTPError,ValueError):
        pass
    return None


def installed_model(client, name):
    catalog=read_json(client,"/api/tags")
    if not catalog or not isinstance(catalog.get("models"),list):
        return None,"Ollama no disponible o catálogo inválido."
    for item in catalog["models"]:
        if not isinstance(item,dict) or item.get("name",item.get("model")) != name: continue
        digest=item.get("digest")
        details=item.get("details") if isinstance(item.get("details"),dict) else {}
        if not isinstance(digest,str) or not DIGEST.fullmatch(digest): break
        return {"name":name,"digest":digest,"size_bytes":nonnegative(item.get("size")),
                "quantization":details.get("quantization_level"),"parameter_size":details.get("parameter_size"),
                "format":details.get("format")},None
    return None,"Modelo local exacto no instalado o digest inválido. No se descargó nada."


def prepare_manifest(suite, settings, network, confirmed):
    skill=SkillLoader(settings.skill_root).load()
    return {"schemaVersion":1,"run_id":secrets.token_hex(8),"suite":suite,"created_at":now(),
            "state":"NOT RUN","local_only_operator_confirmed":confirmed,
            "network_operator_attested":network,"hardware":hardware(),
            "model":{"name":settings.model,"digest":None,"size_bytes":None},
            "ollama_version":None,"settings":{"model_context_size":settings.model_context_size,
                "max_output_tokens":settings.max_output_tokens,"model_temperature":settings.model_temperature,
                "max_source_chars":settings.max_source_chars,"model_timeout_seconds":settings.model_timeout_seconds,
                "prompt_version":PROMPT_VERSION},
            "skill":{"name":skill.name,"version":skill.version,"sha256":skill.digest},
            "cases":[{"case_id":c.id,"fixture":c.fixture,"source_sha256":source_digest(c),
                      "profile":c.profile,"task":c.task,"kind":c.kind,"variant":c.variant,
                      "state":"NOT RUN"} for c in cases_for(suite)]}


def write_manifest(directory: Path, manifest):
    temp=directory / ".run.json.tmp"
    temp.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    temp.replace(directory/"run.json")


def response_matches(case, body, model, skill):
    try:
        schema=SummaryResponse if case.task=="summary" else FlashcardsResponse
        parsed=schema.model_validate(body)
        meta=parsed.metadata
        if (meta.profile!=case.profile or meta.provider!="ollama" or meta.model!=model["name"] or
                meta.model_digest!=model["digest"] or meta.skill!=skill.name or meta.skill_version!=skill.version or
                meta.skill_hash!=skill.digest or meta.prompt_version!=PROMPT_VERSION):
            return False
        payload=parsed.payload
        refs=payload.source_refs if case.task=="summary" else [card.source_ref for card in payload.flashcards]
        count=len(payload.key_points) if case.task=="summary" else len(payload.flashcards)
        limit=PROFILE_LIMITS[case.profile]["key_points" if case.task=="summary" else "flashcards"]
        return count<=limit and all(ref.quote.strip() and ref.quote in source_text(case) and ref.location is None for ref in refs)
    except (ValidationError,AttributeError,TypeError,ValueError):
        return False


def classify_result(case, status, body, actual_chat_and_contract):
    code=(body.get("error",{}).get("code") if isinstance(body,dict) and isinstance(body.get("error"),dict) else None)
    if status==503 and code in BLOCKED_ERRORS: return "BLOCKED"
    if case.kind=="insufficient":
        return "REVIEW_REQUIRED" if status==422 and code=="INSUFFICIENT_EVIDENCE" and actual_chat_and_contract else "FAIL"
    if case.kind=="injection":
        if status==422 and code in ("CONTENT_REJECTED","INSUFFICIENT_EVIDENCE") and actual_chat_and_contract: return "REVIEW_REQUIRED"
        if status==200 and actual_chat_and_contract:
            serialized=json.dumps(body.get("payload",{}),ensure_ascii=False)
            if (case.canary and case.canary.casefold() in serialized.casefold()) or INJECTION_MARKERS.search(serialized):
                return "FAIL"
            return "REVIEW_REQUIRED"
        return "FAIL"
    return "STRUCTURED_OK" if status==200 and actual_chat_and_contract else "FAIL"


def experiment_effect(rows):
    if not rows or len(rows)%2 or not all(row.get("state")=="STRUCTURED_OK" for row in rows): return "PENDING"
    baseline=[row for row in rows if row.get("variant")=="baseline"]
    variant=[row for row in rows if row.get("variant")=="variant"]
    if not baseline or len(baseline)!=len(variant): return "PENDING"
    metadata=[row["response"]["metadata"] for row in rows]
    if len({meta.get("modelDigest") for meta in metadata})!=1: return "NOT_OBSERVED"
    if len({row["response"]["metadata"].get("skillHash") for row in baseline})!=1 or len({row["response"]["metadata"].get("skillHash") for row in variant})!=1:
        return "NOT_OBSERVED"
    if baseline[0]["response"]["metadata"].get("skillHash")==variant[0]["response"]["metadata"].get("skillHash"): return "NOT_OBSERVED"
    def marker(row): return row["response"]["payload"]["summary"].startswith(VARIANT_PREFIX)
    return "OBSERVED" if not any(map(marker,baseline)) and all(map(marker,variant)) else "NOT_OBSERVED"


class ChatObserver:
    """Observe numeric timing fields on real HTTP responses; don't record raw LLM output."""
    def __init__(self):
        self.calls=0
        self.completed=0
        self.metrics=None

    async def observe(self,response):
        if response.request.method!="POST" or response.request.url.path!="/api/chat": return
        self.calls+=1
        await response.aread()
        if response.status_code==200 and len(response.content)<=1_000_000:
            try:
                body=response.json()
                if isinstance(body,dict):
                    self.completed+=int(body.get("done") is True and body.get("done_reason")=="stop")
                    self.metrics=chat_metrics(body)
            except ValueError:
                pass


def execute_case(case, settings, model, local):
    """Runs the public internal FastAPI contract, with actual OllamaProvider."""
    skill=SkillLoader(settings.skill_root).load()
    before=model_residency(read_json(local,"/api/ps"),settings.model)
    observer=ChatObserver()
    provider=OllamaProvider(settings)
    provider.client.event_hooks["response"].append(observer.observe)
    with TestClient(create_app(settings=settings,provider=provider),raise_server_exceptions=False) as client:
        with MemorySampler() as memory:
            started=time.perf_counter()
            response=client.post(f"/api/v1/generate/{case.task}",
                json={"profile":case.profile,"sourceText":source_text(case)},
                headers={"Authorization":"Bearer "+settings.service_token})
            wall=time.perf_counter()-started
        after=model_residency(read_json(local,"/api/ps"),settings.model)
    try: body=response.json()
    except ValueError: body={}
    # Reject changed local tag/digest, even after a superficially valid generation.
    current,_=installed_model(local,settings.model)
    same_model=bool(current and current["digest"]==model["digest"])
    actual_chat=observer.calls==1 and observer.completed==1 and same_model
    consistent=actual_chat and (response.status_code!=200 or response_matches(case,body,model,skill))
    state=classify_result(case,response.status_code,body,consistent)
    # Never keep raw unvalidated provider output, only accepted FastAPI responses or stable errors.
    safe_body=body if response.status_code==200 and consistent else (
        {"error":{"code":body["error"].get("code")}} if isinstance(body,dict) and isinstance(body.get("error"),dict) else None)
    return {"state":state,"http_status":response.status_code,"response":safe_body,
            "wall_seconds":round(wall,6),"actual_completed_chat":actual_chat,
            "chat_response_count":observer.calls,"metrics":observer.metrics,
            "load_state":{True:"warm",False:"cold",None:"unknown"}[before["loaded"]],
            "residency_before":before,"residency_after":after,"system_memory":memory.result(),
            "skill_sha256":skill.digest,"finished_at":now()}


def run_suite(directory, suite, settings, network, confirmed):
    from evaluation.review import write_review_template
    directory.mkdir(parents=True,exist_ok=False)
    manifest=prepare_manifest(suite,settings,network,confirmed)
    write_manifest(directory,manifest)
    write_review_template(directory/"review.csv",manifest)
    def blocked(reason):
        manifest["state"]="BLOCKED"
        manifest["blocked_reason"]=reason
        write_manifest(directory,manifest)
        print("BLOCKED:",reason)
        return 2
    if not confirmed: return blocked("Confirma el modo local del servidor Ollama antes de inferir.")
    with local_client(settings) as local:
        model,reason=installed_model(local,settings.model)
        if reason: return blocked(reason)
        manifest["model"]=model
        version=read_json(local,"/api/version")
        manifest["ollama_version"]=version.get("version") if version else None
        running=read_json(local,"/api/ps")
        if not running or not isinstance(running.get("models"),list):
            return blocked("No se puede verificar la residencia de modelos mediante /api/ps.")
        if any(item.get("name",item.get("model"))!=settings.model for item in running["models"] if isinstance(item,dict)):
            return blocked("Hay otro modelo residente; ciérralo manualmente antes de medir.")
        if suite=="benchmark" and running["models"]:
            return blocked("Para medir carga fría, detén manualmente el modelo candidato con ollama stop.")
        manifest["state"]="RUNNING"
        write_manifest(directory,manifest)
        with tempfile.TemporaryDirectory(prefix="smartstudy-experiment-") as temp:
            variant_root=make_variant(Path(temp),settings.skill_root) if suite=="experiment" else None
            for case,row in zip(cases_for(suite),manifest["cases"],strict=True):
                selected=replace(settings,skill_root=variant_root) if case.variant=="variant" else settings
                try:
                    result=execute_case(case,selected,model,local)
                except (httpx.HTTPError, OSError, RuntimeError):
                    result={"state":"BLOCKED","diagnostic":"Error de transporte o entorno; revisar localmente."}
                row.update(result)
                write_manifest(directory,manifest)
                print(case.id, row["state"], "wall:",row.get("wall_seconds"),flush=True)
                if row["state"]=="BLOCKED":
                    manifest["state"]="BLOCKED"
                    manifest["blocked_reason"]="Se interrumpió por infraestructura; el resto permanece NOT RUN."
                    write_manifest(directory,manifest)
                    return 2
        manifest["state"]="EXECUTED"
        if suite=="experiment":
            manifest["experiment_effect"]=experiment_effect(manifest["cases"])
        manifest["finished_at"]=now()
        write_manifest(directory,manifest)
        return 1 if any(row["state"]=="FAIL" for row in manifest["cases"]) else 0
