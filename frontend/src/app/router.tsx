import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import {
  GlobalFiltersSchema,
  type GlobalFilters,
} from "../shared/types/analytics";
import { AppShellLayout } from "../shared/layouts/AppShellLayout";
import { useForecastDashboardQuery } from "../features/forecasting/application/useForecastDashboardQuery";
import { ForecastingPage } from "../features/forecasting/presentation/ForecastingPage";
import { InventoryPage } from "../features/inventory/presentation/InventoryPage";
import { ReplenishmentPage } from "../features/replenishment/presentation/ReplenishmentPage";
import { AlertsPage } from "../features/alerts/presentation/AlertsPage";

function RootShell() {
  const filters = rootRoute.useSearch();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const forecastMetaQuery = useForecastDashboardQuery(filters);

  const handleFilterChange = (patch: Partial<GlobalFilters>) => {
    void navigate({
      to: pathname as "/" | "/inventory" | "/replenishment" | "/alerts",
      search: { ...filters, ...patch },
    });
  };

  return (
    <AppShellLayout
      activePath={pathname}
      filters={filters}
      onFiltersChange={handleFilterChange}
      metadata={forecastMetaQuery.data?.metadata}
    >
      <Outlet />
    </AppShellLayout>
  );
}

const rootRoute = createRootRoute({
  validateSearch: (search: Record<string, unknown>): GlobalFilters =>
    GlobalFiltersSchema.parse(search),
  component: RootShell,
});

const forecastingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: function ForecastingRouteView() {
    const filters = rootRoute.useSearch();
    const navigate = useNavigate();
    return (
      <ForecastingPage
        filters={filters}
        onNavigate={(to) => void navigate({ to, search: filters })}
        onSelectProduct={(itemId) =>
          void navigate({
            to: "/",
            search: { ...filters, product: filters.product === itemId ? "" : itemId },
          })
        }
      />
    );
  },
});

const inventoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/inventory",
  component: function InventoryRouteView() {
    const filters = rootRoute.useSearch();
    return <InventoryPage filters={filters} />;
  },
});

const replenishmentRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/replenishment",
  component: function ReplenishmentRouteView() {
    const filters = rootRoute.useSearch();
    return <ReplenishmentPage filters={filters} />;
  },
});

const alertsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/alerts",
  component: function AlertsRouteView() {
    const filters = rootRoute.useSearch();
    return <AlertsPage filters={filters} />;
  },
});

const routeTree = rootRoute.addChildren([
  forecastingRoute,
  inventoryRoute,
  replenishmentRoute,
  alertsRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
