import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_GLOBAL_FILTERS } from "../../../shared/types/analytics";
import { ForecastingPage } from "./ForecastingPage";

describe("ForecastingPage (React Testing Library)", () => {
  it("renderiza los 4 KPIs principales y la tabla analítica tras cargar", async () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <ForecastingPage
          filters={DEFAULT_GLOBAL_FILTERS}
          onNavigate={vi.fn()}
          onSelectProduct={vi.fn()}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("0.495")).toBeInTheDocument();
    });

    expect(screen.getByText("Precisión WRMSSE")).toBeInTheDocument();
    expect(screen.getByText("Error promedio WAPE")).toBeInTheDocument();
    expect(screen.getByText("FOODS_3_655")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Exportar CSV/i })).toBeInTheDocument();
  });
});
