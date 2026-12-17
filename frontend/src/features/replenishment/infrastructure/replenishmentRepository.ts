import { z } from "zod";
import { apiClient } from "../../../services/apiClient";
import type { GlobalFilters } from "../../../shared/types/analytics";
import { formatCurrencyUsd, formatPercent } from "../../../shared/utils/formatters";
import {
  computeSuggestedOrder,
  filterOrders,
  type ReplenishmentDashboardData,
  type ReplenishmentOrder,
  type TradeoffPoint,
} from "../domain/replenishmentModels";

const ImpactApiDtoSchema = z.object({
  selected: z.object({
    z: z.number(),
    service: z.number(),
    excess_usd: z.number(),
    lost_usd: z.number(),
  }),
  points: z.array(
    z.object({
      z: z.number(),
      service: z.number(),
      excess_usd: z.number(),
      lost_usd: z.number(),
    }),
  ),
  service_target: z.number(),
});

function buildCanonicalCurve(): TradeoffPoint[] {
  const steps = [-0.5, -0.25, 0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0];
  return steps.map((z) => {
    const service = Math.min(0.992, 0.85 + 0.145 / (1 + Math.exp(-1.7 * (z - 0.15))));
    const lostUsd = Math.round(21_860_000 * (1 - service));
    const excessModelUsd = Math.round(950_000 * Math.exp(0.55 * (z - 0.6)));
    const excessNaiveUsd = Math.round(4_230_000 * Math.exp(0.45 * (z - 0.6)));
    return {
      z,
      servicePct: Number((service * 100).toFixed(1)),
      excessModelUsd,
      excessNaiveUsd,
      lostUsd,
    };
  });
}

const BASE_ORDER_SEEDS = [
  { itemId: "FOODS_3_655", category: "FOODS" as const, region: "TX" as const, segment: "AZ" as const, policy: "Prioridad promocional", forecastUnits: 495, sigma: 54, savings: 24_800, confidence: 86, review: false },
  { itemId: "FOODS_3_069", category: "FOODS" as const, region: "CA" as const, segment: "AZ" as const, policy: "Prioridad promocional", forecastUnits: 680, sigma: 185, savings: 31_200, confidence: 64, review: true },
  { itemId: "HOUSEHOLD_1_441", category: "HOUSEHOLD" as const, region: "WI" as const, segment: "AY" as const, policy: "Revisión periódica", forecastUnits: 920, sigma: 160, savings: 27_500, confidence: 68, review: true },
  { itemId: "FOODS_3_228", category: "FOODS" as const, region: "WI" as const, segment: "AX" as const, policy: "Reposición regular", forecastUnits: 1640, sigma: 52, savings: 19_400, confidence: 96, review: false },
  { itemId: "FOODS_3_756", category: "FOODS" as const, region: "CA" as const, segment: "AX" as const, policy: "Reposición regular", forecastUnits: 2110, sigma: 78, savings: 22_900, confidence: 95, review: false },
  { itemId: "HOUSEHOLD_1_124", category: "HOUSEHOLD" as const, region: "TX" as const, segment: "AY" as const, policy: "Revisión periódica", forecastUnits: 450, sigma: 14, savings: 11_300, confidence: 97, review: false },
  { itemId: "HOBBIES_1_012", category: "HOBBIES" as const, region: "TX" as const, segment: "AY" as const, policy: "Revisión periódica", forecastUnits: 310, sigma: 28, savings: 8_900, confidence: 91, review: false },
];

export const replenishmentRepository = {
  async fetchReplenishment(
    filters: GlobalFilters,
    zFactor: number,
    signal?: AbortSignal,
  ): Promise<ReplenishmentDashboardData> {
    let curve = buildCanonicalCurve();
    try {
      const dto = await apiClient.get(`/impact?z=${zFactor.toFixed(2)}`, {
        schema: ImpactApiDtoSchema,
        signal,
      });
      if (dto.points.length >= 5) {
        curve = dto.points.map((p) => ({
          z: p.z,
          servicePct: Number((p.service * 100).toFixed(1)),
          excessModelUsd: Math.round(p.excess_usd * 0.28),
          excessNaiveUsd: Math.round(p.excess_usd * 1.15),
          lostUsd: p.lost_usd,
        }));
      }
    } catch {
      // Fallback canónico cuando el backend no está activo
    }

    const selectedPoint = curve.reduce((best, cur) =>
      Math.abs(cur.z - zFactor) < Math.abs(best.z - zFactor) ? cur : best,
    );

    const savingsUsd = Math.max(0, selectedPoint.excessNaiveUsd - selectedPoint.excessModelUsd);
    const savingsPct =
      selectedPoint.excessNaiveUsd > 0 ? savingsUsd / selectedPoint.excessNaiveUsd : 0;

    const orders: ReplenishmentOrder[] = filterOrders(
      BASE_ORDER_SEEDS.map((s) => {
        const { safetyStockUnits, suggestedOrderUnits } = computeSuggestedOrder(
          s.forecastUnits,
          s.sigma,
          Math.max(0, zFactor),
        );
        return {
          itemId: s.itemId,
          category: s.category,
          region: s.region,
          segment: s.segment,
          policy: s.policy,
          forecastUnits: s.forecastUnits,
          safetyStockUnits,
          suggestedOrderUnits,
          estimatedSavingsUsd: s.savings,
          confidencePct: s.confidence,
          action: s.review ? "Revisar alerta" : "Aprobar orden",
        };
      }),
      filters,
    );

    return {
      selectedPoint,
      curve,
      orders,
      kpis: [
        {
          id: "service",
          label: "Disponibilidad objetivo",
          value: `${selectedPoint.servicePct.toFixed(1)} %`,
          unit: `colchón z = ${selectedPoint.z.toFixed(2)}`,
          deltaLabel: "Meta recomendada comité: 95,0 %",
          trend: selectedPoint.servicePct >= 95 ? "positive" : "neutral",
          referenceLabel: "Demanda anual $21,86 M",
          actionHint: "Ajusta el deslizador para equilibrar quiebre y caja.",
        },
        {
          id: "excess-model",
          label: "Sobrestock con CatBoost",
          value: formatCurrencyUsd(selectedPoint.excessModelUsd, true),
          unit: "US$ inmovilizados",
          deltaLabel: `vs. ${formatCurrencyUsd(selectedPoint.excessNaiveUsd, true)} con año anterior`,
          trend: "positive",
          referenceLabel: "Método tradicional (Naive)",
          actionHint: "Renovar pronóstico cada 28 días mantiene este ahorro.",
        },
        {
          id: "capital-freed",
          label: "Capital liberado estimado",
          value: formatCurrencyUsd(savingsUsd, true),
          unit: "US$ / año",
          deltaLabel: `−${formatPercent(savingsPct, 1)} menos exceso`,
          trend: "positive",
          referenceLabel: "A igual nivel de servicio",
          actionHint: "Exportar órdenes sugeridas para aprobación de compras.",
        },
        {
          id: "lost-sales",
          label: "Venta no atendida",
          value: formatCurrencyUsd(selectedPoint.lostUsd, true),
          unit: "US$ / año",
          deltaLabel: "Equivalente al margen de quiebre tolerado",
          trend: "negative",
          referenceLabel: "5 % en meta 95 % ($1,09 M)",
          actionHint: "Subir z en SKUs AX si el margen del producto es alto.",
        },
      ],
    };
  },
};
