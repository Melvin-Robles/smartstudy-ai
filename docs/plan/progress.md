# SmartStudyAI — Progress

**Última actualización:** 2026-11-29 (unificación ADR-0003)
**Estado global:** monorepo Angular + NestJS + FastAPI en validación incremental

## Estado por Step

| Step | Estado | Evidencia |
|---|---|---|
| 00 | IN_REVIEW | documentación inicial; no se marca como completado |
| 01 | IN_PROGRESS | monorepo, NestJS, Prisma, configuración, OpenAPI y pruebas base |
| 02 | IN_PROGRESS | sistema visual SmartStudy Focus aplicado en Angular y Stitch |
| 03 | IN_PROGRESS | frontend conectado al backend real con registro, JWT y autorización |
| 04 | IN_PROGRESS | shell, dashboard y navegación del MVP |
| 05 | IN_PROGRESS | biblioteca Angular conectada a carga, estados, reintento y eliminación reales |
| 06 | IN_PROGRESS | validación PDF/DOCX/TXT y extracción asíncrona de texto en backend |
| 07 | IN_PROGRESS | resumen estructurado; proveedor histórico sustituido por el agente local en 08A, UI pendiente |
| 08 | IN_PROGRESS | flashcards estructuradas, sesiones y registro de intentos desde Angular |
| 09–13 | PENDING | fuera del primer incremento |

## Nota de alcance

La implementación ahora es frontend + backend MVP. Ningún Step se declara COMPLETED sin verificación y aprobación explícita.

## Verificación ejecutada

- Instalación de dependencias Angular 22: completada.
- `ngc -p tsconfig.app.json --noEmit`: completado correctamente.
- `ngc -p tsconfig.spec.json --noEmit`: completado correctamente.
- `npm run build:frontend`: completado correctamente.
- `npm run test:frontend`: 3 pruebas exitosas.
- Integración HTTP del frontend con autenticación, documentos, artefactos y sesiones: completada.
- `npm run lint:backend`, `npm run build:backend` y `npm run test:backend`: completados correctamente.

## STEP 08A — Adaptive Educational Agent (29/11/2026)

SDD, diseño técnico y plan TDD aprobados (30 decisiones, 60 casos). Hito 4: implementación independiente FastAPI + Agent Skill + adaptador Ollama y pruebas deterministas, IN_REVIEW. La inferencia real está BLOCKED por falta del motor/modelo en el entorno; Windows/offline y evaluación real pendientes. Hito 5: APPROVED por el estudiante, integración REST local, perfiles, migración aditiva verificada sobre SQLite temporal, compatibilidad y persistencia; 61 pruebas NestJS PASS, 70 Python PASS, 3 omitidas; smoke NestJS + FastAPI real sin modelo PASS. Hito 6: APPROVED, registro, perfil legado, metadatos y selección exacta de práctica, 38 pruebas de lógica Angular PASS y build PASS; Karma BLOCKED (Chrome ejecutable ausente), tres pruebas DOM no ejecutadas. Hito 7: evaluador real, rubricado, benchmarking y runbook Windows preparados y validados determinísticamente; IN_REVIEW / BLOCKED (Ollama, modelo, Windows y Chrome no disponibles); 85 Python, 61 NestJS y 38 Angular core PASS; 3 real_model omitidas. Hito 8: paquete de entrega preparado a petición del equipo, IN_REVIEW (ver [informe Hito 8](step-08a-adaptive-agent/hito-8-report.md)); su cierre depende de la evidencia real del Hito 7. Unificación con modos de práctica, búsqueda, sesión expirada y skills de desarrollo: [ADR-0003](../adrs/ADR-0003-unified-practice-modes.md), sin ejecutar build ni pruebas. Ver [reporte Hito 4](step-08a-adaptive-agent/validation-report.md), [reporte Hito 5](step-08a-adaptive-agent/hito-5-report.md), [reporte Hito 6](step-08a-adaptive-agent/hito-6-report.md), [reporte Hito 7](step-08a-adaptive-agent/hito-7-report.md) y [matriz](step-08a-adaptive-agent/traceability-matrix.md).
