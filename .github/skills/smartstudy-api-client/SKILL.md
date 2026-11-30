---
name: smartstudy-api-client
description: Reglas para que el agente de desarrollo consuma la API de SmartStudyAI (NestJS, http://localhost:3000/api/v1) con autenticación Bearer, perfil educativo, manejo de 401 con redirección a /login, sondeo de estados de documento y mapeo de errores 4xx/5xx (409 de perfil o compatibilidad, 503 del agente local). Úsala al escribir o revisar stores, servicios, scripts o pruebas que llamen a la API, o al diagnosticar "Se requiere un token Bearer".
license: MIT
metadata:
  project: smartstudy-ai
  scope: api-client
  kind: development
---

# Cliente de la API de SmartStudyAI

> Skill **de desarrollo** para el agente que programa en este repositorio. No es la skill de producción `adaptive-study` (esa la carga FastAPI al generar contenido).

## Cuándo usar esta skill

- Al crear o modificar `core/*.store.ts`, `core/api.interceptor.ts`, `core/auth.guard.ts` o scripts que llamen a la API.
- Al depurar respuestas `401`, `409`, `413`, `502`, `503` o `504`.
- Al escribir pruebas de integración o ejemplos `curl`/PowerShell.

## Reglas obligatorias

1. **URL base única:** usa `API_BASE_URL` (`core/api.config.ts`). No repitas URLs literales en componentes.
2. **Autenticación:** todo endpoint excepto `POST /auth/register` y `POST /auth/session` exige `Authorization: Bearer <accessToken>`. El token vive solo en `AuthStore`; nunca lo inventes, lo imprimas, lo registres ni lo pases a FastAPI desde el navegador.
3. **Sesión expirada = 401:** ante un `401` de una solicitud autenticada, `apiInterceptor` limpia la sesión (`clearSessionIfCurrent`) y navega a `/login` con `replaceUrl`. Un `401` en `/auth/session` es "credenciales inválidas" y no redirige. No dupliques esta lógica en componentes y respeta la versión de sesión para que una respuesta tardía no cierre una sesión nueva.
4. **Guard de rutas:** valida con `AuthStore.hasValidToken()` (revisa el claim `exp` del JWT) y, si hay token pero no usuario, espera `/auth/me` antes de mostrar datos privados.
5. **Perfil educativo:** el registro envía `ageYears` (entero 1–120); solo NestJS clasifica (GUIDED 1–11, ACADEMIC 12–120) y no conserva la edad. Una cuenta sin perfil recibe `409 PROFILE_REQUIRED` al generar o practicar: completa el perfil con `PATCH /auth/profile`, una sola vez (`409 PROFILE_ALREADY_SET` después). El cliente nunca fija el perfil por su cuenta.
6. **Documentos asíncronos:** tras `POST /documents` (multipart, campo `file`; PDF, DOCX o TXT; máx. 10 MB) el estado es `UPLOADED`/`PROCESSING`. Sondea hasta `READY` o `FAILED`; no generes material hasta `READY`. `FAILED` ofrece `POST /documents/:id/retry`.
7. **Material con IA:** `POST /documents/:id/artifacts/summary|flashcards` pasa por NestJS → FastAPI → Ollama y puede tardar (timeout hasta 210 s). No lances generaciones duplicadas ni reintentes en bucle; deshabilita el botón mientras corre.
8. **Compatibilidad:** solo se muestran y practican artefactos compatibles con el perfil actual (`provider = ollama`, skill `adaptive-study`, metadatos completos). Un `409 ARTIFACT_INCOMPATIBLE` pide generar material nuevo; nunca sustituyas una versión por otra en silencio.
9. **Aislamiento:** un `404` puede significar "no existe" o "no es tuyo"; no intentes distinguirlos. Al cambiar de usuario o cerrar sesión se cancelan las solicitudes pendientes y se limpia la caché de estudio.

## Mapeo de errores

| Código | Qué hacer |
|---:|---|
| 400 | Mostrar `error.message` (validación, archivo inválido, "El índice de flashcard no existe."). No reintentar sin corregir. |
| 401 | Regla 3. |
| 404 | "No encontrado"; no reintentar. |
| 409 | `PROFILE_REQUIRED`, `PROFILE_ALREADY_SET`, `ARTIFACT_INCOMPATIBLE`, `DOCUMENT_CHANGED` o correo ya registrado: mostrar el mensaje y guiar a la acción indicada. |
| 413 | Archivo mayor a 10 MB. |
| 422 / 502 / 503 / 504 | Evidencia insuficiente o contenido rechazado (422), agente local o modelo no disponible (503), respuesta inválida (502) o tiempo agotado (504): informar sin perder la sesión ni crear artefactos inválidos; permitir reintento manual. No cambiar a un proveedor remoto. |

Muestra `error.error.message` si es texto; si no, un mensaje genérico en español (`uiError`).

## Antes de terminar

- [ ] ¿Algún componente arma cabeceras `Authorization` a mano? Debe hacerlo el interceptor.
- [ ] ¿El `401` se maneja en un solo lugar y hay prueba?
- [ ] ¿Se actualizó `docs/api-contracts.md` si cambió un contrato?
