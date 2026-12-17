import { z } from "zod";

export const GlobalFiltersSchema = z.object({
  dateRange: z.enum(["last_13_blocks", "last_26_blocks", "all_history"]).catch("last_13_blocks"),
  granularity: z.enum(["block28", "week", "month"]).catch("block28"),
  region: z.enum(["ALL", "CA", "TX", "WI"]).catch("ALL"),
  store: z.string().catch("ALL"),
  category: z.enum(["ALL", "FOODS", "HOUSEHOLD", "HOBBIES"]).catch("ALL"),
  segment: z.enum(["ALL", "AX", "AY", "AZ"]).catch("ALL"),
  scenario: z.enum(["one_step", "chained", "seasonal_naive"]).catch("one_step"),
  product: z.string().catch(""),
});

export type GlobalFilters = z.infer<typeof GlobalFiltersSchema>;

export const DEFAULT_GLOBAL_FILTERS: GlobalFilters = {
  dateRange: "last_13_blocks",
  granularity: "block28",
  region: "ALL",
  store: "ALL",
  category: "ALL",
  segment: "ALL",
  scenario: "one_step",
  product: "",
};

export type ConfidenceLevel = "high" | "medium" | "low";

export interface DatasetMetadata {
  lastUpdatedAt: string;
  periodLabel: string;
  granularityLabel: string;
  modelVersion: string;
  confidenceLevel: ConfidenceLevel;
  confidenceScorePct: number;
  source: "artifacts" | "demo";
  contractStatus: "verified" | "degraded" | "invalid";
}

export interface KpiMetric {
  id: string;
  label: string;
  value: string;
  unit: string;
  deltaLabel: string;
  trend: "positive" | "negative" | "neutral";
  referenceLabel: string;
  actionHint: string;
}

export const STORES_BY_REGION: Record<GlobalFilters["region"], string[]> = {
  ALL: ["CA_1", "CA_2", "CA_3", "CA_4", "TX_1", "TX_2", "TX_3", "WI_1", "WI_2", "WI_3"],
  CA: ["CA_1", "CA_2", "CA_3", "CA_4"],
  TX: ["TX_1", "TX_2", "TX_3"],
  WI: ["WI_1", "WI_2", "WI_3"],
};
