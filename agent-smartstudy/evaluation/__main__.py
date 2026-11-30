"""Explicit, offline-capable CLI; no model downloads, no provider substitution."""
import argparse
import json
from pathlib import Path
import sys

from evaluation.runner import make_settings, installed_model, local_client, prepare_manifest, write_manifest, run_suite, safe_model_name
from evaluation.review import evaluate_rubric, write_review_template, compare_benchmarks

SUITES = ("benchmark", "evaluation", "security", "experiment")


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    sub=parser.add_subparsers(dest="command", required=True)
    for command in ("probe", "plan", "run"):
        p=sub.add_parser(command)
        p.add_argument("--model",required=True)
        p.add_argument("--base-url",default="http://127.0.0.1:11434")
        if command != "probe":
            p.add_argument("--suite",choices=SUITES,required=True)
            p.add_argument("--output",type=Path,required=True)
        if command=="run":
            p.add_argument("--local-only-confirmed",action="store_true")
            p.add_argument("--network",choices=("not_attested","connected","offline"),default="not_attested")
            p.add_argument("--offline-confirmed",action="store_true")
    grade=sub.add_parser("grade")
    grade.add_argument("--run",type=Path,required=True)
    compare=sub.add_parser("compare")
    compare.add_argument("--runs",type=Path,nargs="+",required=True)
    compare.add_argument("--output",type=Path)
    args=parser.parse_args(argv)
    try:
        if args.command in ("probe","plan","run"):
            if not safe_model_name(args.model):
                parser.error("Usa la etiqueta exacta de un modelo local, no cloud.")
            settings=make_settings(args.model,args.base_url)
            if args.command=="probe":
                with local_client(settings) as client:
                    model,reason=installed_model(client,args.model)
                print(json.dumps({"state":"BLOCKED" if reason else "AVAILABLE","model":model,"reason":reason},ensure_ascii=False))
                return 2 if reason else 0
            if args.command=="plan":
                args.output.mkdir(parents=True,exist_ok=False)
                manifest=prepare_manifest(args.suite,settings,"not_attested",False)
                write_manifest(args.output,manifest)
                write_review_template(args.output/"review.csv",manifest)
                print("NOT RUN — plantilla sin inferencia.")
                return 0
            if (args.network=="offline") != args.offline_confirmed:
                parser.error("Para offline confirma desconexión; el programa no modifica la red ni demuestra desconexión por sí solo.")
            return run_suite(args.output,args.suite,settings,args.network,args.local_only_confirmed)
        if args.command=="grade":
            run=read(args.run/"run.json")
            result=evaluate_rubric(run,args.run/"review.csv")
            write(args.run/"review.json",result)
            print(result["state"],result["counts"])
            return {"PASS":0,"FAIL":1,"BLOCKED":2,"PENDING":2}[result["state"]]
        runs=[]
        for directory in args.runs:
            run=read(directory/"run.json")
            runs.append((run,evaluate_rubric(run,directory/"review.csv")))
        result=compare_benchmarks(runs)
        if args.output:
            with args.output.open("x",encoding="utf-8") as file:
                json.dump(result,file,indent=2,ensure_ascii=False)
        print(json.dumps(result,indent=2,ensure_ascii=False))
        return 0 if result["state"]=="RECOMMENDED" else 2
    except (ValueError,OSError,KeyError,TypeError) as error:
        print("No se pudo completar:",str(error),file=sys.stderr)
        return 2


if __name__=="__main__":
    sys.exit(main())
