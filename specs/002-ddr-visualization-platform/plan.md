# Plan de implementación — Plataforma DDR

## Decisión técnica

Se usará un monolito modular: FastAPI para ingestión/contratos y React + Vite + TypeScript para la consola. Plotly se encapsula en componentes de gráfico para conservar trazabilidad de unidades, bloques e imputación.

## Secuencia por etapas

1. **Contrato y bootstrap:** DTOs, rutas `/health` y `/contracts`, registro de artefactos en solo lectura.
2. **Snapshot operativo:** `/overview`, `/items` y fallback de desarrollo etiquetado.
3. **Consola React:** layout, navegación y cards KPI.
4. **Gráficos Plotly:** comparación WRMSSE, serie de 28 días y curva de impacto.
5. **Auditoría:** filtros, detalle de artículos, badges de `review`, hash/shape y estados degraded/invalid.
6. **Verificación:** tests backend, build frontend y prueba manual responsive.

## Límites

- No se ejecutan notebooks ni se recalculan métricas del pipeline.
- No se incorpora inferencia CatBoost activa hasta disponer de `.cbm` y datasets compatibles.
- No se cambia la estructura de `src/` existente del pipeline analítico.
