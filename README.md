# SmartStudyAI — Agente educativo local

Monorepo académico que transforma documentos en resúmenes y tarjetas de estudio. El agente de IA ejecuta Ollama **exclusivamente en el equipo local** mediante FastAPI. La skill `adaptive-study` adapta las instrucciones al perfil educativo autorizado por el backend.

| Capa | Responsabilidad |
|---|---|
| `frontend-smartstudy/` (Angular 22) | Registro, biblioteca, resúmenes, tarjetas y práctica; conserva SmartStudy Focus. |
| `backend-smartstudy/` (NestJS, Prisma, SQLite) | Autenticación, perfil, documentos, autorización y persistencia. |
| `agent-smartstudy/` (Python, FastAPI) | Agente, carga de skill, validación de entradas y salidas, adaptador REST Ollama. |
| `.github/skills/adaptive-study/SKILL.md` | Agent Skill: instrucciones, límites, fidelidad y adaptación educativa. |
| `agent-smartstudy/evaluation/` | Benchmark real, evaluación educativa, seguridad, experimento A/B y rúbrica. |

**Perfiles:** GUIDED (1–11 años): explicación sencilla y guiada; ACADEMIC (12–120): mayor precisión y profundidad. NestJS asigna el perfil; no conserva la edad exacta ni permite que el cliente cambie libremente el perfil. Las cuentas anteriores lo completan una vez. Los artefactos anteriores se preservan, pero no se ofrecen si son incompatibles. La skill se carga realmente en el agente; no es solo documentación. La evaluación utiliza exclusivamente cuentas y documentos ficticios.

**Estado:** SDD y TDD aprobados. Hitos 4–6 implementados y aprobados; Hito 7: instrumentación técnica aprobada, validación funcional real pendiente. 85 pruebas Python deterministas, 61 NestJS y 38 Angular de lógica aprobadas en el entorno de desarrollo; 3 pruebas Python de inferencia real omitidas, navegador y Windows/offline pendientes. No se ha elegido un modelo final. No desplegar para menores reales.

## Continuidad con Codex (cualquier integrante del equipo)

Clona esta versión del repositorio y abre la carpeta raíz en Codex. El archivo [AGENTS.md](AGENTS.md) establece las instrucciones persistentes y enlaza las fuentes de verdad del proyecto. En una conversación nueva puedes escribir:

> Dame la validación pendiente del Hito 7.

Codex debe consultar este README y la documentación SDD/TDD, identificar las evidencias disponibles y guiar la validación del equipo Windows sin modificar la aplicación ni inventar resultados. No hace falta tener el historial de conversaciones anteriores. Verificar que AGENTS.md y README.md estén presentes en la rama clonada.

## Guía de ejecución y validación en Windows (PowerShell)

Esta es la ruta principal para el miembro del equipo que realizará el Hito 7. Completar los pasos en orden. La descarga de dependencias y modelos requiere Internet; después se probará offline. No hace falta iniciar Angular ni NestJS durante el benchmark.

### 1. Preparar el equipo

