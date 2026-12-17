import { describe, expect, it } from "vitest";
import { DEFAULT_GLOBAL_FILTERS } from "../../../shared/types/analytics";
import {
  applyGranularityAndWindow,
  filterSkus,
  type DemandSeriesPoint,
  type ForecastSkuSummary,
} from "./forecastModels";
import { OverviewApiDtoSchema } from "../infrastructure/forecastRepository";

describe("forecastModels (capa domain + contrato Zod)", () => {
  it("aplica la estrategia semanal dividiendo unidades de bloque 28d entre 4", () => {
    const sample: DemandSeriesPoint[] = [
      {
        block: 53,
        label: "B53",
        phase: "test",
        actualUnits: 400,
        observedUnits: 400,
        forecastUnits: 420,
        baselineUnits: 380,
        lowerBound: 360,
        upperBound: 480,
        imputed: false,
      },
    ];
    const { points, unitLabel } = applyGranularityAndWindow(sample, {
      ...DEFAULT_GLOBAL_FILTERS,
      granularity: "week",
    });
    expect(unitLabel).toContain("semana");
    expect(points[0].actualUnits).toBe(100);
    expect(points[0].forecastUnits).toBe(105);
  });

  it("filtra SKUs consistentemente por segmento, categoría y región", () => {
    const skus: ForecastSkuSummary[] = [
      { itemId: "FOODS_3_655", category: "FOODS", region: "TX", segment: "AZ", wapePct: 11, rmsse: 0.64, spendSharePct: 0.3, imputedBlocks: 11, reviewRequired: false },
      { itemId: "HOUSEHOLD_1_146", category: "HOUSEHOLD", region: "CA", segment: "AX", wapePct: 3.3, rmsse: 0.37, spendSharePct: 0.4, imputedBlocks: 0, reviewRequired: false },
    ];
    const result = filterSkus(skus, { ...DEFAULT_GLOBAL_FILTERS, segment: "AZ", category: "FOODS" });
    expect(result).toHaveLength(1);
    expect(result[0].itemId).toBe("FOODS_3_655");
  });

  it("rechaza con Zod un DTO de backend corrupto o incompleto", () => {
    const parsed = OverviewApiDtoSchema.safeParse({ source: "artifacts", items: -5 });
    expect(parsed.success).toBe(false);
  });
});
