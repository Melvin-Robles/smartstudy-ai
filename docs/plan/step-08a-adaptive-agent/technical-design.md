# Diseño técnico v1.0 — STEP 08A

**APPROVED**: DT01–DT12, 29/11/2026. Ver ADR-0002 y el README de agent-smartstudy.

| ID | Decisión |
|---|---|
| DT01 | Python 3.12; FastAPI, Uvicorn, Pydantic, HTTPX, PyYAML y pytest para tests. |
| DT02 | Paquetes app/api, core, domain, schemas, agents, services, providers y tests separados. |
| DT03 | REST HTTPX contra Ollama loopback; sin SDK adicional. |
| DT04 | Migración Prisma aditiva; conservar usuarios, artefactos, sesiones e intentos. |
| DT05 | Perfil antiguo pendiente una sola vez; filtrar material incompatible, conservar historial. |
| DT06 | GUIDED 1–3 puntos y 1–5 tarjetas; ACADEMIC 1–5 puntos y 1–8 tarjetas, según evidencia. |
| DT07 | Validar edad entero estricto 1–120; rechazar booleanos, decimales y cadenas. |
| DT08 | Límite configurable de texto y contexto; rechazar exceso sin truncar silenciosamente. |
| DT09 | Una generación concurrente, una inferencia por solicitud, sin reintentos automáticos, timeout configurable. |
| DT10 | Credencial de servicio, controles multicapa, verificación de citas y metadatos. |
| DT11 | Modelo local configurable; proveedor simulado solo en tests/doubles. |
| DT12 | Cambios mínimos Angular: registro, perfil, aislamiento y selección correcta de flashcards. |

## Arquitectura

Angular :4200 → NestJS :3000 (identidad, autorización, documentos, SQLite) → FastAPI :8000 (agente, skill, validación) → Ollama :11434. El servicio Python no recibe JWT de estudiante, correo, edad ni acceso DB. No otorga permisos. Perfil autorizado se determina en NestJS. La API interna requiere Bearer de servicio. Ollama se configura en modo sin nube.

## Contratos y componentes

- GET /health, GET /docs, GET /openapi.json.
- POST /api/v1/generate/summary y /flashcards: JSON estricto {profile, sourceText}. Respuesta 200 {payload, metadata}; payload compatible con el MVP. metadata: profile, provider, model, modelDigest, skill, skillVersion, skillHash, promptVersion.
- Errores 401, 422, 502, 503, 504 con {error:{code,message}} sin datos sensibles.
- SkillLoader carga exclusivamente adaptive-study desde ruta absoluta. YAML seguro, descripción y versionado, hash SHA-256. Activación determinista y mensaje de sistema separado del documento no confiable.
- StudyAgent maneja un único trabajo; PromptBuilder crea contexto; LLMProvider es un puerto; OllamaProvider consulta /api/tags y usa /api/chat con JSON Schema, streaming deshabilitado y tiempo limitado. No descarga modelos ni sigue redirecciones.
- ContentValidator comprueba respuesta tipada, cantidades, citas literales, estado y controles defensivos limitados. Omite location sin evidencia página. La salida interna del LLM incluye status ok / insufficient_evidence / content_rejected, con payload objeto o null, para abstención controlada. No garantiza seguridad semántica; evaluación humana obligatoria.
- Presupuesto inicial conservador de 3,000 caracteres, contexto 8,192, salida 1,536, timeout 180s; ajustable tras benchmark. El cálculo en bytes + overhead es preflight conservador, no tokenizador del modelo. Verificar contexto real durante benchmark.

## Diseño en Hitos 5 y 6

NestJS y Prisma implementados en Hito 5 (aprobado); Angular implementado en Hito 6, lógica y compilación verificadas, pruebas DOM pendientes. Los contratos y criterios aprobados se mantienen.

Prisma User.educationalProfile enum nullable. GeneratedArtifact añade educationalProfile, skillName, skillVersion, provider, skillHash y modelDigest. Campos nuevos nullable para datos legados, obligatorios para nuevos artefactos adaptativos. Preservar referencias de sesiones. Migración sobre copia.

NestJS POST /auth/register recibe ageYears; /auth/session y /auth/me devuelven perfil vigente; PATCH /auth/profile permite completar perfil null una sola vez, operación atómica. /documents/:id/artifacts/summary y /flashcards conservan contratos existentes y delegan a FastAPI. Validar propietario, estado, fuente y perfil antes y después de inferencia, validar salida Zod y persistir. Filtrar consulta de artefactos, sesiones e intentos por perfil y versión admitida. Traducir 401 interno a fallo de servicio (no logout del estudiante). Retirar Gemini de la integración funcional en Hito 5.

Angular conserva UI. login.component y AuthStore incorporan edad solo al registro/clasificación. AuthGuard espera /auth/me antes de mostrar rutas privadas. AuthStore notifica cada transición de sesión y StudyStore cancela solicitudes, polling y limpia datos, con revisiones por documento/artefacto para evitar respuestas obsoletas. Selección exacta documento/artefacto en práctica mediante query params y selectores explícitos. Metadatos y perfil enlazados a la respuesta real. No hay elección arbitraria de perfil. Las pruebas Karma DOM incluidas requieren navegador compatible.

## Riesgo restante

Equipo Windows desconocido; elegir modelo mediante benchmark, prueba real local y offline, y ejecutar criterios de calidad. La clasificación declarada no verifica edad real. No habilitar el producto para menores reales.
