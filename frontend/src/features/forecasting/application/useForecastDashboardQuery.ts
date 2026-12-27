import { useQuery } from "@tanstack/react-query";
import type { GlobalFilters } from "../../../shared/types/analytics";
import { forecastRepository } from "../infrastructure/forecastRepository";

export const forecastingQueryKeys = {
  all: ["forecasting"] as const,
  dashboard: (filters: GlobalFilters) => ["forecasting", "dashboard", filters] as const,
};

export function useForecastDashboardQuery(filters: GlobalFilters) {
  return useQuery({
    queryKey: forecastingQueryKeys.dashboard(filters),
    queryFn: ({ signal }) => forecastRepository.fetchDashboard(filters, signal),
  });
}
