# Registro de cambios — Unificación con modos de práctica y correcciones

**Fecha:** 29/11/2026 · **Decisión:** [ADR-0003](adrs/ADR-0003-unified-practice-modes.md) · **Alcance:** frontend Angular, skills y documentación (backend y agente sin cambios).

| # | Tipo | Cambio |
|---|---|---|
| 1 | Funcionalidad | Vista de selección de práctica `/flashcards` (documento, versión de flashcards y modo) |
| 2 | Funcionalidad | "Repaso intensivo" `/flashcards/intensive` |
| 3 | Refactor | "Repasa lo importante" pasa a `/flashcards/important` |
| 4 | Corrección | Token expirado: redirección automática a `/login` |
| 5 | Corrección | Progreso de "Repasa lo importante" acotado a 100 % y a las tarjetas conocidas únicas |
| 6 | Corrección | Búsqueda por nombre en `/documents` (sin distinguir mayúsculas ni acentos) |
| 7 | Skills | Tres skills de desarrollo, `AGENTS.md` y `copilot-instructions.md` |
| 8 | Seguridad | `.env` con clave retirada del paquete; `.gitignore` reforzado |

## Práctica

- Los puntos de entrada (dashboard "Continuar práctica", detalle de documento "Practicar flashcards" y menú lateral) abren `/flashcards`. Los dos primeros ya llevan `documentId` y `artifactId`; desde el menú no se preselecciona nada.
- **Repaso intensivo:** una sola tarjeta girada a la vez; respuesta 10 s con barra de cuenta regresiva; un clic en la tarjeta girada la devuelve; tarjetas de 300 px de alto con tamaño de letra según longitud (sin scroll), respuestas sin negrita; progreso = tarjetas giradas / total (100 % al girarlas todas), local y reiniciable.
- **Repasa lo importante:** `StudyStore.knownCards` (último intento correcto por tarjeta) alimenta `completedCards` y el progreso; "Lo sé" repetido sobre una tarjeta conocida se rechaza; la siguiente tarjeta es la próxima no conocida; al llegar a N/N se muestra el cierre con "Reiniciar sesión".
- El bug "El índice de flashcard no existe" con 2 o más documentos no se reproduce en esta línea porque la sesión y las tarjetas se derivan siempre del artefacto elegido (`cardsFor(documentId, artifactId)`); se añadió una prueba de regresión.

## Sesión expirada

`apiInterceptor` (`clearSessionIfCurrent` + `navigateByUrl('/login', { replaceUrl: true })`) y `authGuard` con `AuthStore.hasValidToken()`. Pruebas: `api.interceptor.spec.ts`, `auth.store.spec.ts`, `auth.guard.spec.ts`.

## Archivos

Nuevos: `practice-selection.component.ts`, `intensive-review.component.ts`, `shared/artifact-version.ts`, `api.interceptor.spec.ts`, specs de ambos componentes, `scripts/check-hito7-evidence.py` y su prueba, skills y documentos de esta unificación.
Modificados: `app.routes.ts`, `flashcards.component.ts` (+ spec), `documents.component.ts`, `study.store.ts` (+ spec), `auth.store.ts`, `auth.guard.ts` (+ spec), `api.interceptor.ts`, `styles.scss`, `test-core.mjs`, `AGENTS.md`, `README.md`, `.gitignore`.

## Verificación

No ejecutada: sin dependencias instaladas ni red. Solo se comprobó la sintaxis TypeScript de los archivos modificados y se ejecutó la prueba del verificador de evidencias con un corredor mínimo. Pendiente: `npm run build:frontend`, `npm run test:frontend:core`, `npm run test:frontend` y las pruebas manuales CP-08 a CP-14.
