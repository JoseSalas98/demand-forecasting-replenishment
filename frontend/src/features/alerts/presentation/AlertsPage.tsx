import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { GlobalFilters } from "../../../shared/types/analytics";
import { AnalyticsDataTable } from "../../../shared/tables/AnalyticsDataTable";
import {
  DashboardSkeleton,
  DecisionPanel,
  ErrorState,
  KpiCard,
} from "../../../shared/ui/AnalyticsPrimitives";
import { formatCurrencyUsd } from "../../../shared/utils/formatters";
import { useAlertsQuery } from "../application/useAlertsQuery";
import type { OperationalAlert } from "../domain/alertModels";

export function AlertsPage({ filters }: { filters: GlobalFilters }) {
  const query = useAlertsQuery(filters);

  const columns = useMemo<ColumnDef<OperationalAlert, unknown>[]>(
    () => [
      {
        accessorKey: "severity",
        header: "Severidad",
        cell: (i) => {
          const sev = String(i.getValue());
          const cls =
            sev === "critical"
              ? "bg-rose-950/80 text-rose-300"
              : sev === "warning"
                ? "bg-amber-950/80 text-amber-300"
                : "bg-cyan-950/80 text-cyan-300";
          return <span className={`rounded px-2 py-0.5 font-mono text-[10px] uppercase ${cls}`}>{sev}</span>;
        },
      },
      {
        accessorKey: "itemId",
        header: "SKU",
        cell: (i) => <span className="font-mono font-semibold text-cyan-200">{String(i.getValue())}</span>,
      },
      { accessorKey: "segment", header: "Seg." },
      { accessorKey: "type", header: "Tipo" },
      {
        accessorKey: "wapePct",
        header: "WAPE (%)",
        cell: (i) => <span className="font-mono">{Number(i.getValue()).toFixed(1)} %</span>,
      },
      {
        accessorKey: "impactUsd",
        header: "Impacto US$",
        cell: (i) => <span className="font-mono text-amber-300">{formatCurrencyUsd(Number(i.getValue()))}</span>,
      },
      {
        accessorKey: "recommendedAction",
        header: "Acción recomendada",
        cell: (i) => <span className="text-slate-300">{String(i.getValue())}</span>,
      },
    ],
    [],
  );

  if (query.isPending) return <DashboardSkeleton />;
  if (query.isError) {
    return (
      <ErrorState
        message={query.error instanceof Error ? query.error.message : "Error cargando alertas"}
        onRetry={() => query.refetch()}
      />
    );
  }

  const data = query.data;

  return (
    <div className="space-y-5">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {data.kpis.map((kpi) => (
          <KpiCard key={kpi.id} metric={kpi} />
        ))}
      </section>

      <DecisionPanel
        eyebrow="Gestión por excepciones · Human-in-the-loop"
        title="Bandeja de alertas de riesgo, quiebre de stock y desviación"
        period="Último cierre de 28 días"
        unit="WAPE (%) y US$ expuestos"
        reference="Regla de outliers Tukey por segmento y ventana"
        actionNote="Resolver primero las alertas críticas con mayor impacto en dólares antes de liberar la orden mensual al ERP."
      >
        <AnalyticsDataTable
          data={data.alerts}
          columns={columns}
          exportFilename={`ddr_alerts_${filters.segment}.csv`}
          exportHeaders={[
            { key: "id", label: "ID" },
            { key: "severity", label: "Severidad" },
            { key: "itemId", label: "SKU" },
            { key: "segment", label: "Segmento" },
            { key: "type", label: "Tipo" },
            { key: "wapePct", label: "WAPE (%)" },
            { key: "impactUsd", label: "Impacto (US$)" },
            { key: "recommendedAction", label: "Accion recomendada" },
          ]}
          searchPlaceholder="Buscar por SKU, tipo o acción…"
        />
      </DecisionPanel>
    </div>
  );
}
