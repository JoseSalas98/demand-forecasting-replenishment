import type { GlobalFilters, KpiMetric } from "../../../shared/types/analytics";

export interface StockoutSkuRecord {
  [key: string]: unknown;
  itemId: string;
  category: "FOODS" | "HOUSEHOLD" | "HOBBIES";
  region: "CA" | "TX" | "WI";
  segment: "AX" | "AY" | "AZ";
  imputedBlocks: number;
  recoveredUnits: number;
  stockoutRatePct: number;
  overstockRiskUsd: number;
  status: "critico" | "vigilar" | "saludable";
}

export interface InventoryBySegment {
  [key: string]: unknown;
  segment: "AX" | "AY" | "AZ";
  recoveredPct: number;
  atypicalReductionPct: number;
}

export interface InventoryDashboardData {
  kpis: KpiMetric[];
  bySegment: InventoryBySegment[];
  items: StockoutSkuRecord[];
}

export function classifyStockoutRisk(stockoutRatePct: number): StockoutSkuRecord["status"] {
  if (stockoutRatePct >= 12) return "critico";
  if (stockoutRatePct >= 5) return "vigilar";
  return "saludable";
}

export function filterInventoryItems(
  items: StockoutSkuRecord[],
  filters: GlobalFilters,
): StockoutSkuRecord[] {
  return items.filter((it) => {
    if (filters.segment !== "ALL" && it.segment !== filters.segment) return false;
    if (filters.category !== "ALL" && it.category !== filters.category) return false;
    if (filters.region !== "ALL" && it.region !== filters.region) return false;
    if (filters.product && !it.itemId.toLowerCase().includes(filters.product.toLowerCase())) {
      return false;
    }
    return true;
  });
}
