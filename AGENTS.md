# SmartStudyAI — Instrucciones para agentes de desarrollo

Este archivo aplica al monorepo completo. Permite que cualquier integrante continúe el trabajo desde una conversación nueva en Codex, sin depender del historial de otro integrante. Responder en español, con instrucciones y evidencia reproducibles.

## Fuentes de verdad y alcance

- [README.md](README.md): estado vigente y guía integral de ejecución y validación en Windows (PowerShell).
- [Especificación SDD](docs/plan/step-08a-adaptive-agent/specification.md), [diseño técnico](docs/plan/step-08a-adaptive-agent/technical-design.md), [plan TDD](docs/plan/step-08a-adaptive-agent/test-plan.md) y [matriz de 60 casos](docs/plan/step-08a-adaptive-agent/traceability-matrix.md): decisiones aprobadas, alcance y criterios de aceptación.
- [Informe Hito 7](docs/plan/step-08a-adaptive-agent/hito-7-report.md) y [runbook del evaluador](agent-smartstudy/evaluation/README.md): procedimiento, corpus, rúbrica y evidencias.
- [.github/skills/adaptive-study/SKILL.md](.github/skills/adaptive-study/SKILL.md): skill educativa **de la aplicación**, cargada realmente por FastAPI; este AGENTS.md es guía de desarrollo para Codex y no la reemplaza.

Hitos 1–6 aprobados. Instrumentación técnica del Hito 7 aprobada; benchmark, inferencia real, calidad educativa, efecto de la skill, Windows y validación offline pendientes. El equipo decidió realizar las validaciones reales directamente en Windows; no se exige benchmark previo en Mac. No hay modelo final validado. Hito 8 pendiente de aceptación del Hito 7. Mantener las 30 decisiones y los 60 casos SDD/TDD.

## Continuidad: petición «Dame la validación pendiente del Hito 7»

Cuando alguien pida «Dame la validación pendiente del hito 7», «Continuemos con la validación del Hito 7» o una petición equivalente:

1. Leer primero README.md, el informe Hito 7, el runbook del evaluador y la matriz SDD/TDD. Revisar el estado real de Git y si hay evidencias previas válidas en `evaluation-results/`; no asumir que existen ni que todas se aprobaron.
2. Explicar brevemente el estado, las pruebas pendientes y el resultado esperado. Verificar sistema operativo, arquitectura, CPU, RAM, GPU, espacio disponible y versiones de Python 3.12, Node compatible, npm, Ollama y Chrome. No asumir hardware o acceso al equipo Windows. Si la sesión se ejecuta en Linux/cloud, orientar al operador de Windows para obtener evidencias allí.
3. Guiar por los nueve pasos del README en el orden indicado: preparación, dependencias/build, Ollama local, regresión, benchmark, evaluación offline, smoke real, prueba de navegador y devolución de evidencias. Proporcionar comandos PowerShell ajustados a la carpeta raíz; identificar variables, rutas y requisitos; solicitar el resultado de cada bloque antes de avanzar si hay un fallo o se requiere acción manual. Si el usuario autoriza la ejecución y el entorno lo permite, ejecutar los comandos correspondientes localmente y verificar sus salidas. No volver a descargar ni instalar lo ya verificado.
4. Confirmar Ollama sin nube y acceso loopback. Probar los candidatos acordados (Qwen2.5 1.5B y 3B, sujeto a comprobar licencia de 3B; 7B alternativo si procede) en la misma máquina y configuración. Verificar carga fría, evitar concurrencia, registrar resultados de al menos dos candidatos y usar la comparación del evaluador. No elegir modelo por anticipado.
5. Tras recomendación por benchmark, ejecutar las 16 generaciones nominales, 12 adversariales y 4 del experimento A/B/B/A; verificar sus criterios y solicitar calificación humana conforme a la rúbrica. Ejecutar smoke de servicios, regresión y navegador en Windows offline tras instalar los requisitos. La confirmación de desconexión es del operador; no afirmar que se verificó offline sin evidencia real.
6. Mantener archivos JSON, CSV y resultados de pruebas en un directorio nuevo por sesión dentro de `evaluation-results/` (ignorado por Git). Si hay FAIL, NOT RUN, BLOCKED o PENDING, identificar casos afectados y causa, conservar evidencia parcial y proponer siguiente paso. No sobrescribir ejecuciones ni alterar run.json. Para entregar, revisar y compartir solo evidencia sin datos privados. No asumir éxito cuando únicamente pasó el contrato o la prueba con doble.
7. Al terminar, resumir resultados reales, calificaciones, candidato recomendado y pendientes. No declarar Hito 7 cerrado hasta cumplir los criterios del informe y obtener aprobación del equipo. No iniciar Hito 8 automáticamente.

## Límites de trabajo

- **No modificar código fuente, UI, skill de producción, contratos, esquema de DB, versiones/dependencias, parámetros de inferencia ni criterios de aceptación durante la validación** sin autorización explícita. Si una corrección es necesaria, explicar el error y proponer un cambio SDD/TDD (RED–GREEN–REFACTOR); esperar decisión antes de implementarlo.
- Mantener FastAPI independiente, NestJS como autoridad del perfil, Angular con cambios mínimos y Ollama como único proveedor de inferencia. GUIDED = 1–11 años; ACADEMIC = 12–120. No almacenar edad exacta ni usar cuentas/documentos reales de menores. No recurrir a API remota, nube, fallback simulado ni modelos `:cloud`.
- Conservar la seguridad: usar cuentas ficticias, DB SQLite de prueba aislada y secretos temporales. No leer o compartir credenciales innecesarias, JWT, documentos privados, logs crudos o DB de usuario. No tocar datos existentes ni ejecutar migración destructiva. No aceptar `--accept-data-loss` ni exponer servicios fuera del equipo. Pedir confirmación antes de cambiar configuración persistente, descargar modelos o desconectar la red; no interrumpir una sesión remota ni detener procesos ajenos.
- Respetar las pruebas: 85 Python, 61 NestJS y 38 Angular core son los resultados deterministas **históricos**; 3 real_model omitidas y pruebas de navegador pendientes. Los resultados de esa máquina se registran aparte. Usar solo dobles en las suites de prueba previstas; jamás para sustituir inferencia real o inventar PASS, métricas, capturas o puntuaciones. Mantener evidencia humana de fidelidad, adaptación y seguridad.
- No hacer push, merge, publicar, borrar datos o cambiar el historial Git automáticamente. Trabajar en la rama/copia autorizada. Toda consecuencia o bloqueo debe quedar explícito al operador.

## Comandos y convenciones

Usar los comandos exactos del README y el runbook, sin modificar sus parámetros para forzar un PASS. En Windows, usar `npm.cmd` y el ejecutable del venv `agent-smartstudy/.venv/Scripts/python.exe` en vez de requerir cambios de ExecutionPolicy. No copiar node_modules ni .venv entre sistemas operativos. El CLI Python de evaluación se invoca desde `agent-smartstudy/` con `python -m evaluation probe|plan|run|grade|compare`; los smoke se ejecutan desde la raíz. Confirmar código de salida y estados reportados. Un resultado de probe no es una generación; exit 0 de run no es aprobación de rúbrica. Consultar las fuentes de verdad ante cualquier duda.
