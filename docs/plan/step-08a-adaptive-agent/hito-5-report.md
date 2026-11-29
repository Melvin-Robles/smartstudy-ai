# Hito 5 — Integración de NestJS, persistencia y compatibilidad

Fecha: 29/11/2026. Rama local `feature/adaptive-study-agent`; base Hito 4: `5fd6aff`. Estado IN_REVIEW; no se declara aceptación global ni se publicó el repositorio.

## Alcance implementado

- NestJS clasifica edad declarada estrictamente: GUIDED para 1–11 y ACADEMIC para 12–120. No almacena edad, ni confía en perfil del navegador. JWT conserva identidad; el perfil se consulta en SQLite.
- Usuarios antiguos conservan sus cuentas y documentos; PATCH /auth/profile completa perfil nulo una sola vez. Un update condicional protege solicitudes concurrentes.
- Prisma añade campos nullable y un índice. Se verificó db push sin aceptar pérdida de datos en SQLite temporal con esquema anterior, cinco entidades relacionadas y comprobación de integridad referencial.
- Cliente interno HTTP loopback, token de servicio, timeout y mapeo de errores estables. Sin SDK de Gemini, sin modelo simulado en runtime, sin fallback, sin redirecciones ni proxy.
- Se comprueba perfil, documento, tipo, formato, límites educativos, citas literales y trazabilidad antes de almacenar. La inferencia se ejecuta fuera de la transacción; el documento se revalida antes de persistir. Listado y sesiones ignoran artefactos incompatibles; su historial queda intacto. artifactId opcional evita seleccionar tarjetas equivocadas en práctica.
- Angular, sus componentes y estilos no se modificaron. El registro visual requiere adaptación porque la edad ahora es obligatoria. Usar API para probar este incremento, no presentar el MVP completo como terminado.

## TDD real

| Incremento | RED observado | GREEN observado |
|---|---|---|
| Perfil/edad y migración | 7 pruebas de edades válidas fallaron por DTO inicial; una prueba de migración inicialmente bloqueada por el motor Prisma, luego corregida la ejecución | 16 pruebas contrato + 1 migración PASS |
| Cliente HTTP y política de artefactos | Dos suites no pudieron cargar los módulos aún no creados | 24 pruebas PASS |
| Integración real NestJS + SQLite + doble loopback controlado | Prueba de delegación y persistencia devolvía 503 con integración anterior en vez de 201 | 17 pruebas HTTP PASS |
| REFACTOR | No aplica | Nombres, separación de política, consultas dentro de transacción, formato y regresión |

Los RED de módulos ausentes son evidencia de orden de implementación, no demostración de fallo de una regla ya existente. La prueba de migración inicialmente bloqueada por entorno no se interpreta como comportamiento RED.

Desde el backend: `npm test` = 61 PASS en 7 suites (58 nuevas + 3 previas). `npm run lint`, `npm run build`, `npm run prisma:generate`: PASS.

Desde agent-smartstudy: `python -m pytest -q` = 70 PASS, 3 SKIPPED opt-in de modelo real y dos avisos de deprecación de dependencias ya observados. Las pruebas deterministas no son inferencia real.

Desde raíz: `python scripts/smoke-local-unavailable.py`. Ejecuta NestJS y Uvicorn reales en puertos temporales, DB y documentos ficticios temporales, comprueba registro y extracción de TXT, 503 cuando Ollama no escucha, 503 al apagar FastAPI, ningún artefacto persistido, JWT válido; verifica que los logs de ambos procesos no contengan token, JWT, contraseña, correo ni marcador de fuente. PASS. No se infirió contenido. Requiere backend compilado y dependencias Python. No utiliza la base del usuario.

## Uso consciente de IA

El estudiante aprobó requisitos, diseño y plan TDD antes de autorizar implementación. Al continuar Hito 5 se conservó su UI y se sustituyó la integración anterior en vez de añadir otro proveedor. Se rechazó guardar la edad, aceptar perfiles arbitrarios o realizar una migración destructiva; se comprobó una copia aislada y se separó el doble HTTP de las aplicaciones reales. Se ajustó la implementación con los fallos RED y se verificó por ejecución, no por afirmaciones del asistente. Los parches y cambios quedan disponibles para revisión del estudiante.

## Límites y siguientes pasos

- Hito 6: Angular debe enviar edad solo en registro/alta de perfil, mostrar perfil/metadatos, seleccionar artifactId exacto, invalidar respuestas tardías al logout y probar regresión en navegador. Karma estaba bloqueado por falta de Chromium funcional en Hito 4.
- Hito 7: benchmark, 16 generaciones reales, rúbrica, contenido adversarial, Windows y ejecución offline con Ollama. No se dispone del modelo en este entorno; seguridad semántica no demostrada. Edad declarada no equivale a verificación de edad real; solo usuarios ficticios para el bootcamp.
- Hito 8: revisión final y evidencias. No push remoto ni migración sobre DB del usuario.
- Ver matriz de 60 IDs: PASS significa caso de componente comprobado, no aceptación integral. Los conteos Jest/pytest no son el conteo de la matriz.
