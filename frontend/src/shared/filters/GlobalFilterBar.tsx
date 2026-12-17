import { RotateCcw, SlidersHorizontal } from "lucide-react";
import {
  DEFAULT_GLOBAL_FILTERS,
  STORES_BY_REGION,
  type GlobalFilters,
} from "../types/analytics";

export function GlobalFilterBar({
  filters,
  onChange,
}: {
  filters: GlobalFilters;
  onChange: (patch: Partial<GlobalFilters>) => void;
}) {
  const stores = STORES_BY_REGION[filters.region];

  return (
    <section
      aria-label="Filtros globales analíticos"
      className="mb-5 rounded-xl border border-slate-800/90 bg-slate-900/75 px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 pr-1 font-mono text-[11px] uppercase tracking-wider text-cyan-400">
          <SlidersHorizontal className="h-3.5 w-3.5" /> Filtros
        </span>

        <select
          aria-label="Periodo"
          value={filters.dateRange}
          onChange={(e) => onChange({ dateRange: e.target.value as GlobalFilters["dateRange"] })}
          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
        >
          <option value="last_13_blocks">Último año (13 bloques)</option>
          <option value="last_26_blocks">Últimos 2 años (26 bloques)</option>
          <option value="all_history">Histórico completo (65 bloques)</option>
        </select>

        <select
          aria-label="Granularidad"
          value={filters.granularity}
          onChange={(e) => onChange({ granularity: e.target.value as GlobalFilters["granularity"] })}
          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
        >
          <option value="block28">Bloque 28 días (nativo)</option>
          <option value="week">Semanal (equivalente)</option>
          <option value="month">Mensual (30 días)</option>
        </select>

        <select
          aria-label="Región"
          value={filters.region}
          onChange={(e) =>
            onChange({ region: e.target.value as GlobalFilters["region"], store: "ALL" })
          }
          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
        >
          <option value="ALL">Todas las regiones</option>
          <option value="CA">California (CA)</option>
          <option value="TX">Texas (TX)</option>
          <option value="WI">Wisconsin (WI)</option>
        </select>

        <select
          aria-label="Tienda"
          value={filters.store}
          onChange={(e) => onChange({ store: e.target.value })}
          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
        >
          <option value="ALL">Todas las tiendas (10)</option>
          {stores.map((s) => (
            <option key={s} value={s}>
              Tienda {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Categoría"
          value={filters.category}
          onChange={(e) => onChange({ category: e.target.value as GlobalFilters["category"] })}
          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
        >
          <option value="ALL">Todas las categorías</option>
          <option value="FOODS">Alimentos (FOODS)</option>
          <option value="HOUSEHOLD">Hogar (HOUSEHOLD)</option>
          <option value="HOBBIES">Pasatiempos (HOBBIES)</option>
        </select>

        <select
          aria-label="Segmento ABC-XYZ"
          value={filters.segment}
          onChange={(e) => onChange({ segment: e.target.value as GlobalFilters["segment"] })}
          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
        >
          <option value="ALL">Segmento: Todos (A)</option>
          <option value="AX">Estables (AX)</option>
          <option value="AY">Moderados (AY)</option>
          <option value="AZ">Variables (AZ)</option>
        </select>

        <select
          aria-label="Escenario"
          value={filters.scenario}
          onChange={(e) => onChange({ scenario: e.target.value as GlobalFilters["scenario"] })}
          className="rounded-lg border border-cyan-500/40 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-cyan-200 focus:border-cyan-400 focus:outline-none"
        >
          <option value="one_step">Escenario: CatBoost mensual</option>
          <option value="chained">Escenario: Plan anual encadenado</option>
          <option value="seasonal_naive">Escenario: Año anterior (Naive)</option>
        </select>

        <button
          type="button"
          onClick={() => onChange(DEFAULT_GLOBAL_FILTERS)}
          className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:border-cyan-400 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </button>
      </div>
    </section>
  );
}
