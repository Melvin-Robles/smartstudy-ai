"""Real NestJS -> FastAPI -> Ollama smoke, with isolated synthetic accounts and SQLite.

Requires an installed local model and compiled backend; never pulls a model.
No user database is read; no generated content or secrets are copied into evidence.
"""
import argparse
import json
import os
from pathlib import Path
import runpy
import secrets
import shutil
import subprocess
import sys
import tempfile
import time

import httpx

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend-smartstudy"
AGENT = ROOT / "agent-smartstudy"
sys.path.insert(0, str(AGENT))
from evaluation.runner import make_settings, installed_model, local_client, now, safe_model_name
from evaluation.metrics import hardware
from app.services.skill_loader import SkillLoader
from evaluation.cases import source_text, cases_for

helpers = runpy.run_path(str(ROOT / "scripts/smoke-local-unavailable.py"))
reserved_socket, wait_for = helpers["reserved_socket"], helpers["wait_for"]


def require(response, status):
    if response.status_code != status:
        raise AssertionError(f"HTTP esperado {status}; recibido {response.status_code}.")
    return response.json()


def stop_processes(processes):
    for process in reversed(processes):
        if process.poll() is None:
            process.terminate()
            try: process.wait(timeout=15)
            except subprocess.TimeoutExpired:
                process.kill(); process.wait(timeout=15)


