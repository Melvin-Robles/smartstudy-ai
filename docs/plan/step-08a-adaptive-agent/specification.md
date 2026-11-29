# SDD-ADAPTIVE-001 — Especificación v1.0

**Estado:** APPROVED (29/11/2026). Incremento STEP 08A. La aprobación consta en la conversación de diseño.

## Objetivo y alcance

Extender SmartStudyAI con una API FastAPI y un agente educativo que active una Agent Skill real para generar resúmenes y flashcards adaptados a un perfil, mediante Ollama local. Conservar Angular, NestJS, SQLite/Prisma y SmartStudy Focus. No introducir RAG, OCR, chat, microservicios adicionales ni despliegue para menores reales. Las cuentas y documentos de evaluación serán ficticios. No usar servicios de IA cloud para el incremento.

## Decisiones aprobadas

| ID | Decisión |
|---|---|
| D01 | Conservar Angular y NestJS; API FastAPI creada desde cero. |
| D02 | Un agente, una skill, dos perfiles. |
| D03 | GUIDED para menores de 12; ACADEMIC desde 12 inclusive. |
| D04 | Solicitar edad en años y persistir solamente el perfil. |
| D05 | Resúmenes y flashcards adaptativos. |
| D06 | Ollama y modelo local configurable en Windows; simulación solamente en tests. |
| D07 | Preservar cuentas, documentos y progreso; completar perfil de cuentas antiguas. |
| D08 | Mantener SmartStudy Focus y UI existente. |
| D09 | pytest para Python; conservar Jest y framework Angular. |
| D10 | Seguridad, privacidad, autorización y procesamiento local. |

## Requisitos funcionales

| ID | Requisito |
|---|---|
| FR-A01 | Inferencia con modelo local. |
| FR-A02 | Carga y activación de la skill. |
| FR-A03 | Respuestas estructuradas compatibles con SmartStudyAI. |
| FR-A04 | Registrar modelo utilizado. |
| FR-A05 | Gestionar indisponibilidad del modelo. |
| FR-A06 | Solicitar edad al registrarse. |
| FR-A07 | Clasificar en el servidor. |
| FR-A08 | Resúmenes adaptativos. |
| FR-A09 | Flashcards adaptativas. |
| FR-A10 | Referencias verificables contra la fuente. |
| FR-A11 | Clasificar cuentas existentes. |
| FR-A12 | Excluir artefactos incompatibles. |
| FR-A13 | Registrar skill y versión. |
| FR-A14 | Aislamiento por usuario. |
| FR-A15 | Contratos OpenAPI. |

Todos son P0.

## Reglas de negocio

| ID | Regla |
|---|---|
| RN-01 | Edad < 12: GUIDED. |
| RN-02 | Edad >= 12: ACADEMIC, sin eliminar protecciones de menores. |
| RN-03 | Clasificación obligatoria para cuentas nuevas. |
| RN-04 | Perfil determinado por servidor, no por la petición pública. |
| RN-05 | Contenido fundamentado en documento fuente. |
| RN-06 | Restricciones de seguridad educativa en ambos perfiles. |
| RN-07 | Activar la skill durante la generación. |
| RN-08 | Rechazar resultados que incumplan validaciones. |
| RN-09 | Registrar metadatos de generación. |
| RN-10 | Sin fallback silencioso. |
| RN-11 | Completar perfil de usuarios anteriores. |
| RN-12 | Regenerar materiales incompatibles. |
| RN-13 | Aislamiento por propietario. |
| RN-14 | Ejecución funcional con modelos locales. |
| RN-15 | Simulación solo en tests. |
| RN-16 | No persistir edad exacta ni fecha de nacimiento. |

## Requisitos no funcionales

| ID | Requisito |
|---|---|
| NFR-A01 | Windows nativo sin WSL ni Docker obligatorios. |
| NFR-A02 | Inferencia offline tras instalación. |
| NFR-A03 | Modelo configurable. |
| NFR-A04 | Medir consumo y tiempos en equipo objetivo. |
| NFR-A05 | No enviar documentos o datos de usuarios al exterior. |
| NFR-A06 | Separación de responsabilidades. |
| NFR-A07 | Dependencias mínimas justificadas. |
| NFR-A08 | Errores y timeout controlados. |
| NFR-A09 | Mantener SmartStudy Focus. |
| NFR-A10 | Proteger credenciales y API interna. |

## Criterios de aceptación

CA-01: edad 11 → GUIDED. CA-02: edad 12 → ACADEMIC. CA-03: edad 20 → ACADEMIC. CA-04: edad inválida rechazada. CA-05/06: resúmenes guiado/académico adaptados. CA-07: flashcards adaptativas. CA-08: skill modificada influye en contexto y se verifica experimentalmente. CA-09: manipulación del perfil rechazada. CA-10: resistencia a instrucciones adversariales en el corpus de evaluación (no garantía universal). CA-11: rechazo de resultado inválido. CA-12: Ollama detenido sin fallback. CA-13: inferencia sin conexión. CA-14: flujo Windows completo. CA-15: perfil de usuario antiguo sin pérdida de datos. CA-16: aislamiento al cambiar de cuenta. CA-17: documento ajeno rechazado.

## Definition of Done

API, Agent Skill, perfiles, inferencia real local, referencias, metadatos, integración con NestJS y Angular, UI conservado, migración verificada, ejecución Windows y offline, pruebas P0 y evaluación educativa aprobadas, README, evidencia TDD y revisión Git. No declarar finalizado si una verificación obligatoria está bloqueada.
