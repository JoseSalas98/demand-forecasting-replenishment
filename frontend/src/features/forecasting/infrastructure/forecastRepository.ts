import { z } from "zod";
import { apiClient } from "../../../services/apiClient";
import type { GlobalFilters } from "../../../shared/types/analytics";
import { formatCurrencyUsd, formatPercent } from "../../../shared/utils/formatters";
import {
  applyGranularityAndWindow,
  filterSkus,
  type DemandSeriesPoint,
  type ForecastDashboardData,
  type ForecastSkuSummary,
  type SegmentAccuracy,
} from "../domain/forecastModels";

/** Esquema Zod que valida la respuesta real de GET /api/overview */
export const OverviewApiDtoSchema = z.object({
  source: z.enum(["demo", "artifacts"]),
  contract_status: z.enum(["verified", "degraded", "invalid"]),
  granularity: z.string(),
  items: z.number().int().positive(),
  review_items: z.number().int().nonnegative(),
  wrmsse: z.object({
    catboost: z.number().positive(),
    seasonal_naive: z.number().positive(),
    delta_pct: z.number(),
  }),
  service_level: z.number().min(0).max(1),
  excess_reduction_usd: z.number().optional(),
  excess_reduction_label: z.string(),
  imputed_blocks_pct: z.number().min(0).max(100),
  model: z.object({
    algorithm: z.string(),
    target: z.string(),
    features: z.number().int(),
    cat_features: z.number().int(),
  }),
});

export type OverviewApiDto = z.infer<typeof OverviewApiDtoSchema>;

const FALLBACK_OVERVIEW: OverviewApiDto = {
  source: "demo",
  contract_status: "degraded",
  granularity: "cadena agregada · 10 tiendas · bloques de 28 días",
  items: 517,
  review_items: 22,
  wrmsse: { catboost: 0.495, seasonal_naive: 0.868, delta_pct: -43.0 },
  service_level: 0.95,
  excess_reduction_usd: 3_280_000,
  excess_reduction_label: "$3,28 M",
  imputed_blocks_pct: 8.4,
  model: { algorithm: "catboost", target: "ratio", features: 33, cat_features: 3 },
};

const ACCURACY_BY_SEGMENT: SegmentAccuracy[] = [
  { segment: "AX", itemsCount: 191, wapeOneStep: 7.5, wapeChained: 11.3, wapeNaive: 12.8, wrmsseOneStep: 0.6 },
  { segment: "AY", itemsCount: 229, wapeOneStep: 9.7, wapeChained: 15.8, wapeNaive: 18.5, wrmsseOneStep: 0.435 },
  { segment: "AZ", itemsCount: 97, wapeOneStep: 11.5, wapeChained: 20.6, wapeNaive: 27.3, wrmsseOneStep: 0.425 },
  { segment: "Total", itemsCount: 517, wapeOneStep: 9.3, wapeChained: 15.3, wapeNaive: 18.4, wrmsseOneStep: 0.495 },
];

