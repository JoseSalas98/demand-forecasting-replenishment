# Design · Modelo Analítico, Reglas de Agregación y Patrones

## 1. Modelo de datos analítico

### Entidades transversales (`shared/types/analytics.ts`)
- **`GlobalFilterState`** (persistido en URL vía TanStack Router + Zod):
  - `dateRange`: `"last_13_blocks" | "last_26_blocks" | "all_history"`
  - `granularity`: `"block28" | "week" | "month"`
  - `region`: `"ALL" | "CA" | "TX" | "WI"`
  - `store`: `"ALL" | "CA_1" | ... | "WI_3"`
  - `category`: `"ALL" | "FOODS" | "HOUSEHOLD" | "HOBBIES"`
  - `segment`: `"ALL" | "AX" | "AY" | "AZ"`
  - `scenario`: `"one_step" | "chained" | "seasonal_naive"`
  - `product`: `string` *(filtro o drill-down opcional por `item_id`)*
- **`DatasetMetadata`**: `lastUpdatedAt` (ISO UTC), `periodLabel`, `granularityLabel`, `modelVersion`, `confidenceLevel` (`high | medium | low`), `source` (`artifacts | demo`), `contractStatus` (`verified | degraded | invalid`).

### Entidades por Vertical Slice
1. **`forecasting/domain/`**: `ForecastKpi`, `DemandSeriesPoint` (`block`, `dateLabel`, `phase: "historical" | "test" | "future"`, `actualUnits`, `observedUnits`, `forecastUnits`, `baselineUnits`, `lowerBound`, `upperBound`, `imputed`), `ModelAccuracyBySegment`.
2. **`inventory/domain/`**: `InventoryHealthSummary`, `StockoutItem` (`itemId`, `category`, `segment`, `region`, `imputedBlocks`, `recoveredUnits`, `stockoutRatePct`, `overstockRiskUsd`, `status`).
3. **`replenishment/domain/`**: `TradeoffCurvePoint` (`z`, `serviceLevel`, `excessUsd`, `lostSalesUsd`, `capturedUsd`), `ReplenishmentRecommendation` (`itemId`, `segment`, `policy`, `suggestedOrderUnits`, `safetyStockUnits`, `estimatedSavingsUsd`, `confidencePct`, `action`).
4. **`alerts/domain/`**: `OperationalAlert` (`id`, `itemId`, `segment`, `category`, `type: "outlier" | "stockout" | "overstock" | "drift"`, `severity: "critical" | "warning" | "info"`, `wapePct`, `rmsse`, `impactUsd`, `recommendedAction`, `detectedAt`).

---

## 2. Reglas de agregación y métricas calculadas

| Métrica | Fórmula / Regla | Unidad | Referencia |
|---|---|---|---|
| **WAPE** | $\sum \| \hat{y}_t - y_t \| / \sum y_t$ *(nunca MAPE por ceros)* | `%` | Seasonal naive (`18,4 %`) |
| **WRMSSE** | Promedio ponderado por `spend_share` del RMSSE por SKU | Índice (`< 1` gana) | `1,0` (naive = `0,868`) |
| **Capital liberado** | `exceso_naive(z) - exceso_modelo(z)` al mismo servicio | `US$` / `M US$` | Método actual (`$4,23 M`) |
| **Tasa de quiebre imputado** | `bloques_imputados / bloques_totales × 100` | `%` | Umbral objetivo `< 5 %` |
| **Granularidad temporal** | Estrategia `block28` (nativa), `week` ($\div 4$) o `month` ($\times 30/28$) | `unidades / periodo` | Periodo anterior |

### Relación consistente entre Filtros → KPIs → Gráficos → Tablas
- Un único estado en URL (`GlobalFilterState`) alimenta las `queryKey` de TanStack Query en todas las features.
- Cambiar cualquier filtro en la barra global dispara automáticamente la invalidación/recálculo coherente de KPIs, gráficos, tablas y del CSV exportado (el exportador siempre toma las filas filtradas y ordenadas visibles en TanStack Table).

---

## 3. Patrones de diseño aplicados (solo donde resuelven un problema real)

| Patrón | Ubicación | Problema concreto que resuelve |
|---|---|---|
| **Vertical Slices + Capas** | `src/features/<slice>/{presentation,application,domain,infrastructure}` | Evita que `forecasting` se acople a `alerts`; respeta `presentation → application → domain` y aísla HTTP en `infrastructure`. |
| **Repository** | `features/*/infrastructure/*Repository.ts` | Encapsula `apiClient` + validación Zod + fallback demo controlado; `application` nunca sabe si los datos vienen de FastAPI o de un mock en pruebas. |
| **Adapter** | `features/*/infrastructure/*Adapter.ts` | Convierte DTOs crudos de FastAPI (`/api/overview`, `/api/items`, `/api/impact`) a entidades de dominio limpias e independientes del contrato HTTP. |
| **Strategy** | `features/forecasting/domain/aggregationStrategy.ts` | Permite cambiar la agregación temporal (`block28`, `week`, `month`) y el escenario (`one_step`, `chained`, `seasonal_naive`) sin `if/else` repartidos por los componentes React. |
| **Observer (TanStack Query)** | `features/*/application/use*Query.ts` | Sincroniza caché, reintentos, estados `isPending`/`isError` y recargas entre múltiples widgets de la misma vista. |
| **Container / Presentational** | Páginas `*Page.tsx` vs. `shared/ui/`, `shared/charts/` | Las páginas coordinan hooks de `application`; los componentes visuales son puros y testeables sin red. |
| **Composition** | `shared/layouts/AppLayout.tsx`, `DecisionPanel.tsx` | Arma dashboards consistentes garantizando que cada gráfico muestre qué métrica mide, periodo, unidad, referencia y acción recomendada. |

---

## 4. Estructura de carpetas

```text
frontend/src/
├── app/
│   ├── router.tsx          # TanStack Router + validación Zod de filtros en URL
│   ├── providers.tsx       # QueryClientProvider + RouterProvider
│   ├── queryClient.ts      # Política de caché, retry y staleTime
│   └── App.tsx
├── features/
│   ├── forecasting/
│   │   ├── domain/
│   │   ├── infrastructure/
│   │   ├── application/
│   │   └── presentation/
│   ├── inventory/          # domain / infrastructure / application / presentation
│   ├── replenishment/      # domain / infrastructure / application / presentation
│   └── alerts/             # domain / infrastructure / application / presentation
├── shared/
│   ├── ui/                 # KpiCard, DecisionCard, StateViews (Skeleton/Error/Empty), ConfidenceBadge
│   ├── charts/             # DemandComparisonChart, MetricBarChart, TradeoffCurveChart (Recharts)
│   ├── tables/             # AnalyticsDataTable (TanStack Table + export CSV)
│   ├── filters/            # GlobalFilterBar sincronizada con URL
│   ├── layouts/            # AppShellLayout con sidebar, metadata y última actualización
│   ├── types/              # GlobalFilterState, DatasetMetadata, AnalyticsUnit
│   └── utils/              # formatters (es-ES, US$, %, fechas), csvExport, cn
└── services/
    └── apiClient.ts        # Cliente HTTP con timeout, tipado de errores y validación Zod
```
