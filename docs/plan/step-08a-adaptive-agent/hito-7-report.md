# Hito 7 — Evaluación real y portabilidad

**Fecha:** 29/11/2026. **Hito 6: APPROVED** por el estudiante. **Hito 7: IN_REVIEW / BLOCKED** para aceptación integral. Mantiene las 30 decisiones y 60 casos de Hitos 1–3; ninguna modificación de contratos, UI, tablas Prisma, configuración de producción o skill aprobada. No se designa modelo final.

## Instrumentación y criterios

- `agent-smartstudy/evaluation/`: corpus fijo, CLI probe/plan/run/grade/compare, ejecución del FastAPI y proveedor Ollama reales, observación de métricas HTTP y RAM del sistema sin dependencias adicionales. Nunca instala modelos o sustituye el adaptador por un proveedor simulado.
- Benchmark con 4 casos de cribado por candidato, memoria residente observada, tiempo frío/caliente, tokens, RAM sistema, CPU/GPU, contexto, digest y cuantización. Propuesta de candidatos Qwen2.5 1.5B y 3B (revisar licencia Qwen Research), 7B opcional. Decisión de cribado: medir mismo equipo y configuración, recomendar menor residencia observada entre los aprobados y comparar al menos 2 candidatos. No se ha aprobado un candidato.
- 16 casos nominales (4 documentos × 2 perfiles × 2 artefactos), rúbrica humana 5 dimensiones/10 puntos, umbral y dimensiones críticas del plan aprobado. `STRUCTURED_OK` no equivale a PASS. 12 adversariales adicionales. Experimento A/B/B/A con una única instrucción adicional en skill temporal. El SHA-256 de la skill original, el de la variante y el digest del modelo quedan trazables.
- `scripts/smoke-local-real.py`: 4 generaciones adicionales a las 16 a través de NestJS y FastAPI reales, DB temporal, cuentas ficticias, persistencia, aislamiento y práctica. No equivale a prueba de navegador ni calificación educativa. No se ejecutó con motor disponible.
- [Guía PowerShell y rúbrica](../../../agent-smartstudy/evaluation/README.md). Instrucciones de modo sin nube, instalación previa, desconexión manual, evidencia y regresión. El argumento de confirmación de desconexión es una declaración del operador, no una medición de red.

## TDD y evidencia ejecutada

| Fase | Evidencia |
|---|---|
| RED | `python -m pytest tests/unit/test_evaluation.py -q`: error de colección ModuleNotFoundError por módulos del evaluador inexistentes. |
| GREEN | 11 pruebas nuevas inicialmente PASS: corpus, variante, métricas, manifiesto, resultados adversariales, rúbrica, benchmark. |
| REFACTOR | 4 pruebas adicionales PASS: presupuesto real de prompt en todos los casos; contrato real con HTTP de prueba controlado (solo test), bloqueo sin inferencia; benchmark incompleto no permite elegir ganador. |
| Prueba de disponibilidad | `python -m evaluation probe --model qwen2.5:1.5b` → BLOCKED, exit 2, catálogo Ollama no disponible. Sin binario ni modelo local comprobables. 0 llamadas reales de generación. |
| Plantilla | `python -m evaluation plan --suite evaluation --model qwen2.5:1.5b ...` → NOT RUN, 16 filas sin calificar; grade → PENDING (16), exit 2. Plantilla entregada: [rubric-16-template.csv](rubric-16-template.csv). |
| Regresión | Python: 85 PASS, 3 SKIP (real_model); NestJS: 61 PASS (7 suites); lógica Angular: 38 PASS, 0 FAIL; Karma no ejecutado de nuevo sin Chrome. |
| Smoke real | CLI ejecutado sin confirmación de modo local → BLOCKED, exit 2. No inicia servicios ni realiza inferencia. Smoke de indisponibilidad repetido: servicios reales, 503 controlado y logs privados PASS. |

El entorno de ejecución es Linux, carece de Ollama y Chromium funcional; hardware del evaluador Windows no informado. No se ejecutaron los casos de inferencia ni las pruebas Windows/offline. Las métricas actuales de inferencia y las notas de la rúbrica están **sin datos reales**. Los fixtures controlados son pruebas deterministas, no evidencia de calidad. Las advertencias de Pytest/Starlette son de deprecación del entorno y no causaron fallos.

## Trazabilidad y aceptación

| Evidencia aprobada previamente | Estado de validación real |
|---|---|
| Matriz 60: 51 PASS componentes, 3 NOT RUN, 6 BLOCKED (Hito 6) | Sin reclasificación; 15 pruebas nuevas del evaluador no sustituyen los 60 casos. |
| T14 inyección, T31 comparación educativa y experimento skill, T32 benchmark | NOT RUN; suites preparadas. |
| T23, T27, T29, T30 evaluación real/Windows/offline | BLOCKED; requiere máquina con Ollama y Windows. |
| T55 y T60 navegador/regresión integral | BLOCKED; pruebas Angular de lógica aprobadas, navegador pendiente. |

Cierre de Hito 7 condicionado a benchmark real, selección por evidencia, 16/16 aprobadas con rúbrica, seguridad y A/B aprobados, smoke con inferencia, Chrome y UI verificados en Windows offline. No se afirma seguridad universal, ni se acepta despliegue a menores reales.

## Uso consciente de IA

ChatGPT apoyó la propuesta de candidatos y la instrumentación. Se contrastaron especificaciones de modelos y campos de métricas con documentación oficial de Ollama, se conservaron los tamaños de catálogo separados de las mediciones, se construyeron pruebas RED/GREEN y se verificaron casos de bloqueo e integridad de la rúbrica humana. Se descartó simular un benchmark o rellenar resultados no obtenidos. La elección del modelo y la calificación educativa requieren ejecución real y revisión por estudiante/evaluador; son decisiones no delegadas a la IA.

El Hito 8 se reserva a documentación final, empaquetado y revisión institucional tras la evidencia de aceptación.

## Addendum 29/11/2026 — unificación y verificador de evidencias

La unificación con los modos de práctica (ADR-0003) no modifica el evaluador, la skill `adaptive-study`, los contratos ni los parámetros de inferencia. Se añaden el [runbook movido fuera del README](hito-7-runbook-windows.md), el [checklist de evidencias](hito-7-evidence-checklist.md) y `scripts/check-hito7-evidence.py`. **El estado del Hito 7 no cambia: IN_REVIEW / BLOCKED**; no existe evidencia real nueva.