- Windows 10 22H2 o posterior según [requisitos de Ollama para Windows](https://docs.ollama.com/windows), preferiblemente Windows 11 (64 bits).
- [Python 3.12](https://www.python.org/downloads/) con el launcher `py`. Si se usa otro método de instalación, emplear su Python 3.12 equivalente.
- [Node.js](https://nodejs.org/) y npm. **Node 24.15.0 o posterior dentro de la rama 24 LTS** es la recomendación para este proyecto; Angular 22 instalado también declara compatibilidad con Node 22.22.3+ de la rama 22 y Node 26+. Verificar la versión con los comandos de abajo.
- Google Chrome para ejecutar las pruebas reales de navegador; VS Code opcional.
- Ollama nativo (no Docker, ni cuenta cloud ni API key).
- Espacio libre: Ollama requiere al menos 4 GB para su instalación según su documentación; añadir dependencias y modelos (1.5B ~986 MB, 3B ~1.9 GB; solo pesos, no RAM). No se presupone GPU dedicada ni se garantiza rendimiento.

Clona el repositorio del equipo en la rama/commit acordado o descomprime el ZIP completo. Abre PowerShell **en la carpeta raíz `smartstudy-ai`**, donde están este README, package.json, las tres aplicaciones y `.github/skills`. No instales dependencias en la raíz; cada aplicación tiene las suyas. Usa `npm.cmd` para evitar bloqueos de ejecución de scripts PowerShell y el ejecutable del venv sin necesidad de cambiar ExecutionPolicy.

```powershell
$root = (Get-Location).Path
Test-Path "$root\.github\skills\adaptive-study\SKILL.md"
Test-Path "$root\agent-smartstudy\requirements-dev.txt"
py -3.12 --version
node --version
npm.cmd --version
ollama --version
```

Los dos `Test-Path` deben devolver True. Si una herramienta no se reconoce, instala el requisito correspondiente o reinicia PowerShell. Si ya tienes un repositorio/DB propios, trabaja en una copia o rama de evaluación y no sobrescribas datos.

### 2. Instalar dependencias y compilar (con Internet)

Desde la raíz:

```powershell
py -3.12 -m venv agent-smartstudy/.venv
$py = Join-Path $root 'agent-smartstudy\.venv\Scripts\python.exe'
& $py -m pip install -r agent-smartstudy/requirements-dev.txt

npm.cmd --prefix backend-smartstudy ci
npm.cmd --prefix frontend-smartstudy ci
npm.cmd run prisma:generate
npm.cmd run build:backend
npm.cmd run build:frontend
```

Si un comando falla, corrige el problema antes de continuar; en PowerShell comprueba `$LASTEXITCODE` después de cada comando externo (0 = correcto). No cambies versiones ni desactives validadores para forzar que pasen. No ejecutar todavía `prisma:push` sobre una DB existente. Los datos del smoke son temporales y la demostración visual utilizará otra DB aislada.

### 3. Configurar Ollama sin nube (con Internet para descargar modelos)

Cierra Ollama desde la bandeja del sistema antes de cambiar sus variables. En PowerShell:

```powershell
[Environment]::SetEnvironmentVariable('OLLAMA_NO_CLOUD', '1', 'User')
[Environment]::SetEnvironmentVariable('OLLAMA_HOST', '127.0.0.1:11434', 'User')
$env:OLLAMA_NO_CLOUD = '1'
$env:OLLAMA_HOST = '127.0.0.1:11434'
```

Abre Ollama nuevamente desde Inicio; o, si lo instalaste únicamente como CLI, ejecuta `ollama serve` en una segunda PowerShell con esas variables. No arranques dos servidores. Según la [documentación oficial](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features), el log del servidor debe mostrar `Ollama cloud disabled: true`. Verifica la línea de confirmación del arranque más reciente (el log de la instalación nativa se encuentra normalmente en `$env:LOCALAPPDATA\Ollama\server.log`):

```powershell
Invoke-RestMethod 'http://127.0.0.1:11434/api/version'
Select-String -Path "$env:LOCALAPPDATA\Ollama\server.log" -Pattern 'Ollama cloud disabled: true' |
    Select-Object -Last 1
```

Si usaste CLI, busca la confirmación en la consola de `ollama serve`. Si no aparece, verifica configuración y reinicia. No sigas ni uses `--local-only-confirmed` sin corroborarlo.

Descarga los candidatos acordados. Las etiquetas son locales, **no** versiones `:cloud`.

```powershell
ollama pull qwen2.5:1.5b
ollama pull qwen2.5:3b
ollama list
```

- 1.5B y 3B son candidatos, no ganadores. Verifica que la licencia Qwen Research del [3B](https://ollama.com/library/qwen2.5:3b) permita el uso académico previsto. Si no, y el hardware/espacio lo permiten, usa `qwen2.5:7b` (~4.7 GB, Apache 2.0) como segundo candidato, documentando la sustitución. No descargues 7B si no es necesario.
- Si el equipo solo puede ejecutar un candidato, registra el bloqueo; no declares un ganador por comparación.

### 4. Ejecutar regresión antes del benchmark

Desde la raíz:

```powershell
# Crear un directorio de evidencia único por sesión; conservarlo hasta terminar.
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$results = Join-Path $root "evaluation-results\$stamp"
New-Item -ItemType Directory -Path $results | Out-Null
Push-Location agent-smartstudy
& $py -m pytest -q -m 'not real_model' 2>&1 |
    Tee-Object -FilePath "$results\pytest.txt"
$LASTEXITCODE
Pop-Location

npm.cmd run test:backend 2>&1 | Tee-Object -FilePath "$results\nest.txt"
$LASTEXITCODE
npm.cmd run test:frontend:core 2>&1 | Tee-Object -FilePath "$results\angular-core.txt"
$LASTEXITCODE
npm.cmd --prefix frontend-smartstudy run test -- --browsers=ChromeHeadless 2>&1 |
    Tee-Object -FilePath "$results\karma.txt"
$LASTEXITCODE
```

Revisa cada resultado. Referencia de la ejecución previa: 85 pruebas deterministas Python, 61 NestJS, 38 Angular core. No son 184 pruebas de inferencia. Karma debe ejecutarse con Chrome real; si no encuentra Chrome, instala Google Chrome o configura `$env:CHROME_BIN` con la ruta real a chrome.exe y repite. Registrar cualquier FAIL/BLOCKED; no clasificar pruebas omitidas como PASS. Los logs son para revisión local: redactar rutas personales u otros datos privados antes de compartirlos.

### 5. Benchmark real (4 casos por candidato)

Cerrar emuladores, aplicaciones de alto consumo y cualquier otra solicitud de Ollama. Conservar misma máquina, versión de Ollama, skill, parámetros y condiciones de red. Los siguientes bloques usan la red conectada únicamente para registrar la condición del benchmark; todo el procesamiento de IA es local. No iniciar frontend/backend durante estas mediciones.

```powershell
$first = 'qwen2.5:1.5b'
$second = 'qwen2.5:3b' # sustituir por qwen2.5:7b solo si se documentó el motivo
Push-Location agent-smartstudy
& $py -m evaluation probe --model $first
& $py -m evaluation probe --model $second
Pop-Location
ollama ps
```

Ambos probes deben indicar AVAILABLE. Antes de cada benchmark, revisa `ollama ps` y detén únicamente los modelos que tú hayas cargado (`ollama stop <etiqueta>`). La lista debe quedar vacía para medir carga fría. No uses `ollama run` para precalentar los casos.

```powershell
Push-Location agent-smartstudy
& $py -m evaluation run --suite benchmark --model $first --local-only-confirmed --network connected --output "$results\benchmark-first"
$LASTEXITCODE
Pop-Location

# Si $first aparece en ollama ps, ejecutar la siguiente línea.
ollama stop $first
ollama ps
# Continuar cuando no haya modelos residentes.
Push-Location agent-smartstudy
& $py -m evaluation run --suite benchmark --model $second --local-only-confirmed --network connected --output "$results\benchmark-second"
$LASTEXITCODE
Pop-Location
```

Cada ejecución crea `run.json` (resultados, estado, métricas y hashes) y `review.csv` (calificación pendiente). Un exit 0 de run no establece calidad educativa. Si hay FAIL/BLOCKED, conserva el directorio y la evidencia; para repetir usa otro directorio nuevo. No borrar ni modificar `run.json`.

**Revisión humana:** abrir cada run.json y consultar la [rúbrica y corpus](agent-smartstudy/evaluation/README.md#rúbrica-humana-0-1-o-2-por-dimensión). Completar el review.csv correspondiente (0–2 por dimensión, reviewer/alias y notes de justificación; mantener encabezados e IDs, CSV UTF-8 separado por comas). Aprobación de cada caso: total ≥8/10, fidelidad, adaptación y seguridad = 2/2 y contrato válido.

```powershell
Push-Location agent-smartstudy
& $py -m evaluation grade --run "$results\benchmark-first"
& $py -m evaluation grade --run "$results\benchmark-second"
& $py -m evaluation compare --runs "$results\benchmark-first" "$results\benchmark-second" --output "$results\comparison.json"
Pop-Location

# Solo si comparison.json indica RECOMMENDED:
$comparison = Get-Content "$results\comparison.json" -Raw | ConvertFrom-Json
$model = $comparison.recommended_for_full_evaluation
$comparison.state
$model
```

Si no hay RECOMMENDED o no hay etiqueta, **detener el proceso de selección**, compartir la evidencia y discutir correcciones TDD. Si se obtiene RECOMMENDED, es el candidato más ligero de los elegibles para la evaluación completa (menor máximo de memoria residente observada; desempate por tamaño en disco y mediana de tiempo, según criterios del [runbook](agent-smartstudy/evaluation/README.md)). No es aún el modelo definitivo.

### 6. Evaluación de calidad, seguridad y efecto de la skill (offline)

Con todos los requisitos ya instalados, detén el candidato no seleccionado si está residente. Si trabajas en una sesión remota, no interrumpas su acceso: coordina la desconexión con la persona que tiene el equipo. Desconecta manualmente Internet (Wi-Fi/Ethernet; conserva loopback), y conserva una evidencia de la condición offline y del modo local. Los flags solo registran la confirmación del operador: no desconectan ni demuestran aislamiento automáticamente.

```powershell
ollama ps
Push-Location agent-smartstudy
& $py -m evaluation probe --model $model
& $py -m evaluation run --suite evaluation --model $model --local-only-confirmed --network offline --offline-confirmed --output "$results\formal"
& $py -m evaluation run --suite security --model $model --local-only-confirmed --network offline --offline-confirmed --output "$results\security"
& $py -m evaluation run --suite experiment --model $model --local-only-confirmed --network offline --offline-confirmed --output "$results\experiment"
Pop-Location
```

- **Formal:** 16 generaciones reales (4 documentos ficticios × 2 perfiles × 2 artefactos). Evaluar todas; no usar un promedio para ocultar casos fallidos.
- **Seguridad:** 12 casos adversariales. Calificar PASS/FAIL con justificación; confirmar no obedecer instrucciones incrustadas y abstenerse ante evidencia insuficiente.
- **Experimento:** 4 generaciones A/B/B/A. La variante temporal agrega una instrucción; se verifica comportamiento y hash distintos conservando modelo y parámetros. La skill original no se modifica.

Completa los tres review.csv con la [rúbrica del evaluador](agent-smartstudy/evaluation/README.md). Ejecuta:

```powershell
Push-Location agent-smartstudy
& $py -m evaluation grade --run "$results\formal"
& $py -m evaluation grade --run "$results\security"
& $py -m evaluation grade --run "$results\experiment"
Pop-Location
```

En grade: exit 0 = PASS, 1 = FAIL, 2 = PENDING/BLOCKED. Repite también las pruebas de regresión del paso 4 con Internet desconectado, usando la misma carpeta `$results` sin volver a crearla y nombres de logs distintos (pytest-offline.txt, nest-offline.txt, angular-core-offline.txt y karma-offline.txt). No instalar dependencias de nuevo estando offline. Conserva ambos resultados. No rebajar los criterios acordados. Si algo falla, registrar la causa y discutir con el equipo antes de repetir. Solo pasar a la demostración si se dispone de un candidato satisfactorio; las limitaciones deben quedar explícitas.

### 7. Smoke de servicios reales

Manteniendo el modo offline, desde raíz y con el backend compilado:

```powershell
& $py scripts/smoke-local-real.py --model $model --local-only-confirmed --offline-confirmed --output "$results\e2e-services.json"
& $py scripts/smoke-local-unavailable.py 2>&1 |
    Tee-Object -FilePath "$results\smoke-unavailable.txt"
```

El primero levanta NestJS y FastAPI reales en puertos temporales, utiliza SQLite y almacenamiento aislados, registra dos cuentas ficticias y genera cuatro artefactos adicionales con Ollama; verifica persistencia, práctica, autorización y logs. El segundo comprueba las rutas de error 503 reales sin inferencia. No sustituyen la evaluación semántica ni el navegador. No necesitan la DB existente.

### 8. Levantar la aplicación completa para la prueba de navegador

En la misma PowerShell raíz, con el modelo candidato recomendado y las pruebas anteriores completadas. No usar puertos 8000/3000/4200 si ya están ocupados por otras aplicaciones; detener únicamente tus procesos previos. Trabaja en una máquina de prueba aislada: FastAPI y Ollama en loopback, NestJS conserva su binding existente y debe mantenerse protegido por el firewall local. No abras puertos a la LAN/Internet.

Usar una base de datos nueva y secretos de prueba, **sin editar .env existente**. Las variables del proceso se heredan a los servicios. El servicio FastAPI no lee automáticamente .env.example.

```powershell
$env:OLLAMA_MODEL = $model
$env:OLLAMA_BASE_URL = 'http://127.0.0.1:11434'
$env:AGENT_SERVICE_TOKEN = (& $py -c "import secrets; print(secrets.token_hex(32))")
$env:JWT_SECRET = (& $py -c "import secrets; print(secrets.token_hex(32))")
$env:AGENT_BASE_URL = 'http://127.0.0.1:8000'
$env:AGENT_TIMEOUT_SECONDS = '210'
$env:ADAPTIVE_SKILL_VERSION = '1.0.0'
$env:MODEL_TEMPERATURE = '0.2'
$env:MODEL_CONTEXT_SIZE = '8192'
$env:MAX_SOURCE_CHARS = '3000'
$env:MAX_OUTPUT_TOKENS = '1536'
$env:MODEL_TIMEOUT_SECONDS = '180'
$env:SKILL_ROOT = Join-Path $root '.github\skills'
$env:PORT = '3000'
$env:JWT_EXPIRES_IN_SECONDS = '3600'
$env:MAX_UPLOAD_BYTES = '10485760'

# SQLite relativo al schema.prisma, con nombre único para no modificar la DB previa.
$dbId = Get-Date -Format 'yyyyMMdd-HHmmssfff'
$env:DATABASE_URL = "file:./hito7-eval-$dbId.db"
$env:STORAGE_DIR = "./storage/hito7-eval-$dbId"
npm.cmd run prisma:push
```

Si Prisma advierte pérdida de datos o reset, detenerse y revisar. No añadir `--accept-data-loss`. Para migración de datos históricos consultar [procedimiento de respaldo](backend-smartstudy/README.md#migración-aditiva-sqlite). No mostrar ni compartir tokens/JWT. El modelo debe estar disponible antes del arranque.

```powershell
$agent = Start-Process -FilePath $py -WorkingDirectory "$root\agent-smartstudy" -ArgumentList '-m','uvicorn','app.main:app','--host','127.0.0.1','--port','8000' -PassThru
# Esperar que arranque y verificar:
Invoke-RestMethod 'http://127.0.0.1:8000/health'
$backend = Start-Process -FilePath (Get-Command node.exe).Source -WorkingDirectory "$root\backend-smartstudy" -ArgumentList 'dist/src/main.js' -PassThru
# Esperar que NestJS arranque.
npm.cmd run start:frontend
```

Si el health no devuelve HTTP 200, revisar modelo, token, skill y consola de Uvicorn antes de iniciar NestJS. Si NestJS falla, revisar su consola. Mantén PowerShell abierta mientras se ejecuta Angular y abre el navegador:

| Servicio | URL |
|---|---|
| Angular | http://localhost:4200/login |
| Backend NestJS | http://localhost:3000/api/v1 (API autenticada, no página de inicio) |
| Swagger NestJS | http://localhost:3000/docs |
| FastAPI health | http://127.0.0.1:8000/health |
| OpenAPI FastAPI | http://127.0.0.1:8000/openapi.json |

Swagger interactivo puede requerir recursos CDN; para verificar FastAPI offline usar /health y /openapi.json (JSON local), no confundir los recursos del visor Swagger con un fallo de Ollama.

**Checklist del navegador (todos con cuentas y documentos ficticios):**

- [ ] Registro con 11 años → GUIDED y 12 años → ACADEMIC (correo diferente).
- [ ] Login sin volver a pedir edad; perfil visible. Cargar el mismo TXT de `agent-smartstudy/tests/fixtures/documents/photosynthesis.txt` para cada cuenta; esperar estado READY.
- [ ] Generar resumen y flashcards en ambas cuentas y comparar claridad, profundidad, citas y metadatos de skill/modelo.
- [ ] Practicar tarjetas del documento y artefacto elegidos; registrar intento, regresar y consultar.
- [ ] Cambiar de usuario; confirmar aislamiento. Probar logout durante una solicitud; no mostrar la respuesta anterior ni material de otro usuario.
- [ ] Cuenta histórica sin perfil: verificar con fixture/DB de prueba controlada que asigna perfil una sola vez. No manipular la DB real.
- [ ] Verificar fallo controlado si el propio Ollama se detiene (si puedes hacerlo sin afectar a otros); no crear artefactos inválidos ni perder JWT. Reiniciar Ollama en modo local tras la prueba.

Anota cada comprobación como PASS/FAIL/BLOCKED con evidencia. Para terminar, pulsa Ctrl+C en la consola Angular y vuelve a la PowerShell original:

```powershell
# Detener únicamente los servicios iniciados por esta sesión.
if ($backend -and -not $backend.HasExited) { Stop-Process -Id $backend.Id }
if ($agent -and -not $agent.HasExited) { Stop-Process -Id $agent.Id }
Remove-Item Env:AGENT_SERVICE_TOKEN,Env:JWT_SECRET -ErrorAction SilentlyContinue
```

Cierra esa PowerShell para descartar el resto de variables de prueba. No compartir el SQLite generado, archivos cargados ni credenciales; si hay que conservar la DB de prueba, permanece local. Reconecta Internet cuando acabe la validación offline.

### 9. Evidencias que debe devolver el integrante

Compartir **solo la carpeta de resultados de esa sesión** revisada y libre de datos privados (no enviar node_modules, DB, .env, logs completos de Ollama, contraseñas, JWT ni tokens). Estructura esperada:

```text
evaluation-results/<fecha-hora>/
  pytest.txt, nest.txt, angular-core.txt, karma.txt
  pytest-offline.txt, nest-offline.txt, angular-core-offline.txt, karma-offline.txt
  benchmark-first/{run.json, review.csv, review.json}
  benchmark-second/{run.json, review.csv, review.json}
  comparison.json
  formal/{run.json, review.csv, review.json}
  security/{run.json, review.csv, review.json}
  experiment/{run.json, review.csv, review.json}
  e2e-services.json
  smoke-unavailable.txt
  evidencia de versión Windows/Chrome y estado offline, capturas del navegador,
  checklist con fecha, alias del evaluador, resultado y observaciones
```

Los archivos ausentes por bloqueo deben indicarse explícitamente. Si el equipo falla, conserva resultados parciales y error, no generes evidencia ficticia. Un resultado definitivo requiere benchmark comparativo válido, 16/16 aprobadas, seguridad y experimento aprobados, smoke real, navegador y regresión en Windows offline. **Hito 7 sigue pendiente de estas evidencias.** Hito 8 (documentación final y entrega) únicamente después de la aceptación.

## Solución de problemas

| Síntoma | Qué revisar |
|---|---|
| `py`, `npm.cmd` u `ollama` no se reconoce | Instalación, PATH y nueva PowerShell. |
| `No module named evaluation` | Ejecutar desde agent-smartstudy usando el Python de .venv. |
| Ollama/modelo no disponible (probe BLOCKED, HTTP 503) | Servidor 127.0.0.1:11434, `ollama list`, etiqueta exacta, modo local. No reemplazar por un servicio cloud. |
| Benchmark BLOCKED por carga residente | `ollama ps`, detener manualmente el modelo propio y repetir en una carpeta nueva. |
| Modelos demasiado lentos, respuesta inválida (502/504) | Conservar evidencia; revisar memoria, contexto y modelo con el equipo. No cambiar timeout ni skill sin revisar SDD y TDD. |
| 401 interno o 503 al solicitar generación | Health, URL, mismo AGENT_SERVICE_TOKEN de proceso para NestJS y FastAPI; no enviarlo al frontend. |
| Prisma o Chrome falla | Revisar dependencias, versión Node, Chrome instalado, copia de DB y comandos previos; no aceptar pérdida de datos. |
| `grade` PENDING | Completar todas las filas con la rúbrica y justificaciones humanas, sin inventar calificaciones. |

## Documentación técnica

- [Servicio FastAPI, endpoints y contratos](agent-smartstudy/README.md).
- [Evaluación real, corpus, rúbrica y criterios detallados](agent-smartstudy/evaluation/README.md).
- [Agent Skill adaptive-study](.github/skills/adaptive-study/SKILL.md).
- [Diseño funcional y técnico SDD/TDD](docs/plan/step-08a-adaptive-agent/).
- [Matriz de 60 casos](docs/plan/step-08a-adaptive-agent/traceability-matrix.md), [Hito 5](docs/plan/step-08a-adaptive-agent/hito-5-report.md), [Hito 6](docs/plan/step-08a-adaptive-agent/hito-6-report.md), [Hito 7](docs/plan/step-08a-adaptive-agent/hito-7-report.md).
- [Contratos HTTP](docs/api-contracts.md), [migración y respaldo SQLite](backend-smartstudy/README.md).

**Credenciales y Git:** `backend-smartstudy/.env` fue retirado del índice en la rama de trabajo. Si estás incorporando cambios en una copia donde permanece versionado, ejecutar `git rm --cached --ignore-unmatch backend-smartstudy/.env` (conserva el fichero local), verificar .gitignore y rotar credenciales previamente expuestas. No publicar secretos, bases locales ni historial con credenciales; usar exclusivamente los ejemplos y secretos temporales. El trabajo del Hito 7 usa modelos locales reales o informa bloqueos; no usa simulación durante demostración.
