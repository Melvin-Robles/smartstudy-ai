# SmartStudyAI — Adaptive Study Agent (Hitos 4–6)

Servicio interno independiente FastAPI. Carga la skill real `.github/skills/adaptive-study/SKILL.md` del monorepo, construye contexto diferenciado GUIDED/ACADEMIC, usa una inferencia local Ollama y verifica las respuestas. La aplicación incluye únicamente OllamaProvider; el doble determinista vive en tests/doubles.

**Estado:** servicio Python implementado y probado con transportes controlados y TestClient. Hito 5 integra NestJS, migración Prisma y persistencia, sin Gemini. Hito 6 integra los controles Angular; build y lógica verificados, ejecución visual pendiente. El modelo real aún no ha sido verificado; no usar cuentas de menores reales.

## Instalación Windows (PowerShell)

Instalar Python 3.12 y [Ollama para Windows](https://docs.ollama.com/windows). Configurar `OLLAMA_NO_CLOUD=1` en las variables del usuario de Windows y cerrar/reiniciar Ollama para que la variable se aplique al proceso Ollama. Ver [modo local](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features).

Descargar un modelo local antes de desconectar internet. Ejemplo candidato inicial (NO validado ni seleccionado definitivamente): [qwen2.5:1.5b](https://ollama.com/library/qwen2.5:1.5b), aproximadamente 986 MB de descarga; el uso de RAM en ejecución será mayor y depende del contexto. Utilizar solo material ficticio.

Desde la raíz del repositorio:

```powershell
ollama pull qwen2.5:1.5b
ollama list
cd agent-smartstudy
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
$env:OLLAMA_MODEL = 'qwen2.5:1.5b'
$env:AGENT_SERVICE_TOKEN = & .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))"
$env:OLLAMA_BASE_URL = 'http://127.0.0.1:11434'
$agent = Start-Process -FilePath .\.venv\Scripts\python.exe -ArgumentList '-m','uvicorn','app.main:app','--host','127.0.0.1','--port','8000' -PassThru
```

La configuración se obtiene de variables de proceso; .env.example es referencia, no se carga automáticamente. El token se mantiene fuera de Git. Usar un único worker. No exponer FastAPI u Ollama a la red.

En la misma PowerShell, después de iniciar:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
$headers = @{ Authorization = "Bearer $env:AGENT_SERVICE_TOKEN" }
$body = @{
  profile = 'GUIDED'
  sourceText = 'Las plantas utilizan la luz, agua y dióxido de carbono para producir glucosa y liberar oxígeno.'
} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:8000/api/v1/generate/summary' -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $body
```

Para ACADEMIC, cambiar profile; las flashcards usan /api/v1/generate/flashcards. El perfil se proporciona directamente solo en esta API interna protegida para pruebas; NestJS es el origen autorizado desde Hito 5. Para levantarlo en otra PowerShell, configurar el mismo token privado; nunca pasarlo al UI.

- Swagger: http://127.0.0.1:8000/docs (puede necesitar activos CDN).
- OpenAPI JSON offline: http://127.0.0.1:8000/openapi.json.
- Health responde 503 si skill/modelo no están disponibles. No inicia descargas.

## Pruebas

```powershell
.\.venv\Scripts\python.exe -m pytest -m "not real_model" -q
$env:SMARTSTUDY_REAL_MODEL_TEST = '1'
.\.venv\Scripts\python.exe -m pytest -m real_model -q
```

La segunda orden requiere Ollama real y modelo. No usa doble. Para ejecutar una prueba offline, primero instalar dependencias y modelo; desconectar internet manteniendo loopback y correr la segunda orden y el ejemplo HTTP. Cerrar el servidor cuando termine (`Stop-Process -Id $agent.Id`).

## Contratos y límites

JSON de entrada: `profile` (GUIDED/ACADEMIC), `sourceText` (texto no confiable). Bearer interno requerido.
Salidas: payload con summary/keyPoints/sourceRefs o flashcards; metadata con profile, provider, model, modelDigest, skill, skillVersion, skillHash y promptVersion.
Errores estables: 401, 422, 502, 503, 504. No se devuelven resultados inválidos; citas deben ser literales, sin páginas inventadas. Un trabajo simultáneo por proceso, sin descarga de modelo ni fallback. El contexto se presupuesta conservadoramente en bytes; ajustar con benchmark. No exponer datos privados ni usar con menores reales: las validaciones de texto y esquema no sustituyen controles de seguridad ni revisión humana.

Documentación SDD/TDD: [STEP 08A](../docs/plan/step-08a-adaptive-agent/).
