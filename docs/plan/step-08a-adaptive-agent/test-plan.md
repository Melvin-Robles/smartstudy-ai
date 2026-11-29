# Plan TDD v1.0 — STEP 08A

**APPROVED**: TP01–TP08 (29/11/2026).

- TP01: 60 casos identificados y matriz de trazabilidad.
- TP02: RED–GREEN–REFACTOR por incrementos.
- TP03: separar pruebas deterministas y real local.
- TP04: 16 generaciones reales y rúbrica de 10 puntos.
- TP05: seguridad, migración y regresión.
- TP06: benchmark para elegir modelo.
- TP07: funcionamiento Windows y offline.
- TP08: evidencia real y uso consciente de IA.

## Ejecuciones
pytest (unitarias, contrato, HTTP controlado y opt-in real_model), Jest/Supertest, Angular, E2E en Windows. Dobles solamente en pruebas; no simulación durante demo. Base de datos de prueba independiente.

## Evaluación real
Cuatro documentos ficticios (fotosíntesis, agua, fracciones, sistema solar), dos perfiles, dos artefactos: 16 generaciones. Rúbrica 0–2 en fidelidad, adaptación, claridad, valor educativo, seguridad. Aprobación >=8/10 y 2/2 en fidelidad, adaptación y seguridad; esquema válido. Comparar misma fuente y variar controladamente instrucciones de skill para evidenciar influencia experimental. Probar inyección y evidencia insuficiente. Los resultados concretos no garantizan seguridad universal.

Benchmark: modelo, digest, cuantización, RAM, CPU/GPU, carga fría, duración, contexto y calificación. Seleccionar modelo más ligero que supere criterios y timeout. Verificar en Windows y offline tras instalar dependencias. El hardware del instructor no fue informado.

## Estados
NOT RUN, RED, PASS, FAIL, BLOCKED. Ver traceability-matrix.md y validation-report.md. PASS de componentes no equivale a aceptación integral. Ningún caso bloqueado se contabiliza como superado.
