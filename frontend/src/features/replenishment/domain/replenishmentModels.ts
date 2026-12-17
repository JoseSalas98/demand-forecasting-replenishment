import type { GlobalFilters, KpiMetric } from "../../../shared/types/analytics";

export interface TradeoffPoint {
  z: number;
  servicePct: number;
  excessModelUsd: number;
  excessNaiveUsd: number;
  lostUsd: number;
}

export interface ReplenishmentOrder {
  [key: string]: unknown;
  itemId: string;
  category: "FOODS" | "HOUSEHOLD" | "HOBBIES";
  region: "CA" | "TX" | "WI";
  segment: "AX" | "AY" | "AZ";
  policy: string;
  forecastUnits: number;
  safetyStockUnits: number;
  suggestedOrderUnits: number;
  estimatedSavingsUsd: number;
  confidencePct: number;
  action: "Aprobar orden" | "Revisar alerta";
}

export interface ReplenishmentDashboardData {
  kpis: KpiMetric[];
  selectedPoint: TradeoffPoint;
  curve: TradeoffPoint[];
  orders: ReplenishmentOrder[];
}

export function computeSuggestedOrder(
  forecastUnits: number,
  sigmaUnits: number,
  zFactor: number,
): { safetyStockUnits: number; suggestedOrderUnits: number } {
  const safetyStockUnits = Math.max(0, Math.round(zFactor * sigmaUnits));
  return {
    safetyStockUnits,
    suggestedOrderUnits: Math.max(0, Math.round(forecastUnits + safetyStockUnits)),
  };
}

export function filterOrders(
  orders: ReplenishmentOrder[],
  filters: GlobalFilters,
): ReplenishmentOrder[] {
  return orders.filter((o) => {
    if (filters.segment !== "ALL" && o.segment !== filters.segment) return false;
    if (filters.category !== "ALL" && o.category !== filters.category) return false;
    if (filters.region !== "ALL" && o.region !== filters.region) return false;
    if (filters.product && !o.itemId.toLowerCase().includes(filters.product.toLowerCase())) {
      return false;
    }
    return true;
  });
}
