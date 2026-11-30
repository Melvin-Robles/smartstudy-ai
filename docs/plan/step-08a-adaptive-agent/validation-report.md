# Informe de validación — Hito 4

**Fecha:** 2026-11-29. Entorno Linux, Python 3.12.14, Node 24.22.3, npm 11.19.1. Base Git 5ef180f, rama local feature/adaptive-study-agent.

## Línea base real

| Actividad / comando | Resultado |
|---|---|
| npm ci frontend y backend | PASS |
| npm run prisma:generate | PASS; no migración ejecutada |
| npm run lint:backend | PASS |
| npm run build:backend | PASS |
| npm run test:backend | PASS: 2 suites, 3 pruebas |
| npm run build:frontend | PASS |
| npm run test:frontend | BLOCKED: Chrome no encontrado |
| CHROME_BIN=/usr/bin/chromium npm --prefix frontend-smartstudy run test -- --browsers=ChromeHeadless | BLOCKED: launcher presente sin binario /usr/lib/chromium/chromium |

No había una base SQLite incluida en el ZIP (solo schema.prisma); no se realizó una copia ni migración de datos. El .env estaba versionado; se retiró del índice y se agregó a .gitignore. El historial anterior permanece intacto y puede conservar credenciales: rotarlas si eran válidas; no se publica el historial.

## Evidencia TDD real

| Ciclo | Comando (desde agent-smartstudy/) | RED | GREEN |
|---|---|---|---|
| 1 | python -m pytest tests/unit/test_config.py tests/unit/test_skill_loader.py -q | 19 fallos (componentes todavía ausentes) | 19 PASS |
| 2 | python -m pytest tests/unit/test_content_agent.py tests/integration/test_generation_api.py -q | 27 fallos (componentes todavía ausentes) | 27 PASS |
| 3 | python -m pytest tests/unit/test_ollama_provider.py -q | 14 fallos (adaptador aún stub no disponible) | 14 PASS |
| Refactor y casos complementarios | python -m pytest -q | No aplica a conjunto de regresión | 70 PASS, 3 omitidos opt-in |

Los tres ciclos se ejecutaron antes/después de escribir los componentes; los dos primeros RED prueban ausencia de módulos (no un fallo de reglas ya implementadas). Refactor: mover creación de errores a core, ocultar token en repr, documentar errores OpenAPI y ampliar casos. Dos avisos de deprecación de dependencias (AnyIO/pytest y Starlette TestClient/HTTPX); no errores de pruebas.

**Límites:** no se instaló Ollama ni se ejecutó modelo real en este entorno. Las 3 pruebas real_model se omitieron por diseño. No se afirmó que el contenido real superó la rúbrica. Windows, offline y benchmark pendientes; 16 generaciones pendientes. Los 60 IDs de trazabilidad del producto no son el número de ejecuciones de pytest (parametrizadas). Ver matriz.

## Evidencia de uso consciente de IA

- Prompt inicial del estudiante: evaluar SmartStudyAI frente a actividad de FastAPI y Agent Skills; no modificar ni rediseñar UI; diseñar por SDD/TDD. Se revisó el ZIP estáticamente.
- Refinamiento: usar exclusivamente modelo local compatible con Windows. Se descartó Gemini para el incremento; Ollama se aprobó explícitamente.
- Refinamiento: aprobar 10 decisiones SDD, 12 técnicas y 8 TDD antes del código. Se definieron 60 casos, benchmark y evaluación humana.
- Prompt de ejecución: "Perfecto, iniciemos Hito 4". Se preparó rama independiente y se implementaron módulos por ciclos con pruebas.
- Criterio humano: se mantuvieron UI y backend existente para próximos hitos; se separó el doble de test del runtime; no se afirmó inferencia real ni regresión de Angular completa sin evidencia.
- Limitaciones: validación literal no garantiza verdad semántica ni seguridad para niños; filtrado defensivo de patrones conocidos y abstención son controles parciales. Hardware del instructor desconocido. El límite conservador de contexto se valida mediante benchmark de modelo.

## Smoke HTTP real del servicio

Se inició Uvicorn en 127.0.0.1 con un puerto loopback reservado para un modelo no disponible. OpenAPI devolvió 200; health 503; generación sin credencial 401; generación autorizada 503 MODEL_UNAVAILABLE. No fue una prueba de inferencia. Compilación Python y git diff --check correctos.

Matriz al concluir: 26 PASS (alcance de componentes), 29 NOT RUN, 5 BLOCKED. Las pruebas globales pendientes requieren Hitos 5–7.
