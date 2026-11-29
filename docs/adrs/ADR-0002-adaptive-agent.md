# ADR-0002 — Adaptive Educational Agent

- Estado: Accepted (29/11/2026).
- Complementa ADR-0001 (NestJS como API principal).

## Contexto
La actividad requiere una API FastAPI desde cero y una Agent Skill que influya en el agente, conservando SmartStudyAI.

## Decisión
Servicio especializado en Python que carga la skill adaptive-study y utiliza Ollama local por HTTP; NestJS conserva identidad, autorización y persistencia; Angular conserva SmartStudy Focus. Modelo configurable y simulación solo en pruebas. No usar IA externa para el incremento.

## Consecuencias
Se reutilizan contratos y UI, se mejora trazabilidad y se introduce un proceso adicional. Se necesitan pruebas de contratos y un benchmark del modelo en Windows. La aplicación no se considera lista para menores reales. Hito 4 implementa el servicio independiente; Hitos 5–6 integran backend y UI.
