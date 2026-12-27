import type { GlobalFilters, KpiMetric } from "../../../shared/types/analytics";

export type AlertSeverity = "critical" | "warning" | "info";
export type AlertType = "outlier" | "stockout" | "overstock" | "drift";

export interface OperationalAlert {
  [key: string]: unknown;
  id: string;
  itemId: string;
  category: "FOODS" | "HOUSEHOLD" | "HOBBIES";
  region: "CA" | "TX" | "WI";
  segment: "AX" | "AY" | "AZ";
  type: AlertType;
  severity: AlertSeverity;
  wapePct: number;
  rmsse: number;
  impactUsd: number;
  summary: string;
  recommendedAction: string;
}

export interface AlertsDashboardData {
  kpis: KpiMetric[];
  alerts: OperationalAlert[];
}

export function classifyAlertSeverity(wapePct: number, rmsse: number): AlertSeverity {
  if (wapePct >= 22 || rmsse >= 1.8) return "critical";
  if (wapePct >= 15 || rmsse >= 1.2) return "warning";
  return "info";
}

export function filterAlerts(
  alerts: OperationalAlert[],
  filters: GlobalFilters,
): OperationalAlert[] {
  return alerts.filter((a) => {
    if (filters.segment !== "ALL" && a.segment !== filters.segment) return false;
    if (filters.category !== "ALL" && a.category !== filters.category) return false;
    if (filters.region !== "ALL" && a.region !== filters.region) return false;
    if (filters.product && !a.itemId.toLowerCase().includes(filters.product.toLowerCase())) {
      return false;
    }
    return true;
  });
}
