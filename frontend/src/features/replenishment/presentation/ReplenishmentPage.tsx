import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { GlobalFilters } from "../../../shared/types/analytics";
import { TradeoffLineChart } from "../../../shared/charts/AnalyticsCharts";
import { AnalyticsDataTable } from "../../../shared/tables/AnalyticsDataTable";
import {
  DashboardSkeleton,
  DecisionPanel,
  ErrorState,
  KpiCard,
} from "../../../shared/ui/AnalyticsPrimitives";
import { formatCurrencyUsd, formatUnits } from "../../../shared/utils/formatters";
import { useReplenishmentQuery } from "../application/useReplenishmentQuery";
import type { ReplenishmentOrder } from "../domain/replenishmentModels";

export function ReplenishmentPage({ filters }: { filters: GlobalFilters }) {
  const [zFactor, setZFactor] = useState(0.75);
  const query = useReplenishmentQuery(filters, zFactor);

  const columns = useMemo<ColumnDef<ReplenishmentOrder, unknown>[]>(
    () => [
      {
        accessorKey: "itemId",
        header: "SKU",
        cell: (i) => <span className="font-mono font-semibold text-cyan-200">{String(i.getValue())}</span>,
      },
      { accessorKey: "segment", header: "Seg." },
      { accessorKey: "policy", header: "Política" },
      {
        accessorKey: "forecastUnits",
        header: "Pronóstico 28d",
        cell: (i) => <span className="font-mono">{formatUnits(Number(i.getValue()))} u.</span>,
      },
      {
        accessorKey: "safetyStockUnits",
        header: "Stock seguridad",
        cell: (i) => <span className="font-mono text-amber-300">+{formatUnits(Number(i.getValue()))} u.</span>,
      },
      {
        accessorKey: "suggestedOrderUnits",
        header: "Pedido sugerido",
        cell: (i) => <span className="font-mono font-bold text-cyan-300">{formatUnits(Number(i.getValue()))} u.</span>,
      },
      {
        accessorKey: "estimatedSavingsUsd",
        header: "Ahorro anual",
        cell: (i) => <span className="font-mono text-emerald-300">{formatCurrencyUsd(Number(i.getValue()))}</span>,
      },
      {
        accessorKey: "confidencePct",
        header: "Confianza",
        cell: (i) => <span className="font-mono">{String(i.getValue())} %</span>,
      },
      {
        accessorKey: "action",
        header: "Acción",
        cell: (i) => {
          const val = String(i.getValue());
          return (
            <span
              className={
                val === "Revisar alerta"
                  ? "rounded bg-rose-950/70 px-2 py-0.5 text-[11px] text-rose-300"
                  : "rounded bg-emerald-950/70 px-2 py-0.5 text-[11px] text-emerald-300"
              }
            >
              {val}
            </span>
          );
        },
      },
    ],
    [],
  );

  if (query.isPending) return <DashboardSkeleton />;
  if (query.isError) {
    return (
      <ErrorState
        message={query.error instanceof Error ? query.error.message : "Error cargando reposición"}
        onRetry={() => query.refetch()}
      />
    );
  }

  const data = query.data;
  const chartData = data.curve.map((p) => ({
    z: p.z,
    servicePct: p.servicePct,
    excessModelM: Number((p.excessModelUsd / 1_000_000).toFixed(2)),
    excessNaiveM: Number((p.excessNaiveUsd / 1_000_000).toFixed(2)),
    lostM: Number((p.lostUsd / 1_000_000).toFixed(2)),
  }));

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-cyan-500/30 bg-slate-900/90 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-cyan-400">
              Simulador de política de inventario
            </p>
            <h2 className="mt-1 text-base font-semibold text-white">
              Factor de colchón de seguridad (z):{" "}
              <span className="font-mono text-cyan-300">{zFactor.toFixed(2)}</span>
            </h2>
          </div>
          <input
            type="range"
            aria-label="Factor de seguridad z"
            min={-0.5}
            max={3.0}
            step={0.25}
            value={zFactor}
            onChange={(e) => setZFactor(Number(e.target.value))}
            className="w-full max-w-md accent-cyan-400"
          />
        </div>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {data.kpis.map((kpi) => (
          <KpiCard key={kpi.id} metric={kpi} />
        ))}
      </section>

      <DecisionPanel
        eyebrow="Trade-off financiero · Disponibilidad vs. Sobrestock"
        title="Sobrestock requerido y venta perdida según disponibilidad"
        period="Año de prueba (517 SKUs = $21,86 M)"
        unit="Millones de US$"
        reference="Método actual (repetir año anterior)"
        actionNote="Al 95 % de disponibilidad el modelo libera $3,28 M frente al método tradicional."
      >
        <TradeoffLineChart data={chartData} selectedServicePct={data.selectedPoint.servicePct} />
      </DecisionPanel>

      <DecisionPanel
        eyebrow="Órdenes sugeridas para el siguiente ciclo (28 días)"
        title="Recomendaciones de reabastecimiento por SKU"
        unit="Unidades y US$"
        actionNote="Aprobar automáticamente los SKUs con confianza ≥ 85 % y revisar primero los marcados con alerta."
      >
        <AnalyticsDataTable
          data={data.orders}
          columns={columns}
          exportFilename={`ddr_replenishment_z${zFactor.toFixed(2)}.csv`}
          exportHeaders={[
            { key: "itemId", label: "SKU" },
            { key: "segment", label: "Segmento" },
            { key: "policy", label: "Politica" },
            { key: "forecastUnits", label: "Pronostico 28d (u.)" },
            { key: "safetyStockUnits", label: "Stock seguridad (u.)" },
            { key: "suggestedOrderUnits", label: "Pedido sugerido (u.)" },
            { key: "estimatedSavingsUsd", label: "Ahorro anual (US$)" },
            { key: "confidencePct", label: "Confianza (%)" },
            { key: "action", label: "Accion" },
          ]}
          searchPlaceholder="Buscar SKU o política…"
        />
      </DecisionPanel>
    </div>
  );
}
