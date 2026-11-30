---
name: study-practice-modes
description: Reglas de negocio de la práctica de flashcards en SmartStudyAI: selección explícita de documento y versión, vista de modos, "Repasa lo importante" (progreso por tarjetas conocidas, tope 100 %) y "Repaso intensivo" (cuadrícula, una sola tarjeta girada, 10 segundos, tamaño fijo). Úsala al modificar /flashcards, StudyStore, sesiones, intentos o el progreso de práctica.
license: MIT
metadata:
  project: smartstudy-ai
  scope: practice
  kind: development
---

# Modos de práctica de flashcards

## Cuándo usar esta skill

- Al editar `features/flashcards/*`, `core/study.store.ts`, `study.service.ts` o `study.controller.ts`.
- Al añadir un modo de práctica o cambiar el cálculo del progreso.

## Reglas comunes

1. **Selección exacta:** la práctica es de un documento **y** una versión (artefacto) de flashcards: `?documentId=<id>&artifactId=<id>`. Nunca se escoge un documento o versión "por defecto" en silencio ni se cae a la más reciente si la elegida ya no existe o no es compatible; se muestra el error y se pide elegir otra.
2. **Puntos de entrada:** "Continuar práctica" (dashboard), "Practicar flashcards" (detalle de documento) y el menú lateral abren `/flashcards`, la vista de selección con los dos modos. Los modos son `/flashcards/important` e `/flashcards/intensive`; sin documento y versión redirigen a `/flashcards`.
3. **Tarjetas del material elegido:** usa `StudyStore.cardsFor(documentId, artifactId)` o `sessionCards()`; el índice de cada tarjeta es relativo a ese artefacto. El backend responde `400` ("El índice de flashcard no existe.") si se excede.
4. **El progreso nunca supera el 100 %** ni el total de tarjetas: cuenta elementos únicos y limita con `Math.min(100, …)`.
5. **Perfil y sesión:** al cambiar el perfil o cerrar sesión se cancela lo pendiente y se limpia el estado de práctica; solo se practica material compatible con el perfil actual.

## Modo "Repasa lo importante"

- Una tarjeta a la vez; clic para ver la respuesta (con explicación y fuente); botones "Lo sé" y "Repasar después" (ambos registran un intento).
- Progreso = tarjetas **conocidas únicas** / total (`StudyStore.knownCards`: el último intento de cada tarjeta es correcto). "Lo sé" sobre una tarjeta ya conocida se rechaza y no suma.
- La siguiente tarjeta es la próxima **no conocida**, de forma circular. Al llegar a N/N se muestra "¡Completaste todas las flashcards!", se bloquean más intentos y se ofrece reiniciar (sesión nueva) o elegir otro modo.
- Evita doble envío mientras se guarda un intento.

## Modo "Repaso intensivo"

- Cuadrícula con todas las tarjetas del material elegido, de **tamaño fijo**; el tamaño de letra se adapta a la longitud (`sizeClass`) para no requerir scroll. Las respuestas no van en negrita.
- **Solo una tarjeta girada a la vez:** girar otra devuelve la anterior a la pregunta. La respuesta se ve **10 s** (`INTENSIVE_FLIP_SECONDS`) con barra de cuenta regresiva y luego vuelve; un clic en la tarjeta girada la devuelve de inmediato y cancela el temporizador.
- Progreso = tarjetas **giradas al menos una vez** / total; 100 % al girarlas todas. Es estado local: no crea sesión ni registra intentos.
- Limpia el temporizador al destruir el componente y al cambiar de selección; respeta `prefers-reduced-motion`.

## Antes de terminar

- [ ] ¿Se puede superar el 100 % o el total de conocidas pulsando repetidamente?
- [ ] ¿Funciona con 2 o más documentos y varias versiones sin el error de índice?
- [ ] ¿Se actualizaron `docs/user-stories.md`, `docs/test-plans.md` y el registro de cambios?
