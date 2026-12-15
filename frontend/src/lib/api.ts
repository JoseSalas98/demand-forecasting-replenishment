export type Overview = {
  source: "demo" | "artifacts";
  contract_status: "verified" | "degraded" | "invalid";
  granularity: string;
  items: number;
  review_items: number;
  wrmsse: { catboost: number; seasonal_naive: number; delta_pct: number };
  service_level: number;
  excess_reduction_label: string;
  imputed_blocks_pct: number;
  model: { algorithm: string; target: string; features: number; cat_features: number };
};

export type Item = { item_id: string; cell: "AX" | "AY" | "AZ"; spend_share: number; wape: number; rmsse: number; review: boolean; imputed_blocks: number };

const demo: Overview = { source: "demo", contract_status: "degraded", granularity: "cadena agregada · 10 tiendas · bloques de 28 días", items: 517, review_items: 22, wrmsse: { catboost: .495, seasonal_naive: .868, delta_pct: -43 }, service_level: .95, excess_reduction_label: "3.28 M US$", imputed_blocks_pct: 8.4, model: { algorithm: "catboost", target: "ratio", features: 33, cat_features: 3 } };

async function request<T>(path: string, fallback: T): Promise<T> {
  try { const response = await fetch(`/api${path}`); if (!response.ok) throw new Error("API"); return await response.json() as T; }
  catch { return fallback; }
}

export const getOverview = () => request<Overview>("/overview", demo);
export const getItems = (cell: string, review: boolean) => request<{ total: number; items: Item[] }>(`/items?cell=${cell}&review=${review}`, { total: 22, items: [] });
