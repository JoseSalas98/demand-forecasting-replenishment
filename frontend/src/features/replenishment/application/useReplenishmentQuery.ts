import { useQuery } from "@tanstack/react-query";
import type { GlobalFilters } from "../../../shared/types/analytics";
import { replenishmentRepository } from "../infrastructure/replenishmentRepository";

export const replenishmentQueryKeys = {
  all: ["replenishment"] as const,
  plan: (filters: GlobalFilters, zFactor: number) =>
    ["replenishment", "plan", filters, zFactor] as const,
};

export function useReplenishmentQuery(filters: GlobalFilters, zFactor: number) {
  return useQuery({
    queryKey: replenishmentQueryKeys.plan(filters, zFactor),
    queryFn: ({ signal }) => replenishmentRepository.fetchReplenishment(filters, zFactor, signal),
  });
}
