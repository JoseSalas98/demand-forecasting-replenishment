# Especificación: Plataforma de Visualización y Operación DDR

**Estado:** Draft aprobado para implementación incremental  
**Versión:** 0.1.0  
**Arquitectura:** monolito modular con frontend React y API de solo lectura

## Objetivo

Entregar una consola operativa para inspeccionar, auditar y simular el pronóstico DDR sobre los artefactos congelados del pipeline M5. La plataforma no entrena modelos, no recalcula métricas congeladas y no modifica `data/` ni `models/`.

## Alcance de la primera entrega

1. Vista ejecutiva con WRMSSE, baseline seasonal naive, servicio e impacto financiero.
2. Explorador de artículos con filtros AX/AY/AZ y estado `review`.
3. Curva de trade-off entre exceso, venta perdida y nivel de servicio para `z ∈ [-1, 3]`.
4. Vista de trazabilidad del pipeline y estado de verificación de contratos.
5. API modular que lee Parquet/JSON y expone DTOs estables al frontend.

## Usuarios

- Analista de demanda: valida series, segmentos y anomalías.
- Planeador de abastecimiento: compara servicio contra exceso y venta perdida.
- Revisor/auditor: inspecciona hashes, shapes, versiones y linaje.

## Requisitos funcionales

### FR-001 — Inmutabilidad

La API y la UI deben abrir artefactos en modo lectura. No se permite escritura, overwrite, entrenamiento ni recomputación de resultados congelados. Las acciones de simulación operan sobre datos ya serializados en memoria.

### FR-002 — Verificación de contrato

Al iniciar la API y antes de servir datos, el módulo `artifact_registry` debe:

- comprobar el SHA-256 de `data/processed/targets.parquet` contra `data/processed/manifest.json`;
- comprobar las dimensiones declaradas en `nb03b_datasets/manifest.json`, `nb05_test/manifest.json` y `nb06_impact/manifest.json`;
- devolver estado `verified`, `missing` o `invalid` sin ocultar el motivo.

Si falta un artefacto, el servidor puede iniciar en modo `degraded` para permitir revisar el contrato, pero no debe presentar el snapshot de demo como dato productivo.

### FR-003 — Granularidad fiel

Cada gráfico de series debe indicar “cadena agregada · 10 tiendas · bloque de 28 días” y diferenciar visualmente observaciones de bloques con `imputed = true`. La unidad de negocio visible es unidades; la unidad de modelado es tasa `ratio`.

### FR-004 — Trazabilidad de inferencia

Si se habilita inferencia futura, el backend debe leer `models/nb04_catboost/meta.json`, usar exactamente sus 33 features y 3 categóricas, y transformar `ratio_hat` a unidades con `units_hat = ratio_hat * units_prev`. Esta capacidad queda detrás de una interfaz y no se activa mientras el `.cbm` no esté presente.

## Requisitos no funcionales

- React + TypeScript + Plotly para visualización.
- API Python con FastAPI, separada por módulos de dominio.
- Sin acceso de escritura al árbol de artefactos.
- DTOs tipados y respuestas JSON deterministas.
- Accesibilidad: foco visible, navegación por teclado, etiquetas semánticas y no depender solo del color.
- Diseño oscuro de alta densidad, con tipografía Fira Sans/Fira Code y estados semánticos verde/ámbar/rojo.

## Arquitectura

```text
app/
  api/              # FastAPI, rutas y DTOs
  domain/           # contratos, entidades y servicios de lectura
  infrastructure/   # parquet/json, sha256, manifests
  tests/
frontend/
  src/features/     # overview, catalog, impact, lineage
  src/components/   # primitives y layout
  src/lib/          # cliente API y tipos
```

El monolito modular mantiene un único proceso de despliegue, pero impone límites: `infrastructure` conoce el disco; `domain` conoce contratos; `api` no lee archivos directamente; el frontend solo consume DTOs.

## Contratos de API iniciales

| Método | Ruta | Propósito |
|---|---|---|
| GET | `/api/health` | Estado del servicio y modo `verified/degraded` |
| GET | `/api/contracts` | Estado de hashes, manifests, shapes y meta del modelo |
| GET | `/api/overview` | KPIs globales y nota de procedencia |
| GET | `/api/items?cell=AX&review=true` | Catálogo filtrable de 517 artículos |
| GET | `/api/items/{item_id}` | Métricas, serie y bandera de imputación |
| GET | `/api/impact?z=0.0` | Lectura de curva/reading para el factor solicitado |

## Datos y fallback de desarrollo

Cuando los Parquet reales no estén montados, la UI debe mostrar un banner `Datos DDR no montados` y datos de demostración claramente etiquetados. El fallback no reemplaza SC-001; solo permite desarrollar la interfaz. Los valores de referencia visual se fijan en `0.495` WRMSSE CatBoost, `0.868` seasonal naive y `3.28 M US$` de reducción de exceso, tomados de la especificación del usuario, hasta que los manifiestos reales estén disponibles.

## Criterios de aceptación

- **SC-001:** con los artefactos reales presentes, el frontend renderiza los KPIs de `nb05_test` y `nb06_impact` sin transformación que cambie precisión.
- **SC-002:** el usuario filtra AX/AY/AZ, identifica los 22 artículos con `review = true`, abre su detalle y mueve `z` sobre la curva de impacto.
- Un hash alterado produce estado `invalid` y una explicación visible.
- Un manifest con shape incompatible produce estado `invalid` y no se expone como dato verificado.
- Ninguna ruta de UI o API modifica archivos bajo `data/` o `models/`.
