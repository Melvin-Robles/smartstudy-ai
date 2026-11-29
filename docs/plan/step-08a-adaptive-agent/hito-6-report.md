# Informe de validación — Hito 6 (Angular)

**Fecha:** 29/11/2026. Base: `fd84209`. Rama local `feature/adaptive-study-agent`. Hito 5 aprobado explícitamente por el estudiante: «Perfecto, hito 5 aprobado. Continuemos con Hito 6». Hito 6 IN_REVIEW; sin push.

## SDD preservado

- D01–D10, DT01–DT12 y TP01–TP08 siguen aprobados. Se conserva la API y skill de Hitos 4–5, NestJS y Prisma; no se modifican backend funcional ni imágenes originales. No se realiza migración sobre datos del usuario.
- I01/I02: edad solo al registrar/completar perfil nulo; control entero y límites; el login no envía edad; no se persiste en frontend ni backend. Perfil confirmado por la API, no calculado en Angular.
- I03/I04: badge de perfil, panel de metadatos del artefacto y citas literales. Se usan textos educativos GUIDED/ACADEMIC del agente, no generaciones falsas.
- I05: caché por documento y selección exacta doc + artifactId para práctica. Si falta la versión o no coincide la sesión, aviso sin fallback. Una respuesta por tarjeta por sesión; progreso por intentos y aciertos separados.
- I06: guard espera identidad; transición de JWT cancela observables del usuario anterior y polling; limpia documentos, artefactos y sesión. Revisiones invalidan listas o generaciones tardías y evitan mostrar caché de documentos borrados/no compatibles. Un 401 de una solicitud anterior no invalida una cuenta nueva; 503 conserva sesión.
- I07: pruebas deterministas y compilación verificadas; DOM pendiente de navegador real.

## Correcciones de alcance mínimo

Se identificó que el frontend anterior tenía una colección global de artefactos y práctica con el primer documento listo, causando riesgo de mezcla. Se refactorizó el almacén y selección; los paneles, marca, imágenes, navegación y colores se conservan. Se reemplazó el indicador semanal estático 68% por conteo de documentos listos (no inventar progreso). Se retiró el import de Google Fonts para evitar una petición externa; las tipografías se usan si están instaladas localmente y, si no, se aplica fallback del sistema. Los archivos de estilos agregan solo controles indispensables. Estas decisiones no modifican las reglas de negocio; revisar aspecto real en Windows.

## Evidencia RED–GREEN–REFACTOR ejecutada

| Ciclo | RED observado | GREEN observado |
|---|---|---|
| AuthStore + StudyStore | 14 fallos, 3 PASS del conjunto 17 | 17 PASS |
| Selección exacta en FlashcardsComponent | 5 fallos | 5 PASS |
| Login/perfil | Compilador no pudo resolver CompleteProfileComponent aún no creado | 4 PASS |
| Detalle de documento | 3 fallos | 3 PASS |
| Casos límite identidad/caché | 3 fallos, 18 PASS | PASS después de corrección |
| Guard, restauración tardía y eliminación durante generación; REFACTOR | Ampliación de regresión | 38 PASS en conjunto final |

El RED de un módulo ausente es evidencia del orden de desarrollo, no prueba de una regla previa. Las pruebas HttpTestingController usan respuestas ficticias solo durante test, sin modelo simulado en producción.

### Verificación real

