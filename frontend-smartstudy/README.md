# SmartStudyAI — Angular

MVP frontend Angular 22, standalone components, Router, Signals, Reactive Forms y SCSS. SmartStudy Focus se conserva (mismas imágenes, navegación, páginas, paleta y estructura de paneles).

## Hito 6

- Registro real con edad entera (1–120) únicamente al crear cuenta. Solo se persiste el JWT como antes; no se guarda la edad exacta ni se permite seleccionar perfil.
- El perfil GUIDED/ACADEMIC viene de NestJS. Las cuentas históricas pueden completarlo una vez sin perder documentos; generación/práctica se habilitan al completarlo.
- El guard verifica la identidad con /auth/me antes de mostrar datos privados al restaurar un JWT. Logout limpia documentos, artefactos y sesión activa y cancela las solicitudes y el polling. No invalida JWT por 503 del agente.
- Resúmenes y tarjetas compatibles por documento; metadatos reales (perfil, proveedor, modelo, skill, versión, hash) y citas. Práctica con documento y artifactId específicos; sin fallback automático.
- Dashboard conserva distribución visual y sustituye el porcentaje semanal fijo de la versión anterior por conteo real de documentos listos; sesiones e intentos siguen persistidos en backend.
- Sin import de fuentes web: las fuentes originales se usan si están instaladas localmente, con fallback a la tipografía del sistema. No se añadieron imágenes ni dependencias.

## Ejecución

Desde este directorio, con Node compatible con el lock de Angular 22:

```powershell
npm ci
npm start
```

Abre http://localhost:4200/login. Requiere backend NestJS disponible en http://localhost:3000/api/v1. Sigue el README raíz y de FastAPI para modelo y token interno. Usa cuentas ficticias, no datos reales de menores. No se inicia ni configura Ollama desde el navegador.

## Verificaciones

```powershell
npm run test:core
npm run build
npx ngc -p tsconfig.spec.json --noEmit
# Con Chrome instalado en Windows:
npm test -- --browsers=ChromeHeadless
```

Si Karma no detecta Chrome en Windows, indicar la ruta existente de chrome.exe mediante `$env:CHROME_BIN` y repetir. No ejecutar con la ruta de ejemplo si no existe.

El runner `test:core` ejecuta los mismos specs Jasmine de servicios y clases mediante Angular TestBed/HttpTestingController, Zone.js y esbuild ya incluidos en el lock de Angular. No instala dependencias nuevas, no usa un navegador ni prueba el render; excluye los tres tests `education-ui.browser.spec.ts`. Karma sigue siendo el runner de navegador. No sustituir ni contar sus pruebas como aprobadas sin ejecución real.

Ver [informe Hito 6](../docs/plan/step-08a-adaptive-agent/hito-6-report.md) para evidencias y guía manual Windows.

## Práctica de flashcards

`/flashcards` es la vista de selección (documento, versión de flashcards y modo). "Repasa lo importante" vive en `/flashcards/important` y "Repaso intensivo" en `/flashcards/intensive` (una tarjeta girada a la vez, 10 s, progreso por tarjetas giradas). La biblioteca filtra por nombre sin distinguir mayúsculas ni acentos y una sesión vencida (401) devuelve a `/login`. Detalle en `../docs/change-log-practice-modes.md`; pruebas de lógica con `npm run test:core`.