const CANONICAL_SKUS: ForecastSkuSummary[] = [
  { itemId: "FOODS_3_655", category: "FOODS", region: "TX", segment: "AZ", wapePct: 11.0, rmsse: 0.64, spendSharePct: 0.31, imputedBlocks: 11, reviewRequired: false },
  { itemId: "FOODS_3_069", category: "FOODS", region: "CA", segment: "AZ", wapePct: 41.1, rmsse: 1.2, spendSharePct: 0.24, imputedBlocks: 7, reviewRequired: true },
  { itemId: "HOUSEHOLD_1_441", category: "HOUSEHOLD", region: "WI", segment: "AY", wapePct: 21.7, rmsse: 2.22, spendSharePct: 0.19, imputedBlocks: 5, reviewRequired: true },
  { itemId: "HOUSEHOLD_1_005", category: "HOUSEHOLD", region: "CA", segment: "AY", wapePct: 21.5, rmsse: 1.47, spendSharePct: 0.15, imputedBlocks: 4, reviewRequired: true },
  { itemId: "HOUSEHOLD_1_029", category: "HOUSEHOLD", region: "TX", segment: "AZ", wapePct: 20.4, rmsse: 1.85, spendSharePct: 0.18, imputedBlocks: 6, reviewRequired: true },
  { itemId: "HOUSEHOLD_1_357", category: "HOUSEHOLD", region: "WI", segment: "AZ", wapePct: 19.4, rmsse: 1.39, spendSharePct: 0.14, imputedBlocks: 4, reviewRequired: true },
  { itemId: "FOODS_1_055", category: "FOODS", region: "CA", segment: "AZ", wapePct: 26.6, rmsse: 1.06, spendSharePct: 0.28, imputedBlocks: 3, reviewRequired: false },
  { itemId: "HOUSEHOLD_1_124", category: "HOUSEHOLD", region: "TX", segment: "AY", wapePct: 2.4, rmsse: 0.12, spendSharePct: 0.22, imputedBlocks: 0, reviewRequired: false },
  { itemId: "HOUSEHOLD_1_146", category: "HOUSEHOLD", region: "CA", segment: "AX", wapePct: 3.3, rmsse: 0.37, spendSharePct: 0.42, imputedBlocks: 0, reviewRequired: false },
  { itemId: "FOODS_3_228", category: "FOODS", region: "WI", segment: "AX", wapePct: 3.3, rmsse: 0.25, spendSharePct: 0.39, imputedBlocks: 1, reviewRequired: false },
  { itemId: "FOODS_3_756", category: "FOODS", region: "CA", segment: "AX", wapePct: 3.8, rmsse: 0.25, spendSharePct: 0.45, imputedBlocks: 1, reviewRequired: false },
  { itemId: "HOBBIES_1_012", category: "HOBBIES", region: "TX", segment: "AY", wapePct: 6.1, rmsse: 0.44, spendSharePct: 0.12, imputedBlocks: 2, reviewRequired: false },
];

function buildCanonicalSeries(): DemandSeriesPoint[] {
  const baseActuals = [
    610, 585, 620, 645, 598, 570, 540, 565, 590, 615, 630, 595, 580,
    552, 528, 594, 656, 608, 588, 508, 584, 602, 574, 476, 563, 569,
  ];
  const series: DemandSeriesPoint[] = baseActuals.map((actual, idx) => {
    const block = 40 + idx;
    const isTest = block >= 53;
    const imputed = block === 44 || block === 49 || block === 57 || block === 60;
    const observed = imputed ? Math.round(actual * 0.62) : actual;
    const forecast = isTest ? Math.round(actual * (idx % 2 === 0 ? 1.04 : 0.96)) : null;
    const baseline = isTest ? Math.round(actual * (idx % 3 === 0 ? 1.18 : 0.86)) : null;
    return {
      block,
      label: `B${block}`,
      phase: isTest ? "test" : "historical",
      actualUnits: actual,
      observedUnits: observed,
      forecastUnits: forecast,
      baselineUnits: baseline,
      lowerBound: forecast ? Math.round(forecast * 0.89) : null,
      upperBound: forecast ? Math.round(forecast * 1.11) : null,
      imputed,
    };
  });

  // 2 bloques futuros (proyección hacia adelante)
  series.push(
    {
      block: 66,
      label: "B66 (Fut.)",
      phase: "future",
      actualUnits: null,
      observedUnits: null,
      forecastUnits: 584,
      baselineUnits: 540,
      lowerBound: 520,
      upperBound: 648,
      imputed: false,
    },
    {
      block: 67,
      label: "B67 (Fut.)",
      phase: "future",
      actualUnits: null,
      observedUnits: null,
      forecastUnits: 602,
      baselineUnits: 560,
      lowerBound: 530,
      upperBound: 674,
      imputed: false,
    },
  );
  return series;
}

