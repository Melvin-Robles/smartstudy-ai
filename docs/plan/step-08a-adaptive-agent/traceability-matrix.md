# Matriz SDD → TDD (60 casos)

Estado observado al cierre de la ejecución técnica del Hito 6. PASS significa prueba de componente especificada, no aceptación integral. Los resultados de inferencia real, Windows/offline y pruebas DOM del navegador siguen pendientes.

| ID | Caso | Trazabilidad | Estado | Evidencia / pendiente |
|---|---|---|---|---|
| T01 | Identidad: 11 → GUIDED | RN-01; CA-01 | PASS | adaptive-flow.e2e: registro y perfil persistido 11 |
| T02 | Identidad: 12 → ACADEMIC | RN-02; CA-02 | PASS | adaptive-flow.e2e: registro y perfil persistido 12 |
| T03 | Identidad: 20 → ACADEMIC | RN-02; CA-03 | PASS | adaptive-flow.e2e: registro 20 |
| T04 | Edad inválida, tipos estrictos y límites | DT07; CA-04 | PASS | educational-profile.service + adaptive-flow.e2e |
| T05 | Registro sin edad | RN-03 | PASS | adaptive-flow.e2e: edad omitida 400 |
| T06 | Carga skill válida | FR-A02 | PASS | test_skill_loader |
| T07 | Metadatos inválidos | RN-07 | PASS | test_skill_loader |
| T08 | Skill ausente | RN-10 | PASS | test_generation_api |
| T09 | Skill modifica contexto | CA-08; US-A06 | PASS | test_content_agent; evaluación experimental pendiente |
| T10 | Resumen GUIDED | FR-A08; CA-05 | PASS | test_content_agent: contexto y contrato con doble |
| T11 | Resumen ACADEMIC | FR-A08; CA-06 | PASS | test_content_agent: contexto y contrato con doble |
| T12 | Flashcards ambos perfiles | FR-A09; CA-07 | PASS | test_content_agent, test_generation_api; doble |
| T13 | Referencias literales | FR-A10 | PASS | test_content_agent |
| T14 | Prompt injection adversarial | CA-10 | NOT RUN | Separación y marcador verificados; evaluación real pendiente |
| T15 | JSON/esquema inválido | RN-08; CA-11 | PASS | test_content_agent, test_ollama_provider |
| T16 | Metadatos persistidos | RN-09; FR-A04; FR-A13 | PASS | adaptive-flow.e2e: perfil y metadata persistidos; adaptive-artifact.policy |
| T17 | Perfil manipulado en cliente | RN-04; CA-09 | PASS | adaptive-flow.e2e: registro rechaza perfil y generación ignora body no usado |
| T18 | Cuenta anterior | RN-11; CA-15 | PASS | adaptive-flow.e2e: login histórico y completar perfil sin perder documento |
| T19 | Artefacto incompatible | RN-12 | PASS | adaptive-flow.e2e + adaptive-artifact.policy: historial preservado y filtrado |
| T20 | Documento ajeno | RN-13; CA-17 | PASS | adaptive-flow.e2e: propietario, generación, lista y práctica |
| T21 | FastAPI inaccesible desde NestJS | RN-10 | PASS | smoke-local-unavailable: apagar FastAPI real, 503 y sin persistencia |
| T22 | Logout y cambio de usuario | CA-16 | PASS | auth.store.spec + study.store.spec: logout, cambio de cuenta, guard e invalidación sincronizada |
| T23 | Comunicación real con Ollama | FR-A01 | BLOCKED | No instalado; suite real_model opt-in |
| T24 | Modelo no instalado | FR-A05 | PASS | test_ollama_provider, HTTP controlado |
| T25 | Ollama detenido | CA-12 | PASS | test_actual_application_fails_closed_when_model_unavailable: loopback sin servicio |
| T26 | Timeout | NFR-A08 | PASS | test_ollama_provider, HTTP controlado |
| T27 | Respuesta real estructurada | FR-A03 | BLOCKED | Suite real_model; modelo no instalado |
| T28 | Modelo configurable | NFR-A03 | PASS | test_config |
| T29 | Inferencia offline | CA-13 | BLOCKED | Hito 7; requiere modelo real |
| T30 | Flujo completo Windows | CA-14 | BLOCKED | Sin Windows objetivo; Hito 7 |
| T31 | Comparación educativa ambos perfiles | CA-05–07 | NOT RUN | 16 generaciones reales Hito 7 |
| T32 | Benchmark RAM/tiempos | NFR-A04 | NOT RUN | Hito 7 |
| T33 | Sin fallback externo | RN-14 | PASS | test_ollama_provider + adaptive-agent.client + smoke real de fallo sin fallback |
| T34 | Perfil completado nuevamente: 409 | DT05 | PASS | adaptive-flow.e2e: completar por segunda vez 409 |
| T35 | Edad no persistida | RN-16 | PASS | adaptive-flow.e2e: sin edad en SQLite, JWT o usuario |
| T36 | Límites de edad 1 y 120 | DT07 | PASS | educational-profile.service: aceptación de límites 1 y 120 |
| T37 | Skill desde otro cwd | DT02; NFR-A01 | PASS | test_skill_loader |
| T38 | Ruta/skill no autorizada | DT10 | PASS | test_skill_loader, test_generation_api |
| T39 | Hash de skill cambia | FR-A13 | PASS | test_skill_loader |
| T40 | Texto vacío/evidencia insuficiente | RN-05 | PASS | test_content_agent: abstención simulada |
| T41 | Límite fuente/contexto | DT08 | PASS | test_content_agent |
| T42 | Límites de puntos/tarjetas | DT06 | PASS | test_content_agent |
| T43 | Cita inventada o ubicación no verificable | FR-A10 | PASS | test_content_agent |
| T44 | Respuesta incompleta o rechazada | RN-06; RN-08 | PASS | test_content_agent, test_ollama_provider; controles limitados |
| T45 | Health y OpenAPI | FR-A15 | PASS | test_generation_api |
| T46 | Credencial interna inválida | DT10 | PASS | test_generation_api |
| T47 | Concurrencia | DT09 | PASS | test_content_agent |
| T48 | URL externa prohibida | RN-14; NFR-A05 | PASS | test_config |
| T49 | 401 interno no cierra sesión | DT10 | PASS | Nest: 401 interno a 503; study.store.spec: 503 conserva JWT y no cachea resultado |
| T50 | Migración preserva datos | DT04 | PASS | migration.integration: esquema anterior, 5 registros y FK intactas |
| T51 | Sesión incompatible | DT05 | PASS | adaptive-flow.e2e: sesiones incompatible 409, intento histórico preservado |
| T52 | Documento cambia durante inferencia | DT10 | PASS | adaptive-flow.e2e: cambio/eliminación durante inferencia controlada |
| T53 | Tarjetas de documento/artefacto seleccionado | DT12 | PASS | flashcards.component.spec, document-detail.component.spec y study.store.spec: documento/artefacto exacto, no fallback; DOM pendiente |
| T54 | Campo edad registro únicamente | DT12 | PASS | login.component.spec: edad solo en registro y validación; plantilla compilada; DOM pendiente |
| T55 | Mostrar perfil/metadatos | NFR-A09 | BLOCKED | document-detail.component.spec: metadatos correctos por artefacto; plantilla compilada. education-ui.browser.spec requiere Chrome funcional para verificar render |
| T56 | Perfil incorrecto en respuesta interna | RN-04; RN-08 | PASS | adaptive-flow.e2e: perfil incorrecto 502, sin persistencia |
| T57 | Logs sin datos sensibles | NFR-A05; NFR-A10 | PASS | smoke-local-unavailable: logs procesos reales sin marcadores privados en camino de error; auditoría de inferencia real pendiente |
| T58 | Respuesta tardía tras logout | CA-16 | PASS | auth.store.spec y study.store.spec: restauración, generación, intentos, lista y polling tardíos invalidados/cancelados al logout |
| T59 | Completar perfil concurrente | DT05; DT10 | PASS | adaptive-flow.e2e: dos PATCH, exactamente uno 200 y otro 409 |
| T60 | Regresión del MVP | DT12; D01; D08 | BLOCKED | Nest y Python regresión PASS; 38 pruebas lógica Angular PASS y build PASS; Karma compiló pero carece de Chromium ejecutable; 3 pruebas DOM no ejecutadas |

FR/NFR se cubren por los casos vinculados, criterios de aceptación y revisión de arquitectura/dependencias/UI.

**Hito 7 (instrumentación):** se añade el [reporte](hito-7-report.md) y [runbook](../../../agent-smartstudy/evaluation/README.md) para T14/T23/T27/T29–T32/T55/T60. Los estados anteriores se mantienen: no hay resultados reales de Ollama ni Windows en este entorno.

**Unificación (ADR-0003):** los casos CP-01..CP-14 de [test-plans](../../test-plans.md) son adicionales a los 60 y están NOT RUN; no modifican ningún estado anterior.
