# Test Plans — Initial

La matriz ejecutable se detallará por Step. El baseline mínimo del MVP es:

| Área | Casos obligatorios |
|---|---|
| Identity | registro válido, credenciales inválidas, sesión expirada, acceso no autenticado |
| Upload | extensión inválida, MIME falsificado, archivo vacío, exceso de tamaño, nombre malicioso |
| Isolation | listar, consultar, descargar y eliminar documento de otro usuario |
| Processing | éxito, fallo recuperable, fallo permanente, reintento e idempotencia |
| AI output | esquema inválido, ausencia de fuente, contenido no fundamentado, prompt injection en documento |
| Practice | respuesta correcta, incorrecta, repetida, sesión inexistente y persistencia |
| Accessibility | teclado, foco visible, contraste, nombre accesible y mensajes de error |

## Casos añadidos por la unificación (ADR-0003)

Adicionales a los 60 casos SDD/TDD; no sustituyen ni reclasifican ninguno. Estado: **NOT RUN** (sin ejecutar en el entorno de preparación).

| ID | Caso | Automatizada |
|---|---|---|
| CP-01 | 401 autenticado limpia la sesión y navega a `/login` | `api.interceptor.spec.ts`, `auth.store.spec.ts` |
| CP-02 | 401 en login/registro no redirige | `auth.store.spec.ts`, `api.interceptor.spec.ts` |
| CP-03 | JWT con `exp` vencido no entra a rutas protegidas | `auth.guard.spec.ts` |
| CP-04 | "Lo sé" repetido no supera el total; progreso ≤ 100 % | `study.store.spec.ts`, `flashcards.component.spec.ts` |
| CP-05 | "Repasar después" permite responder de nuevo y la tarjeta se cuenta una sola vez | `study.store.spec.ts`, `flashcards.component.spec.ts` |
| CP-06 | Índice fuera de la sesión se rechaza sin llamar a la API | `study.store.spec.ts` |
| CP-07 | Selección: no elige documento en silencio; modos solo con versión válida | `practice-selection.component.spec.ts` |
| CP-08 | Intensivo: una sola tarjeta girada; 10 s; clic la devuelve | `intensive-review.component.spec.ts` (+ manual) |
| CP-09 | Intensivo: progreso por tarjetas giradas, 100 % sin superarlo | `intensive-review.component.spec.ts` |
| CP-10 | Intensivo: tarjetas del mismo tamaño, sin scroll, respuesta sin negrita | Manual (navegador) |
| CP-11 | Intensivo: sin versión elegida redirige a la selección | `intensive-review.component.spec.ts` |
| CP-12 | Búsqueda por nombre sin distinguir mayúsculas ni acentos; "Sin resultados" | Manual (navegador) |
| CP-13 | Con 2 o más documentos/versiones solo se usan las tarjetas del material elegido (sin "El índice de flashcard no existe.") | `intensive-review.component.spec.ts`, specs de selección exacta de `flashcards.component.spec.ts` + manual |
| CP-14 | Verificador de evidencias nunca aprueba carpetas vacías, pendientes o con modelos mezclados | `tests/unit/test_hito7_evidence_checker.py` |
