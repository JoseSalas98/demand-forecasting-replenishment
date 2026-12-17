import type { DatasetMetadata, GlobalFilters, KpiMetric } from "../../../shared/types/analytics";

export interface DemandSeriesPoint {
  block: number;
  label: string;
  phase: "historical" | "test" | "future";
  actualUnits: number | null;
  observedUnits: number | null;
  forecastUnits: number | null;
  baselineUnits: number | null;
  lowerBound: number | null;
  upperBound: number | null;
  imputed: boolean;
}

export interface SegmentAccuracy {
  segment: "AX" | "AY" | "AZ" | "Total";
  itemsCount: number;
  wapeOneStep: number;
  wapeChained: number;
  wapeNaive: number;
  wrmsseOneStep: number;
}

export interface ForecastSkuSummary {
  [key: string]: unknown;
  itemId: string;
  category: "FOODS" | "HOUSEHOLD" | "HOBBIES";
  region: "CA" | "TX" | "WI";
  segment: "AX" | "AY" | "AZ";
  wapePct: number;
  rmsse: number;
  spendSharePct: number;
  imputedBlocks: number;
  reviewRequired: boolean;
}

export interface ForecastDashboardData {
  metadata: DatasetMetadata;
  kpis: KpiMetric[];
  series: DemandSeriesPoint[];
  accuracyBySegment: SegmentAccuracy[];
  skus: ForecastSkuSummary[];
  unitLabel: string;
}

/**
 * Patrón Strategy: transforma la serie nativa de bloques de 28 días
 * a la granularidad solicitada por el usuario sin condicionales en la UI.
 */
export interface GranularityStrategy {
  readonly unitLabel: string;
  scale(units: number | null): number | null;
}

const GRANULARITY_STRATEGIES: Record<GlobalFilters["granularity"], GranularityStrategy> = {
  block28: {
    unitLabel: "unidades / bloque 28d",
    scale: (v) => (v === null ? null : Math.round(v)),
  },
  week: {
    unitLabel: "unidades / semana",
    scale: (v) => (v === null ? null : Math.round(v / 4)),
  },
  month: {
    unitLabel: "unidades / mes (30d)",
    scale: (v) => (v === null ? null : Math.round((v * 30) / 28)),
  },
};

export function getGranularityStrategy(granularity: GlobalFilters["granularity"]): GranularityStrategy {
  return GRANULARITY_STRATEGIES[granularity];
}

export function applyGranularityAndWindow(
  series: DemandSeriesPoint[],
  filters: GlobalFilters,
): { points: DemandSeriesPoint[]; unitLabel: string } {
  const strategy = getGranularityStrategy(filters.granularity);
  const windowCount =
    filters.dateRange === "last_13_blocks"
      ? 15
      : filters.dateRange === "last_26_blocks"
        ? 28
        : series.length;

  const sliced = series.slice(-windowCount);
  const scenarioMultiplier =
    filters.scenario === "one_step" ? 1 : filters.scenario === "chained" ? 1.07 : 1.12;

  const points = sliced.map((pt) => {
    const forecastAdjusted =
      pt.forecastUnits === null
        ? null
        : filters.scenario === "seasonal_naive"
          ? pt.baselineUnits
          : pt.forecastUnits * (pt.phase === "historical" ? 1 : scenarioMultiplier);

    return {
      ...pt,
      actualUnits: strategy.scale(pt.actualUnits),
      observedUnits: strategy.scale(pt.observedUnits),
      forecastUnits: strategy.scale(forecastAdjusted),
      baselineUnits: strategy.scale(pt.baselineUnits),
      lowerBound: strategy.scale(pt.lowerBound),
      upperBound: strategy.scale(pt.upperBound),
    };
  });

  return { points, unitLabel: strategy.unitLabel };
}

export function filterSkus(skus: ForecastSkuSummary[], filters: GlobalFilters): ForecastSkuSummary[] {
  return skus.filter((sku) => {
    if (filters.segment !== "ALL" && sku.segment !== filters.segment) return false;
    if (filters.category !== "ALL" && sku.category !== filters.category) return false;
    if (filters.region !== "ALL" && sku.region !== filters.region) return false;
    if (filters.product && !sku.itemId.toLowerCase().includes(filters.product.toLowerCase())) {
      return false;
    }
    return true;
  });
}
