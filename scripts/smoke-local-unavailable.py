"""Run actual NestJS and FastAPI over loopback, with no Ollama listening.
Uses a separate temporary SQLite database and fictitious account. No model double.
Prerequisites: Python environment with agent dependencies, Node, compiled NestJS.
"""
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time

import httpx

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend-smartstudy"
AGENT = ROOT / "agent-smartstudy"


def reserved_socket():
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.bind(("127.0.0.1", 0))
    return sock


def wait_for(client, url, expected, process):
    for _ in range(120):
        if process.poll() is not None:
            raise RuntimeError("Service exited before readiness.")
        try:
            response = client.get(url)
            if response.status_code == expected:
                return
        except httpx.TransportError:
            pass
        time.sleep(0.1)
    raise RuntimeError("Service failed readiness check.")


def main():
    node = shutil.which("node")
    if not node or not (BACKEND / "dist/src/main.js").is_file():
        raise RuntimeError("Install backend dependencies and run npm run build:backend first.")
    with tempfile.TemporaryDirectory(prefix="smartstudy-smoke-") as folder:
        directory = Path(folder)
        unavailable = reserved_socket()
        with reserved_socket() as agent_sock, reserved_socket() as backend_sock:
            agent_port = agent_sock.getsockname()[1]
            backend_port = backend_sock.getsockname()[1]
        agent_url = f"http://127.0.0.1:{agent_port}"
        api = f"http://127.0.0.1:{backend_port}/api/v1"
        token = secrets.token_hex(32)
        env = {
            **os.environ,
            "DATABASE_URL": "file:" + (directory / "smoke.db").as_posix(),
            "STORAGE_DIR": str(directory / "storage"),
            "JWT_SECRET": secrets.token_hex(32),
            "JWT_EXPIRES_IN_SECONDS": "3600",
            "AGENT_SERVICE_TOKEN": token,
            "OLLAMA_MODEL": "smoke-model:local",
            "OLLAMA_BASE_URL": f"http://127.0.0.1:{unavailable.getsockname()[1]}",
            "MODEL_TIMEOUT_SECONDS": "2",
            "AGENT_BASE_URL": agent_url,
            "AGENT_TIMEOUT_SECONDS": "5",
            "ADAPTIVE_SKILL_VERSION": "1.0.0",
            "MAX_SOURCE_CHARS": "3000",
            "SKILL_ROOT": str(ROOT / ".github/skills"),
            "PORT": str(backend_port),
            "RUST_LOG": "info",
        }
        subprocess.run(
            [node, str(BACKEND / "node_modules/prisma/build/index.js"), "db", "push", "--skip-generate"],
            env=env, cwd=BACKEND, check=True, capture_output=True, timeout=60,
        )
        processes = []
        password = secrets.token_hex(16)
        email = "smoke@example.invalid"
        source = "Las plantas captan energía luminosa. MARCADOR-PRIVADO-TEST."
        try:
            with (directory / "agent.log").open("wb") as agent_log, (directory / "nest.log").open("wb") as nest_log:
                agent = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(agent_port)], cwd=AGENT, env=env, stdout=agent_log, stderr=subprocess.STDOUT)
                processes.append(agent)
                nest = subprocess.Popen([node, "dist/src/main.js"], cwd=BACKEND, env=env, stdout=nest_log, stderr=subprocess.STDOUT)
                processes.append(nest)
                with httpx.Client(trust_env=False, timeout=10) as client:
                    wait_for(client, agent_url + "/health", 503, agent)
                    assert client.get(agent_url + "/health").json()["error"]["code"] == "MODEL_UNAVAILABLE"
                    wait_for(client, api + "/auth/me", 401, nest)
                    response = client.post(api + "/auth/register", json={"email": email, "password": password, "ageYears": 11})
                    assert response.status_code == 201, response.status_code
                    identity = response.json()
                    assert identity["user"]["educationalProfile"] == "GUIDED"
                    jwt = identity["accessToken"]
                    headers = {"Authorization": "Bearer " + jwt}
                    upload = client.post(api + "/documents", headers=headers, files={"file": ("fixture.txt", source.encode(), "text/plain")})
                    assert upload.status_code == 201, upload.status_code
                    doc = api + "/documents/" + upload.json()["id"]
                    for _ in range(100):
                        status = client.get(doc, headers=headers).json()["status"]
                        if status == "READY":
                            break
                        assert status != "FAILED"
                        time.sleep(0.05)
                    else:
                        raise RuntimeError("Extraction did not finish.")
                    generation = client.post(doc + "/artifacts/summary", headers=headers)
                    assert generation.status_code == 503, generation.status_code
                    assert generation.json()["code"] == "AGENT_UNAVAILABLE"
                    assert client.get(doc + "/artifacts", headers=headers).json() == []
                    assert client.get(api + "/auth/me", headers=headers).status_code == 200
                    # Stop the actual FastAPI server and verify Nest's network error path.
                    agent.terminate()
                    agent.wait(timeout=10)
                    assert client.post(doc + "/artifacts/flashcards", headers=headers).status_code == 503
                    assert client.get(doc + "/artifacts", headers=headers).json() == []
                    assert client.get(api + "/auth/me", headers=headers).status_code == 200
                    print("PASS: registration, upload, extraction, NestJS -> actual FastAPI -> unavailable model; no artifact; user JWT valid.")
                    print("PASS: actual FastAPI stopped -> 503, no artifact, JWT valid.")
        finally:
            for process in reversed(processes):
                if process.poll() is None:
                    process.terminate()
                    try:
                        process.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait(timeout=10)
            unavailable.close()
        # Inspect real process logs with known synthetic sensitive values.
        for log in (directory / "agent.log", directory / "nest.log"):
            contents = log.read_text(encoding="utf-8", errors="replace")
            for sensitive in (token, password, email, jwt, "MARCADOR-PRIVADO-TEST"):
                assert sensitive not in contents, "Sensitive fixture data appeared in process logs."
        print("PASS: no test credential, email, JWT or source marker in actual service logs.")
        # No actual inference was performed; this is a failure-path smoke test.


if __name__ == "__main__":
    main()
