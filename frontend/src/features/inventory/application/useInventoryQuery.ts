import { useQuery } from "@tanstack/react-query";
import type { GlobalFilters } from "../../../shared/types/analytics";
import { inventoryRepository } from "../infrastructure/inventoryRepository";

export const inventoryQueryKeys = {
  all: ["inventory"] as const,
  summary: (filters: GlobalFilters) => ["inventory", "summary", filters] as const,
};

export function useInventoryQuery(filters: GlobalFilters) {
  return useQuery({
    queryKey: inventoryQueryKeys.summary(filters),
    queryFn: ({ signal }) => inventoryRepository.fetchInventory(filters, signal),
  });
}