Entorno Linux, Node 24.22.3, Python 3.12.14.
- Angular `npm run test:core` (desde frontend): **38 PASS, 0 FAIL** (Jasmine/TestBed con HttpTestingController y clases, sin renderer). No se agregó una dependencia; se utiliza el esbuild transitivo existente del lock.
- `npx ngc -p tsconfig.spec.json --noEmit`: PASS.
- `npm run build`: PASS (compila templates y bundle de producción).
- Karma `CHROME_BIN=/usr/bin/chromium npm test -- --browsers=ChromeHeadless`: webpack compiló el conjunto, launcher no pudo iniciar Chrome por falta de /usr/lib/chromium/chromium. **BLOCKED**, 0 pruebas DOM verificadas. Se incluyeron 3 pruebas DOM adicionales en `education-ui.browser.spec.ts`: visibilidad de edad, perfil legado y metadatos. El runner Node **no sustituye** la regresión en navegador.
- El frontend no requiere fuente web externa; los estilos originales se utilizan localmente con fallback. La apariencia no se verificó visualmente.
- NestJS `npm run lint:backend`, `npm run build:backend`: PASS. `npm run test:backend`: 61 PASS, 7 suites.
- Python `python -m pytest -q`: 70 PASS, 3 SKIPPED (modelo real opt-in), 2 avisos de deprecación de dependencias.
- `python scripts/smoke-local-unavailable.py`: PASS: registro, carga TXT, extracción, conexión real NestJS→FastAPI→modelo no disponible; FastAPI apagado produce 503, ningún artefacto, JWT vigente; logs sin marcadores privados del ensayo. No es inferencia real.

### Trazabilidad

51 PASS de componente, 3 NOT RUN, 6 BLOCKED en los 60 IDs. T54 verifica la lógica de registro (render DOM pendiente). T55 conserva bloqueo para verificación de render. T60 bloqueado por navegador. No se modifica la cantidad de criterios del plan.

## Reproducir en Windows — ensayo funcional manual

1. Seguir READMEs raíz, backend y agente: Node/Python compatibles, Ollama, modelo local descargado, token interno, DB respaldada si existe, NestJS, FastAPI y Angular. No hace falta Ollama para ejecutar `test:core` o Karma con dobles de HTTP.
2. Ejecutar `npm run test:core`, `npm run build`, `npm test -- --browsers=ChromeHeadless` dentro de frontend con Chrome instalado. Si hace falta, establecer CHROME_BIN a la ruta real de Chrome. Registrar salida, capturas y entorno, sin secretos.
3. Abrir frontend en Chrome. Confirmar que login no muestra edad, registro sí; probar inválidos 0, 121, 11.5; registrar dos cuentas ficticias con 11 y 12, comprobar badges GUIDED/ACADEMIC y que no se puede cambiar el perfil. Cuenta antigua (fixture de migración sin perfil): banner para completar una vez y documentos conservados.
4. Cargar TXT breve ficticio en cada cuenta; revisar UPLOADED/PROCESSING/READY, error de archivo, retry y delete. Generar resumen/flashcards con modelo real cuando Hito 7 seleccione candidato. Ver metadatos y referencias literales.
5. En una cuenta con dos documentos, seleccionar práctica de cada uno desde detalle y desde el menú; comprobar doc y versión, pregunta, respuesta, explicación, cita, intento, finalización. Cambiar de versión mientras hay solicitud pendiente.
6. Generar o cargar mientras se cierra sesión y se cambia de cuenta. No debe aparecer material del usuario anterior. Detener Ollama: 503, ninguna nueva generación guardada, el usuario permanece autenticado. Detener FastAPI: repetir.
7. Desconectar red externa después de instalar dependencias/modelo; mantener loopback, repetir flujo real según Hito 7 y registrar evidencia. Reactivar red al finalizar.
8. Comparar layout respecto de SmartStudy Focus en viewport escritorio, móvil y tipografías fallback. Documentar fallos y corregir antes de declarar T55/T60 PASS bajo TDD.

## Uso consciente de IA

Se respetó el alcance aprobado, se revisaron las implementaciones problemáticas en lugar de rediseñar, se escribieron pruebas antes de cambiar comportamiento y se verificaron con comandos reales. Se identificó y documentó el bloqueo del navegador; no se inventó una captura ni evidencia de render. El estudiante debe probar y evaluar su resultado real en Windows, explicar las decisiones y revisar el diff. La simulación se limita a fixtures de pruebas, no se entregó una aplicación con fallback ni se afirmó seguridad semántica de modelos. No usar cuentas de menores reales.

Siguiente Hito 7: elegir modelo mediante benchmark, ejecutar 16 generaciones reales con rúbrica, seguridad adversarial, pruebas Windows/offline y regresión navegador restante. Hito 8: aceptación, documentación y entrega institucional.
