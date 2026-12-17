import type { ReactNode } from "react";
import { AlertTriangle, RefreshCw, Inbox, ShieldCheck, ShieldAlert } from "lucide-react";
import type { ConfidenceLevel, KpiMetric } from "../types/analytics";
import { cn } from "../utils/formatters";

export function KpiCard({
  metric,
  onClick,
}: {
  metric: KpiMetric;
  onClick?: () => void;
}) {
  const trendColor =
    metric.trend === "positive"
      ? "text-emerald-400"
      : metric.trend === "negative"
        ? "text-rose-400"
        : "text-cyan-300";

  const Wrapper = onClick ? "button" : "article";

  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "flex flex-col justify-between rounded-xl border border-slate-800/90 bg-slate-900/80 p-5 text-left shadow-sm transition",
        onClick && "cursor-pointer hover:border-cyan-400/60 hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-cyan-400",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
          {metric.label}
        </span>
        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
          {metric.unit}
        </span>
      </div>

      <div className="my-3">
        <strong className={cn("font-mono text-2xl font-bold tracking-tight", trendColor)}>
          {metric.value}
        </strong>
        <p className="mt-1 text-xs text-slate-300">{metric.deltaLabel}</p>
      </div>

      <div className="border-t border-slate-800 pt-2.5 text-[11px] text-slate-400">
        <div>Ref.: {metric.referenceLabel}</div>
        <div className="mt-0.5 text-cyan-300/90">{metric.actionHint}</div>
      </div>
    </Wrapper>
  );
}

export function DecisionPanel({
  eyebrow,
  title,
  subtitle,
  unit,
  period,
  reference,
  actionNote,
  rightSlot,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  unit?: string;
  period?: string;
  reference?: string;
  actionNote?: string;
  rightSlot?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-5 shadow-sm">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-cyan-400">
            {eyebrow}
          </p>
          <h2 className="mt-1 text-base font-semibold text-slate-100">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
        </div>
        {rightSlot && <div>{rightSlot}</div>}
      </header>

      {(unit || period || reference) && (
        <div className="mb-4 flex flex-wrap gap-2 text-[11px] text-slate-300">
          {period && (
            <span className="rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-1">
              Periodo: <strong className="text-slate-100">{period}</strong>
            </span>
          )}
          {unit && (
            <span className="rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-1">
              Unidad: <strong className="text-slate-100">{unit}</strong>
            </span>
          )}
          {reference && (
            <span className="rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-1">
              Referencia: <strong className="text-slate-100">{reference}</strong>
            </span>
          )}
        </div>
      )}

      {children}

      {actionNote && (
        <footer className="mt-4 rounded-lg border border-cyan-500/20 bg-cyan-950/20 px-3.5 py-2.5 text-xs text-cyan-100">
          <strong className="font-semibold text-cyan-300">Acción recomendada: </strong>
          {actionNote}
        </footer>
      )}
    </section>
  );
}

export function ConfidenceBadge({
  level,
  scorePct,
}: {
  level: ConfidenceLevel;
  scorePct: number;
}) {
  const styles =
    level === "high"
      ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
      : level === "medium"
        ? "border-amber-500/40 bg-amber-950/40 text-amber-300"
        : "border-rose-500/40 bg-rose-950/40 text-rose-300";

  const label =
    level === "high" ? "Confianza alta" : level === "medium" ? "Confianza media" : "Confianza baja";

  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium", styles)}>
      {level === "high" ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
      {label} ({scorePct}%)
    </span>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" role="status" aria-label="Cargando datos analíticos">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="h-36 rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="h-3 w-24 rounded bg-slate-800" />
            <div className="mt-4 h-7 w-32 rounded bg-slate-800" />
            <div className="mt-6 h-3 w-40 rounded bg-slate-800" />
          </div>
        ))}
      </div>
      <div className="h-80 rounded-xl border border-slate-800 bg-slate-900/70" />
    </div>
  );
}

export function ErrorState({
  title = "No pudimos cargar los indicadores",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-rose-500/40 bg-rose-950/20 px-6 py-12 text-center"
    >
      <AlertTriangle className="h-8 w-8 text-rose-400" />
      <h3 className="mt-3 text-base font-semibold text-rose-100">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-rose-200/80">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-2 rounded-lg border border-rose-400/50 bg-rose-500/20 px-4 py-2 text-xs font-medium text-rose-100 hover:bg-rose-500/30"
      >
        <RefreshCw className="h-3.5 w-3.5" /> Reintentar
      </button>
    </div>
  );
}

export function EmptyState({
  title = "Sin datos para los filtros actuales",
  description = "Prueba ampliando la región, categoría o segmento para visualizar resultados.",
  onReset,
}: {
  title?: string;
  description?: string;
  onReset?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-900/50 px-6 py-12 text-center">
      <Inbox className="h-8 w-8 text-slate-500" />
      <h3 className="mt-3 text-sm font-semibold text-slate-200">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-slate-400">{description}</p>
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          className="mt-4 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400"
        >
          Restablecer filtros
        </button>
      )}
    </div>
  );
}