def exercise(args, report, settings, model):
    node = shutil.which("node")
    if not node or not (BACKEND / "dist/src/main.js").is_file():
        raise RuntimeError("Instala dependencias Node y ejecuta npm run build:backend.")
    skill=SkillLoader(settings.skill_root).load()
    with tempfile.TemporaryDirectory(prefix="smartstudy-real-") as folder:
        directory=Path(folder)
        with reserved_socket() as a, reserved_socket() as b:
            agent_port, backend_port = a.getsockname()[1], b.getsockname()[1]
        agent_url=f"http://127.0.0.1:{agent_port}"
        api=f"http://127.0.0.1:{backend_port}/api/v1"
        env={**os.environ, "DATABASE_URL":"file:"+(directory/"smoke.db").as_posix(),
             "STORAGE_DIR":str(directory/"storage"), "JWT_SECRET":secrets.token_hex(32),
             "JWT_EXPIRES_IN_SECONDS":"3600", "AGENT_SERVICE_TOKEN":settings.service_token,
             "OLLAMA_MODEL":settings.model,"OLLAMA_BASE_URL":settings.ollama_base_url,
             "MODEL_TIMEOUT_SECONDS":str(settings.model_timeout_seconds),"MODEL_CONTEXT_SIZE":str(settings.model_context_size),
             "MAX_OUTPUT_TOKENS":str(settings.max_output_tokens),"MODEL_TEMPERATURE":str(settings.model_temperature),
             "MAX_SOURCE_CHARS":str(settings.max_source_chars),"SKILL_ROOT":str(settings.skill_root),
             "AGENT_BASE_URL":agent_url,"AGENT_TIMEOUT_SECONDS":"210","ADAPTIVE_SKILL_VERSION":skill.version,
             "PORT":str(backend_port)}
        subprocess.run([node,str(BACKEND/"node_modules/prisma/build/index.js"),"db","push","--skip-generate"],
                       env=env,cwd=BACKEND,check=True,capture_output=True,timeout=60)
        report["steps"].append("SQLite aislado creado")
        source=source_text(cases_for("evaluation")[0])
        private_values=[env["JWT_SECRET"],settings.service_token,source]
        processes=[]
        try:
            with (directory/"agent.log").open("wb") as alog,(directory/"nest.log").open("wb") as nlog:
                agent=subprocess.Popen([sys.executable,"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(agent_port)],cwd=AGENT,env=env,stdout=alog,stderr=subprocess.STDOUT)
                processes.append(agent)
                nest=subprocess.Popen([node,"dist/src/main.js"],cwd=BACKEND,env=env,stdout=nlog,stderr=subprocess.STDOUT)
                processes.append(nest)
                with httpx.Client(trust_env=False,timeout=220) as client:
                    wait_for(client,agent_url+"/health",200,agent)
                    wait_for(client,api+"/auth/me",401,nest)
                    report["steps"].append("Servicios reales disponibles")
                    users=[]
                    for age,profile in ((11,"GUIDED"),(12,"ACADEMIC")):
                        email=f"synthetic-{age}@example.invalid"
                        password=secrets.token_hex(16)
                        account=require(client.post(api+"/auth/register",json={"email":email,"password":password,"ageYears":age}),201)
                        assert account["user"]["educationalProfile"]==profile
                        assert "ageYears" not in account["user"]
                        jwt=account["accessToken"]
                        private_values.extend([email,password,jwt])
                        headers={"Authorization":"Bearer "+jwt}
                        require(client.get(api+"/auth/me",headers=headers),200)
                        doc=require(client.post(api+"/documents",headers=headers,files={"file":("fixture.txt",source.encode("utf-8"),"text/plain")}),201)
                        url=api+"/documents/"+doc["id"]
                        for _ in range(200):
                            status=require(client.get(url,headers=headers),200)["status"]
                            if status=="READY": break
                            assert status!="FAILED"
                            time.sleep(.1)
                        else: raise RuntimeError("Extracción no finalizada.")
                        report["steps"].append(f"Registro y documento {profile}")
                        artifacts=[]
                        for task in ("summary","flashcards"):
                            started=time.perf_counter()
                            generated=require(client.post(url+"/artifacts/"+task,headers=headers),201)
                            assert generated["educationalProfile"]==profile and generated["provider"]=="ollama"
                            assert generated["model"]==model["name"] and generated["modelDigest"]==model["digest"]
                            assert generated["skillName"]==skill.name and generated["skillVersion"]==skill.version and generated["skillHash"]==skill.digest
                            artifacts.append(generated)
                            report["generations"].append({"profile":profile,"task":task,"wall_seconds":round(time.perf_counter()-started,6),"state":"CONTRACT_OK","modelDigest":generated["modelDigest"],"skillHash":generated["skillHash"]})
                        listed=require(client.get(url+"/artifacts",headers=headers),200)
                        assert {r["id"] for r in listed}=={r["id"] for r in artifacts}
                        cardset=artifacts[1]
                        session=require(client.post(api+"/study-sessions",headers=headers,json={"documentId":doc["id"],"artifactId":cardset["id"]}),201)
                        assert session["artifactId"]==cardset["id"] and session["totalCards"]==len(cardset["payload"]["flashcards"])
                        session_url=api+"/study-sessions/"+session["id"]
                        require(client.post(session_url+"/attempts",headers=headers,json={"cardIndex":0,"correct":True}),201)
                        persisted=require(client.get(session_url,headers=headers),200)
                        assert len(persisted["attempts"])==1 and persisted["artifactId"]==cardset["id"]
                        users.append((headers,url,session_url))
                        report["steps"].append(f"Persistencia y práctica {profile}")
                    for first,second in (users,users[::-1]):
                        require(client.get(second[1]+"/artifacts",headers=first[0]),404)
                        require(client.post(second[1]+"/artifacts/summary",headers=first[0]),404)
                        require(client.get(second[2],headers=first[0]),404)
                    report["steps"].append("Aislamiento entre propietarios")
        finally:
            stop_processes(processes)
        for filename in ("agent.log","nest.log"):
            log=(directory/filename).read_text(encoding="utf-8",errors="replace")
            assert all(value not in log for value in private_values), "Datos sintéticos sensibles en logs."
        report["steps"].append("Logs sin credenciales ni fuente sintética completa")
    with local_client(settings) as client:
        current,_=installed_model(client,settings.model)
    assert current and current["digest"]==model["digest"], "El digest del modelo cambió."


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model",required=True)
    parser.add_argument("--local-only-confirmed",action="store_true")
    parser.add_argument("--offline-confirmed",action="store_true")
    parser.add_argument("--output",type=Path,required=True)
    args=parser.parse_args()
    if not safe_model_name(args.model): parser.error("Modelo local inválido.")
    if args.output.exists(): parser.error("La evidencia ya existe; elige un archivo nuevo.")
    settings=make_settings(args.model,"http://127.0.0.1:11434")
    report={"created_at":now(),"hardware":hardware(),"state":"BLOCKED","local_only_operator_confirmed":args.local_only_confirmed,
            "offline_operator_confirmed":args.offline_confirmed,"steps":[],"generations":[],"model":None}
    with local_client(settings) as client:
        model, reason=installed_model(client,args.model)
    if not args.local_only_confirmed:
        report["reason"]="Falta confirmación del modo local."
    elif reason:
        report["reason"]=reason
    else:
        report["model"]=model
        try:
            exercise(args,report,settings,model)
            report["state"]="PASS"
        except (AssertionError,RuntimeError,OSError,httpx.HTTPError,subprocess.SubprocessError,KeyError,ValueError) as error:
            report["state"]="FAIL"
            report["reason"]=type(error).__name__+": revisar localmente la etapa posterior a los pasos registrados."
    report["finished_at"]=now()
    args.output.parent.mkdir(parents=True,exist_ok=True)
    with args.output.open("x",encoding="utf-8") as file:
        json.dump(report,file,ensure_ascii=False,indent=2)
    print(report["state"],report.get("reason","Contrato y persistencia de servicios; calidad semántica se evalúa aparte."))
    return {"PASS":0,"FAIL":1,"BLOCKED":2}[report["state"]]


if __name__=="__main__":
    sys.exit(main())
