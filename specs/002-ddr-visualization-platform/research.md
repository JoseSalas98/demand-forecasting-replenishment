# Research — Plataforma DDR

## Hallazgos del repositorio

- El repositorio contiene el pipeline Python, notebooks 01–06 y contratos en `specs/001-abc-xyz-share-forecast`.
- `data/` no está presente en el checkout actual; los Parquet de nb03b, nb05 y nb06 no pueden verificarse todavía.
- Existe `models/nb04_catboost/meta.json`, pero no `catboost_global.cbm`.
- El meta contrato confirma 33 features, target `ratio`, 3 categóricas y entrenamiento en 517 artículos.
- El README y los registros nb05/nb06 documentan los KPIs de referencia: WRMSSE 0.495 vs 0.868 y reducción de exceso del 77 % / 3.28 M US$ al 95 % de servicio.

## Decisiones

1. La app no leerá notebooks ni CSV de reportes como sustitutos de los artefactos canónicos.
2. La API devolverá procedencia y estado de validación en cada payload relevante.
3. La ausencia de `data/` no se resolverá generando datos falsos dentro del árbol canónico; el fallback vivirá fuera de esa zona y estará marcado como demo.
4. Plotly se usará para series, comparación de modelos y curva de impacto; no se usarán gráficos que oculten la unidad de 28 días.
