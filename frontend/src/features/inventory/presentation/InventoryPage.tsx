import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { GlobalFilters } from "../../../shared/types/analytics";
import { GroupedMetricBarChart } from "../../../shared/charts/AnalyticsCharts";
import { AnalyticsDataTable } from "../../../shared/tables/AnalyticsDataTable";
import {
  DashboardSkeleton,
  DecisionPanel,
  ErrorState,
  KpiCard,
} from "../../../shared/ui/AnalyticsPrimitives";
import { formatCurrencyUsd, formatUnits } from "../../../shared/utils/formatters";
import { useInventoryQuery } from "../application/useInventoryQuery";
import type { StockoutSkuRecord } from "../domain/inventoryModels";

export function InventoryPage({ filters }: { filters: GlobalFilters }) {
  const query = useInventoryQuery(filters);

  const columns = useMemo<ColumnDef<StockoutSkuRecord, unknown>[]>(
    () => [
      {
        accessorKey: "itemId",
        header: "SKU",
        cell: (i) => <span className="font-mono font-semibold text-cyan-200">{String(i.getValue())}</span>,
      },
      { accessorKey: "category", header: "Categoría" },
      { accessorKey: "region", header: "Región" },
      { accessorKey: "segment", header: "Segmento" },
      {
        accessorKey: "imputedBlocks",
        header: "Bloques con quiebre",
        cell: (i) => <span className="font-mono">{String(i.getValue())}</span>,
      },
      {
        accessorKey: "recoveredUnits",
        header: "Demanda rescatada (u.)",
        cell: (i) => <span className="font-mono text-emerald-300">+{formatUnits(Number(i.getValue()))}</span>,
      },
      {
        accessorKey: "stockoutRatePct",
        header: "Tasa quiebre (%)",
        cell: (i) => <span className="font-mono">{Number(i.getValue()).toFixed(1)} %</span>,
      },
      {
        accessorKey: "overstockRiskUsd",
        header: "Riesgo exceso (US$)",
        cell: (i) => <span className="font-mono">{formatCurrencyUsd(Number(i.getValue()))}</span>,
      },
      {
        accessorKey: "status",
        header: "Salud",
        cell: (i) => {
          const st = String(i.getValue());
          const cls =
            st === "critico"
              ? "bg-rose-950/70 text-rose-300"
              : st === "vigilar"
                ? "bg-amber-950/70 text-amber-300"
                : "bg-emerald-950/70 text-emerald-300";
          return <span className={`rounded px-2 py-0.5 text-[11px] capitalize ${cls}`}>{st}</span>;
        },
      },
    ],
    [],
  );

  if (query.isPending) return <DashboardSkeleton />;
  if (query.isError) {
    return (
      <ErrorState
        message={query.error instanceof Error ? query.error.message : "Error cargando inventario"}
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
        eyebrow="Impacto del tratamiento de quiebres por tienda"
        title="Unidades rescatadas (%) y reducción de anomalías por segmento"
        period="Histórico 5 años (65 bloques)"
        unit="% sobre demanda"
        reference="Serie cruda sin tratamiento de quiebres"
        actionNote="El segmento AZ concentra la mayor demanda oculta (+22 %); monitorear quiebres tienda por tienda antes de consolidar compras."
      >
        <GroupedMetricBarChart
          data={data.bySegment}
          xKey="segment"
          yLabel="Porcentaje (%)"
          bars={[
            { key: "recoveredPct", name: "Demanda rescatada (%)", color: "#22d3ee" },
            { key: "atypicalReductionPct", name: "Reducción de atípicos (%)", color: "#34d399" },
          ]}
        />
      </DecisionPanel>

      <DecisionPanel
        eyebrow="Auditoría de quiebres y sobreinventario"
        title="Detalle de salud de inventario por SKU"
        unit="Unidades y US$"
        actionNote="Priorizar ajuste de stock de seguridad en los SKUs en estado crítico (ej. FOODS_3_655)."
      >
        <AnalyticsDataTable
          data={data.items}
          columns={columns}
          exportFilename={`ddr_inventory_${filters.segment}.csv`}
          exportHeaders={[
            { key: "itemId", label: "SKU" },
            { key: "category", label: "Categoria" },
            { key: "region", label: "Region" },
            { key: "segment", label: "Segmento" },
            { key: "imputedBlocks", label: "Bloques con quiebre" },
            { key: "recoveredUnits", label: "Demanda rescatada (u.)" },
            { key: "stockoutRatePct", label: "Tasa quiebre (%)" },
            { key: "overstockRiskUsd", label: "Riesgo exceso (US$)" },
            { key: "status", label: "Estado" },
          ]}
          searchPlaceholder="Buscar SKU en inventario…"
        />
      </DecisionPanel>
    </div>
  );
}
