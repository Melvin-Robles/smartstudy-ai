# Hito 8 — Documentación final y entrega

**Fecha:** 29/11/2026 · **Estado: IN_REVIEW (paquete preparado; cierre condicionado).** El Hito 8 se preparó a petición explícita del equipo antes de la aceptación del Hito 7, que el reporte anterior fijaba como condición previa. Por eso este informe **no declara cerrados ni el Hito 7 ni el Hito 8**.

## Qué se entrega

| Entregable | Estado |
|---|---|
| Unificación de la línea Ollama con los modos de práctica, búsqueda, sesión expirada y skills de desarrollo ([ADR-0003](../../adrs/ADR-0003-unified-practice-modes.md), [registro de cambios](../../change-log-practice-modes.md)) | Implementada, **sin ejecutar** build ni pruebas |
| Prevalencia de Ollama: sin Gemini en código ni configuración; `.env` con clave retirado; `.gitignore` reforzado | Verificado por revisión de archivos |
| README raíz reescrito: requisitos y puesta en marcha, funcionalidad de la API, skills y su interacción con el agente | Entregado |
| Runbook Windows del Hito 7 (movido desde el README sin cambiar comandos ni criterios) | Entregado |
| Checklist de evidencias del Hito 7 y verificador `scripts/check-hito7-evidence.py` (con 8 pruebas) | Entregado; el verificador no genera resultados |
| `AGENTS.md`, `.github/copilot-instructions.md` y tres skills de desarrollo; `adaptive-study` intacta | Entregado |
| Documentación SDD/TDD actualizada: requisitos FR-017..022, historias US-007..009, casos CP-01..CP-14, trazabilidad, arquitectura frontend y contratos | Entregado |

## Qué NO se pudo completar (y por qué)

El **Hito 7** consiste en validar con un modelo real: benchmark de candidatos, 16 generaciones, 12 adversariales, experimento A/B/B/A, evaluación offline en Windows, smoke con inferencia, prueba de navegador y calificación humana con rúbrica. Requiere Ollama, un modelo descargado, Windows, Chrome y evaluadores humanos. El entorno donde se preparó esta entrega no los tiene y no tiene red ni dependencias instaladas. Siguiendo las reglas del proyecto (no simular inferencia, no inventar PASS, métricas, capturas ni calificaciones), **no se ejecutó ni se rellenó ninguna evidencia**. Ver el [checklist](hito-7-evidence-checklist.md): las 12 evidencias están PENDING. Tampoco se ejecutaron `npm run build`, `npm test` ni `pytest`: no hay `node_modules` ni paquetes Python; solo se verificó la sintaxis TypeScript de los archivos modificados y las pruebas del verificador con un corredor mínimo.

## Verificación pendiente antes de aceptar el paquete

1. Instalar dependencias y ejecutar `npm run build:backend`, `npm run build:frontend`, `npm run test:backend`, `npm run test:frontend:core` y `pytest -m "not real_model"`. Referencia histórica: 85 Python, 61 NestJS y 38 Angular core; la unificación añade pruebas (Angular: interceptor, guard, store, selección, intensivo, flashcards; Python: verificador), así que los totales cambiarán y deben registrarse aparte.
2. Ejecutar los pasos 2 a 9 del [runbook](hito-7-runbook-windows.md) en Windows y devolver la carpeta de evidencias; revisarla con `python scripts/check-hito7-evidence.py`.
3. Prueba de navegador de los flujos nuevos (CP-08, CP-10, CP-12, CP-13) además del checklist del runbook.

## Riesgos y limitaciones

- Las pruebas nuevas se escribieron sin poder ejecutarlas; pueden requerir ajustes menores de tipos o del entorno de Karma.
- No hay modelo final elegido; la calidad educativa no está evaluada. No desplegar para menores reales.
- El progreso del Repaso intensivo es local (no se persiste); reiniciar o salir lo borra.
- La clave de Gemini que venía en el `.env` entregado debe considerarse expuesta: rotarla y retirar el archivo del historial de Git.
- Las respuestas muy largas de flashcards (más de ~500 caracteres) pueden no caber sin recortarse en las tarjetas del Repaso intensivo; conviene medirlo con el modelo real.

## Criterios de cierre

Hito 7: benchmark válido, 16/16 aprobadas, seguridad y experimento aprobados, smoke con inferencia, regresión y navegador en Windows offline, y aceptación del equipo. Hito 8: lo anterior más la verificación pendiente de este informe y la revisión institucional del paquete.

## Uso consciente de IA

Claude (Anthropic) apoyó la fusión del código, las skills, las pruebas y la documentación de este paquete. Se descartó simular resultados de validación. Las decisiones de aceptación, la elección del modelo y la calificación educativa siguen siendo humanas.
