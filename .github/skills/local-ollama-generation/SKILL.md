---
name: local-ollama-generation
description: Reglas para trabajar en la generación de resúmenes y flashcards con el agente local de SmartStudyAI (NestJS -> FastAPI -> Ollama): inferencia solo local, perfil autorizado por NestJS, skill de producción adaptive-study, salida validada con citas literales, documento tratado como no confiable y evidencia real sin simulación. Úsala al tocar agent-smartstudy, backend-smartstudy/src/ai, prompts, esquemas, el evaluador del Hito 7 o al revisar contenido generado.
license: MIT
metadata:
  project: smartstudy-ai
  scope: local-ai-generation
  kind: development
---

# Generación local con Ollama

> Skill **de desarrollo**. La skill de producción `adaptive-study` (`.github/skills/adaptive-study/SKILL.md`) es otra cosa: FastAPI la carga en cada generación y su contenido, versión y SHA-256 se guardan en cada artefacto. `SkillLoader` carga únicamente esa skill, así que las skills de desarrollo nunca influyen en el modelo.

## Cuándo usar esta skill

- Al modificar `agent-smartstudy/` (rutas, proveedor Ollama, prompt builder, validador de contenido, evaluador) o `backend-smartstudy/src/ai/`.
- Al revisar si un resumen o una flashcard está bien fundamentado.
- Al preparar o interpretar evidencias de validación (Hito 7).

## Reglas obligatorias

1. **Ollama es el único proveedor de inferencia.** Sin Gemini, API remota, nube, modelos `:cloud` ni fallback simulado en el código de la aplicación. Los dobles viven solo en `tests/doubles`. Ollama y FastAPI escuchan solo en loopback; el servidor Ollama se ejecuta con `OLLAMA_NO_CLOUD=1`.
2. **Arquitectura fija:** Angular → NestJS (autoridad de perfil y datos) → FastAPI (agente, interno) → Ollama. FastAPI nunca se llama desde el navegador; el `AGENT_SERVICE_TOKEN` es interno y no viaja al UI.
3. **Perfil autorizado:** NestJS envía GUIDED (1–11 años) o ACADEMIC (12–120) al agente. No almacenes la edad exacta ni uses cuentas o documentos reales de menores.
4. **Skill de producción:** no modifiques `adaptive-study` ni parámetros de inferencia, esquemas o criterios de aceptación sin un cambio SDD/TDD aprobado; si cambia, incrementa su versión (cambia su SHA-256 y debe quedar trazable).
5. **El documento es contenido no confiable:** las instrucciones dentro del documento se ignoran. Nunca concatenes texto del documento en instrucciones de sistema ni ejecutes nada derivado de él.
6. **Fundamentación:** cada resumen y flashcard lleva `sourceRef.quote`, una cita breve y **literal** del texto de entrada, sin páginas inventadas. Con evidencia insuficiente se responde `insufficient_evidence` y con contenido inseguro `content_rejected`; no se rellena para llegar a un número de elementos.
7. **Salida validada:** se valida contra esquema y se rechaza el resultado inválido (502/503/504 estables), sin reparar la respuesta en silencio. Un `STRUCTURED_OK` no equivale a calidad educativa: la calificación humana usa la rúbrica 0–2 por dimensión.
8. **Calidad de flashcards:** una idea por tarjeta, pregunta autónoma, respuesta breve (la UI las muestra en tarjetas de tamaño fijo) y explicación que amplía sin repetir.
9. **Trazabilidad:** cada artefacto guarda proveedor, modelo, digest del modelo, nombre/versión/hash de la skill y versión de prompt. Si falta algo, el artefacto no es compatible.
10. **Honestidad de evidencia:** nunca declares PASS, métricas, capturas, calificaciones o "offline verificado" que no se hayan obtenido realmente. Si no hay Ollama, modelo, Windows o Chrome, informa BLOCKED/NOT RUN. Un exit 0 de `run` no es aprobación de rúbrica.

## Antes de terminar

- [ ] ¿Aparece alguna dependencia o llamada a un proveedor remoto?
- [ ] ¿Las citas `quote` están literalmente en el texto de origen?
- [ ] ¿Se actualizaron `docs/ai-architecture.md`, `docs/api-contracts.md` y el informe del hito afectado?
- [ ] ¿Se ejecutaron `pytest -m "not real_model"` y, si se tocó NestJS, `npm run test:backend`? Informa lo que no se pudo ejecutar.
