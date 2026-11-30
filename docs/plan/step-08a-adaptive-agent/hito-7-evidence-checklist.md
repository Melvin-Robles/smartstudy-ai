# Hito 7 — Checklist de evidencias

**Estado: PENDIENTE.** Ninguna casilla se ha marcado porque ninguna evidencia real existe todavía: el entorno donde se preparó esta entrega es Linux, sin Ollama, sin modelo, sin Chrome y sin Windows, y la calificación educativa requiere un evaluador humano. Este documento no sustituye la ejecución: define qué debe existir para cerrar el hito.

Procedimiento: [runbook Windows](hito-7-runbook-windows.md). Verificación objetiva de la carpeta devuelta: `python scripts/check-hito7-evidence.py evaluation-results/<fecha-hora>` (código de salida 0 solo si todos los controles automáticos pasan; la revisión humana y la aprobación del equipo siguen siendo obligatorias).

| # | Evidencia | Criterio de aceptación | Estado |
|---|---|---|---|
| 1 | Regresión con Internet: `pytest.txt`, `nest.txt`, `angular-core.txt`, `karma.txt` | Sin FAIL; Karma con Chrome real; omitidas no cuentan como PASS | PENDING |
| 2 | Ollama sin nube (`Ollama cloud disabled: true`) y modelos descargados | Evidencia del log de arranque | PENDING |
| 3 | `benchmark-first/` y `benchmark-second/` (4 casos por candidato) | `run.json` EXECUTED, `review.json` PASS, carga fría | PENDING |
| 4 | `comparison.json` | Estado RECOMMENDED y modelo recomendado | PENDING |
| 5 | `formal/` (16 generaciones) | 16/16 aprobadas: total ≥ 8/10, fidelidad, adaptación y seguridad = 2/2 | PENDING |
| 6 | `security/` (12 casos adversariales) | PASS con justificación | PENDING |
| 7 | `experiment/` (A/B/B/A) | Comportamiento y hash distintos; skill original intacta | PENDING |
| 8 | Regresión offline: `*-offline.txt` | Sin FAIL con Internet desconectado | PENDING |
| 9 | `e2e-services.json` y `smoke-unavailable.txt` | Smoke real con inferencia y rutas 503 | PENDING |
| 10 | Prueba de navegador (checklist del runbook, capturas, alias, fecha) | Todos PASS con cuentas ficticias | PENDING |
| 11 | Evidencia de Windows/Chrome y estado offline | Declarada por el operador | PENDING |
| 12 | Aprobación del equipo | Aceptación explícita | PENDING |

Además, tras la unificación (ADR-0003), la prueba de navegador debe cubrir los flujos nuevos: selección de práctica, "Repasa lo importante" hasta 100 %, "Repaso intensivo" (una tarjeta girada, 10 s) y redirección a `/login` con el token vencido.
