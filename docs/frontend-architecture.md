# Frontend Architecture

## Estado

Primer incremento del MVP. La implementación es una demo ejecutable con adaptadores locales; el backend real aún no está aprobado.

## Estructura

```text
src/app/
├── core/       modelos, stores y guard de autenticación
├── features/   auth, dashboard, documents y flashcards
└── layout/     shell y navegación principal
```

La aplicación usa componentes standalone, rutas lazy-loaded y Angular Signals para el estado de presentación. Las features dependen de contratos del núcleo (`StudyDocument`, `Flashcard`) y del `StudyStore`, que será reemplazado por un puerto de aplicación cuando exista el backend.

## Límites

- El dominio no conoce HTTP, bases de datos ni proveedores de IA.
- `StudyStore` es un adaptador temporal en memoria para demostrar el ciclo vertical.
- La carga simula el procesamiento asíncrono y sus estados; no representa todavía un job real.
- No se implementan RAG, OCR avanzado, cuestionarios avanzados ni analítica fuera del MVP.

## Accesibilidad y UX

Se usan labels persistentes, focus visible, mensajes de error con `role="alert"`, navegación por teclado, contraste semántico y layout responsive con breakpoint móvil debajo de 768px.

## Práctica de flashcards (ADR-0003)

| Ruta | Componente | Descripción |
|---|---|---|
| `/flashcards` | `PracticeSelectionComponent` | Selección de documento y versión (query `documentId`, `artifactId`) y de modo; no escoge material en silencio. |
| `/flashcards/important` | `FlashcardsComponent` | "Repasa lo importante": sesión real por artefacto, "Lo sé"/"Repasar después". |
| `/flashcards/intensive` | `IntensiveReviewComponent` | "Repaso intensivo": cuadrícula, una tarjeta girada, 10 s, progreso local. |

- **Progreso:** `StudyStore.knownCards` (último intento correcto por tarjeta, índices < `totalCards`) → `completedCards`; la UI acota a 100 %. La siguiente tarjeta es la próxima no conocida y al llegar a N/N la sesión se cierra con opción de reiniciar.
- **Intensivo:** estado local (`flippedIndex`, `seen`); un único temporizador de `INTENSIVE_FLIP_SECONDS` (10 s) cancelado al volver a hacer clic, al girar otra tarjeta, al cambiar de selección o al destruir el componente. Tarjetas de 300 px; tamaño de letra por longitud (`sizeClass`); respuestas sin negrita; `prefers-reduced-motion` desactiva la transición.
- **Sesión expirada:** `apiInterceptor` navega a `/login` tras limpiar la sesión ante un 401 autenticado; `authGuard` usa `AuthStore.hasValidToken()`.
- **Biblioteca:** `DocumentsComponent.filteredDocuments` filtra por nombre normalizado (sin mayúsculas ni acentos).