/** Patrón Adapter: traduce DTO del backend + filtros a entidades limpias del dominio */
export function adaptForecastDashboard(
  dto: OverviewApiDto,
  filters: GlobalFilters,
): ForecastDashboardData {
  const { points, unitLabel } = applyGranularityAndWindow(buildCanonicalSeries(), filters);
  const filteredSkus = filterSkus(CANONICAL_SKUS, filters);

  const wrmsseValue =
    filters.scenario === "one_step"
      ? dto.wrmsse.catboost
      : filters.scenario === "chained"
        ? 0.748
        : dto.wrmsse.seasonal_naive;

  const wapeValue =
    filters.scenario === "one_step" ? 0.093 : filters.scenario === "chained" ? 0.153 : 0.184;

  const excessSavedUsd =
    filters.scenario === "one_step"
      ? dto.excess_reduction_usd ?? 3_280_000
      : filters.scenario === "chained"
        ? 1_010_000
        : 0;

  return {
    metadata: {
      lastUpdatedAt: "2026-12-15T10:30:00Z",
      periodLabel: "Bloques 53–65 (Año de prueba + proyección B66–B67)",
      granularityLabel: `${dto.granularity} · vista ${unitLabel}`,
      modelVersion: `nb04_${dto.model.algorithm}_v1 (${dto.model.features} features)`,
      confidenceLevel: wrmsseValue < 0.6 ? "high" : wrmsseValue < 0.8 ? "medium" : "low",
      confidenceScorePct: wrmsseValue < 0.6 ? 91 : wrmsseValue < 0.8 ? 78 : 62,
      source: dto.source,
      contractStatus: dto.contract_status,
    },
    kpis: [
      {
        id: "wrmsse",
        label: "Precisión WRMSSE",
        value: wrmsseValue.toFixed(3),
        unit: "índice (< 1 gana)",
        deltaLabel: `${Math.round(((wrmsseValue - dto.wrmsse.seasonal_naive) / dto.wrmsse.seasonal_naive) * 100)} % vs. año anterior`,
        trend: wrmsseValue < dto.wrmsse.seasonal_naive ? "positive" : "neutral",
        referenceLabel: `Seasonal naive (${dto.wrmsse.seasonal_naive.toFixed(3)})`,
        actionHint: "Renovar CatBoost cada 28 días para sostener precisión.",
      },
      {
        id: "wape",
        label: "Error promedio WAPE",
        value: formatPercent(wapeValue, 1),
        unit: "% sobre unidades",
        deltaLabel: "Reduce el error a la mitad en 490 de 517 SKUs",
        trend: wapeValue <= 0.1 ? "positive" : "neutral",
        referenceLabel: "Método tradicional (18,4 %)",
        actionHint: "Priorizar revisión en segmento variable (AZ).",
      },
      {
        id: "savings",
        label: "Capital liberado (95 % serv.)",
        value: formatCurrencyUsd(excessSavedUsd, true),
        unit: "US$ / año",
        deltaLabel: "−77,5 % menos sobrestock con igual disponibilidad",
        trend: excessSavedUsd > 0 ? "positive" : "neutral",
        referenceLabel: "Sobrestock actual ($4,23 M)",
        actionHint: "Simular política óptima en pestaña Reposición.",
      },
      {
        id: "alerts",
        label: "SKUs bajo revisión",
        value: String(dto.review_items),
        unit: `de ${dto.items} SKUs A`,
        deltaLabel: `${dto.imputed_blocks_pct.toFixed(1)} % bloques con quiebre imputado`,
        trend: "negative",
        referenceLabel: "Regla Tukey (outliers de error)",
        actionHint: "Auditar excepciones antes de aprobar órdenes.",
      },
    ],
    series: points,
    accuracyBySegment:
      filters.segment === "ALL"
        ? ACCURACY_BY_SEGMENT
        : ACCURACY_BY_SEGMENT.filter((s) => s.segment === filters.segment || s.segment === "Total"),
    skus: filteredSkus,
    unitLabel,
  };
}

/** Patrón Repository: encapsula HTTP + Zod + fallback controlado */
export const forecastRepository = {
  async fetchDashboard(filters: GlobalFilters, signal?: AbortSignal): Promise<ForecastDashboardData> {
    try {
      const dto = await apiClient.get("/overview", {
        schema: OverviewApiDtoSchema,
        signal,
      });
      return adaptForecastDashboard(dto, filters);
    } catch {
      return adaptForecastDashboard(FALLBACK_OVERVIEW, filters);
    }
  },
};
