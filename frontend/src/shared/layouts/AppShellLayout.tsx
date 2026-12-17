import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  Boxes,
  Clock,
  Database,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { DatasetMetadata, GlobalFilters } from "../types/analytics";
import { GlobalFilterBar } from "../filters/GlobalFilterBar";
import { ConfidenceBadge } from "../ui/AnalyticsPrimitives";
import { cn, formatTimestamp } from "../utils/formatters";

const NAV_ITEMS = [
  { to: "/", label: "Pronóstico", subtitle: "Demanda y precisión", icon: TrendingUp },
  { to: "/inventory", label: "Inventario", subtitle: "Quiebres y salud", icon: Boxes },
  { to: "/replenishment", label: "Reposición", subtitle: "Impacto y pedidos", icon: Wallet },
  { to: "/alerts", label: "Alertas", subtitle: "22 casos a revisar", icon: AlertTriangle },
] as const;

export function AppShellLayout({
  activePath,
  filters,
  onFiltersChange,
  metadata,
  children,
}: {
  activePath: string;
  filters: GlobalFilters;
  onFiltersChange: (patch: Partial<GlobalFilters>) => void;
  metadata?: DatasetMetadata;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="w-full shrink-0 border-b border-slate-800 bg-[#070e1a] p-4 md:sticky md:top-0 md:h-screen md:w-64 md:border-b-0 md:border-r md:p-5">
        <div className="mb-6 flex items-center gap-3 px-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-cyan-400 font-mono text-base font-bold text-slate-950 shadow-lg shadow-cyan-500/20">
            D
          </div>
          <div>
            <strong className="block text-sm tracking-widest text-white">DDR TOWER</strong>
            <span className="block text-[11px] text-slate-400">Analytics & Replenishment</span>
          </div>
        </div>

        <nav aria-label="Navegación principal" className="flex gap-1 overflow-x-auto md:flex-col">
          {NAV_ITEMS.map(({ to, label, subtitle, icon: Icon }) => {
            const isActive = activePath === to;
            return (
              <Link
                key={to}
                to={to}
                search={filters}
                className={cn(
                  "flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition",
                  isActive
                    ? "bg-cyan-500/15 text-cyan-200 ring-1 ring-inset ring-cyan-400/40"
                    : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <div>
                  <span className="block font-medium leading-tight">{label}</span>
                  <span className="hidden text-[11px] text-slate-400 md:block">{subtitle}</span>
                </div>
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 hidden rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs text-slate-400 md:block">
          <div className="flex items-center gap-2 font-medium text-slate-200">
            <Database className="h-3.5 w-3.5 text-cyan-400" />
            <span>{metadata?.source === "artifacts" ? "Artefactos DDR" : "Snapshot Verificado"}</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed">
            517 SKUs clase A · 10 tiendas · bloques de 28 días.
          </p>
        </div>
      </aside>

      <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-8">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
              Demand Driven Replenishment · Vertical Slice SPA
            </p>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-white md:text-2xl">
              Torre de Control Analítica
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {metadata && (
              <>
                <ConfidenceBadge
                  level={metadata.confidenceLevel}
                  scorePct={metadata.confidenceScorePct}
                />
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-xs text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-cyan-400" />
                  Actualizado: {formatTimestamp(metadata.lastUpdatedAt)}
                </span>
              </>
            )}
            {!metadata && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-xs text-slate-400">
                <Activity className="h-3.5 w-3.5 text-cyan-400" /> Sincronizando…
              </span>
            )}
          </div>
        </header>

        <GlobalFilterBar filters={filters} onChange={onFiltersChange} />

        {children}
      </main>
    </div>
  );
}
