import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { GlobalFilters } from "../../../shared/types/analytics";
import {
  DemandComparisonChart,
  GroupedMetricBarChart,
} from "../../../shared/charts/AnalyticsCharts";
import { AnalyticsDataTable } from "../../../shared/tables/AnalyticsDataTable";
import {
  DashboardSkeleton,
  DecisionPanel,
  ErrorState,
  KpiCard,
} from "../../../shared/ui/AnalyticsPrimitives";
import { useForecastDashboardQuery } from "../application/useForecastDashboardQuery";
import type { ForecastSkuSummary } from "../domain/forecastModels";

export function ForecastingPage({
  filters,
  onNavigate,
  onSelectProduct,
}: {
  filters: GlobalFilters;
  onNavigate: (to: "/" | "/inventory" | "/replenishment" | "/alerts") => void;
  onSelectProduct: (itemId: string) => void;
}) {
  const query = useForecastDashboardQuery(filters);

  const columns = useMemo<ColumnDef<ForecastSkuSummary, unknown>[]>(
    () => [
      {
        accessorKey: "itemId",
        header: "SKU",
        cell: (info) => <span className="font-mono font-semibold text-cyan-200">{String(info.getValue())}</span>,
      },
      { accessorKey: "category", header: "Categoría" },
      { accessorKey: "region", header: "Región" },
      {
        accessorKey: "segment",
        header: "Segmento",
        cell: (info) => (
          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
            {String(info.getValue())}
          </span>
        ),
      },
      {
        accessorKey: "wapePct",
        header: "WAPE (%)",
        cell: (info) => {
          const v = Number(info.getValue());
          return (
            <span className={v > 15 ? "font-mono text-rose-400" : "font-mono text-emerald-300"}>
              {v.toFixed(1)} %
            </span>
          );
        },
      },
      {
        accessorKey: "rmsse",
        header: "RMSSE",
        cell: (info) => <span className="font-mono">{Number(info.getValue()).toFixed(2)}</span>,
      },
      {
        accessorKey: "imputedBlocks",
        header: "Quiebres imp.",
        cell: (info) => <span className="font-mono">{String(info.getValue())}</span>,
      },
      {
        accessorKey: "reviewRequired",
        header: "Estado",
        cell: (info) =>
          info.getValue() ? (
            <span className="rounded bg-rose-950/70 px-2 py-0.5 text-[11px] text-rose-300">
              Revisar
            </span>
          ) : (
            <span className="rounded bg-emerald-950/70 px-2 py-0.5 text-[11px] text-emerald-300">
              Estable
            </span>
          ),
      },
    ],
    [],
  );

  if (query.isPending) return <DashboardSkeleton />;
  if (query.isError) {
    return (
      <ErrorState
        message={query.error instanceof Error ? query.error.message : "Error inesperado"}
        onRetry={() => query.refetch()}
      />
    );
  }

  const data = query.data;
  const chartData = data.series.map((p) => ({
    label: p.label,
    phase: p.phase,
    actual: p.actualUnits,
    observed: p.observedUnits,
    forecast: p.forecastUnits,
    baseline: p.baselineUnits,
    lower: p.lowerBound,
    upper: p.upperBound,
    imputed: p.imputed,
  }));

  const firstTest = chartData.find((d) => d.phase === "test")?.label;
  const lastTest = [...chartData].reverse().find((d) => d.phase === "test" || d.phase === "future")?.label;

  return (
    <div className="space-y-5">
      <section aria-label="KPIs principales" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {data.kpis.map((kpi) => (
          <KpiCard
            key={kpi.id}
            metric={kpi}
            onClick={
              kpi.id === "savings"
                ? () => onNavigate("/replenishment")
                : kpi.id === "alerts"
                  ? () => onNavigate("/alerts")
                  : undefined
            }
          />
        ))}
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <DecisionPanel
            eyebrow="Serie temporal · Demanda real vs. pronosticada"
            title="Evolución de demanda, quiebres recuperados y proyección"
            subtitle="Los círculos ámbar indican bloques con quiebre de stock imputado; los bloques B66–B67 muestran proyección futura con IC 90 %."
            period={data.metadata.periodLabel}
            unit={data.unitLabel}
            reference="Venta observada en caja y método año anterior"
            actionNote="Usar el escenario CatBoost mensual para órdenes operativas; reservar el plan encadenado solo para presupuesto anual."
          >
            <DemandComparisonChart
              data={chartData}
              unitLabel={data.unitLabel}
              testStartLabel={firstTest}
              testEndLabel={lastTest}
            />
          </DecisionPanel>
        </div>

        <DecisionPanel
          eyebrow="Precisión por segmento ABC×XYZ"
          title="Error WAPE (%) por perfil"
          subtitle="Menor porcentaje indica mejor precisión sobre ventas reales."
          unit="% WAPE"
          reference="Seasonal naive (año anterior)"
          actionNote="El mayor salto de valor ocurre en AZ (27,3 % → 11,5 %)."
        >
          <GroupedMetricBarChart
            data={data.accuracyBySegment as unknown as Record<string, unknown>[]}
            xKey="segment"
            yLabel="WAPE (%)"
            bars={[
              { key: "wapeOneStep", name: "CatBoost mensual", color: "#22d3ee" },
              { key: "wapeChained", name: "Encadenado", color: "#f59e0b" },
              { key: "wapeNaive", name: "Año anterior", color: "#a78bfa" },
            ]}
          />
        </DecisionPanel>
      </div>

      <DecisionPanel
        eyebrow="Catálogo priorizado · Drill-down por SKU"
        title="Desempeño por artículo (muestra representativa de 517 SKUs clase A)"
        subtitle="Filtra, ordena o exporta a CSV respetando exactamente los filtros globales activos en la URL."
        unit="WAPE (%) y RMSSE"
        period="Año de prueba (13 bloques)"
        actionNote="Haz clic en una fila para filtrar por ese SKU específico."
      >
        <AnalyticsDataTable
          data={data.skus}
          columns={columns}
          exportFilename={`ddr_forecasting_${filters.segment}_${filters.scenario}.csv`}
          exportHeaders={[
            { key: "itemId", label: "SKU" },
            { key: "category", label: "Categoria" },
            { key: "region", label: "Region" },
            { key: "segment", label: "Segmento" },
            { key: "wapePct", label: "WAPE (%)" },
            { key: "rmsse", label: "RMSSE" },
            { key: "imputedBlocks", label: "Bloques imputados" },
            { key: "reviewRequired", label: "Requiere revision" },
          ]}
          searchPlaceholder="Filtrar por SKU, categoría o región…"
          onRowClick={(row) => onSelectProduct(row.itemId)}
        />
      </DecisionPanel>
    </div>
  );
}
