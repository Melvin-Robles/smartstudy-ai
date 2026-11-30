# ADR-0003 — Unificación con modos de práctica, correcciones de sesión y skills de desarrollo

- Estado: Accepted (29/11/2026), a petición explícita del equipo. Complementa ADR-0002 (agente adaptativo con Ollama).
- Alcance: frontend Angular y organización del repositorio. **Sin cambios** en backend NestJS, agente FastAPI, skill `adaptive-study`, esquema Prisma, contratos HTTP, parámetros de inferencia ni criterios de aceptación.

## Contexto

Existían dos líneas del proyecto: la versión con agente local Ollama (ADR-0002, Hitos 4–7) y otra que añadía modos de práctica, búsqueda por nombre, redirección por sesión expirada y skills de desarrollo, pero que usaba Gemini. Se pidió unirlas con **prevalencia absoluta del modelo local**.

## Decisión

1. **Base:** la línea Ollama. Gemini no existe en el código ni en la configuración; el único proveedor de inferencia es Ollama a través de FastAPI.
2. **Práctica:** `/flashcards` pasa a ser una vista de selección (documento + versión de flashcards + modo). Se conserva la regla de la línea Ollama de no escoger material en silencio. "Repasa lo importante" se mueve a `/flashcards/important` y "Repaso intensivo" nace en `/flashcards/intensive`.
3. **Progreso de "Repasa lo importante":** se mide por tarjetas **conocidas únicas** (último intento correcto) y se acota a 100 %. "Repasar después" permite volver a responder la tarjeta; "Lo sé" sobre una ya conocida se rechaza. Esto sustituye la regla anterior "una tarjeta solo se responde una vez" del `StudyStore` y se refleja en las pruebas.
4. **Repaso intensivo:** cuadrícula de tarjetas de tamaño fijo, una sola girada a la vez, respuesta visible 10 s, progreso local por tarjetas giradas (sin sesión ni intentos en backend). Muestra los metadatos de skill y modelo del artefacto.
5. **Sesión expirada:** el interceptor redirige a `/login` ante un 401 autenticado (conservando la protección por versión de sesión) y el guard valida el claim `exp` del JWT. Un 401 en login/registro no redirige.
6. **Búsqueda** por nombre en `/documents` sin distinguir mayúsculas ni acentos.
7. **Skills:** se conserva `adaptive-study` (producción, cargada por FastAPI) y se añaden tres skills **de desarrollo** (`smartstudy-api-client`, `local-ollama-generation`, `study-practice-modes`) más `AGENTS.md` y `.github/copilot-instructions.md`. `SkillLoader` solo carga `adaptive-study`, por lo que las nuevas no afectan al modelo ni al hash de la skill de producción.
8. **Higiene de secretos:** se elimina `backend-smartstudy/.env` del paquete (contenía una clave de Gemini) y `.gitignore` ignora `.env`, `evaluation-results/` y entornos locales. Las credenciales expuestas deben rotarse.

## Consecuencias

- Se mantienen las 30 decisiones y los 60 casos SDD/TDD; los casos nuevos (CP-01 a CP-14) son adicionales y están en `test-plans.md`.
- Cambios de UI fuera del alcance original de Hito 6 quedan documentados aquí en lugar de reescribir su informe aprobado.
- Las pruebas nuevas no se han ejecutado todavía (ver informe del Hito 8); los resultados históricos 85/61/38 no se reclasifican.
