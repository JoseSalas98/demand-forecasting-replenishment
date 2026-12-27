import { useQuery } from "@tanstack/react-query";
import type { GlobalFilters } from "../../../shared/types/analytics";
import { alertsRepository } from "../infrastructure/alertsRepository";

export const alertsQueryKeys = {
  all: ["alerts"] as const,
  list: (filters: GlobalFilters) => ["alerts", "list", filters] as const,
};

export function useAlertsQuery(filters: GlobalFilters) {
  return useQuery({
    queryKey: alertsQueryKeys.list(filters),
    queryFn: () => alertsRepository.fetchAlerts(filters),
  });
}
