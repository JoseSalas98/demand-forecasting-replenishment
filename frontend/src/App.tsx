import { useEffect, useState } from "react";
import { Activity, AlertTriangle, ArrowDownRight, Boxes, CircleGauge, Database, Eye, Layers3, ShieldCheck } from "lucide-react";
import { getItems, getOverview, type Item, type Overview } from "./lib/api";

const nav = [{ label: "Overview", icon: CircleGauge, active: true }, { label: "Artículos", icon: Boxes }, { label: "Impacto financiero", icon: ArrowDownRight }, { label: "Linaje y contratos", icon: ShieldCheck }];
const segments = ["Todos", "AX", "AY", "AZ"];

function MetricCard({ label, value, note, tone = "blue" }: { label: string; value: string; note: string; tone?: string }) {
  return <article className={`metric-card tone-${tone}`}><span className="metric-label">{label}</span><strong>{value}</strong><span className="metric-note">{note}</span></article>;
}

export default function App() {
  const [overview, setOverview] = useState<Overview>(null as unknown as Overview);
  const [segment, setSegment] = useState("Todos");
  const [reviewOnly, setReviewOnly] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { getOverview().then(setOverview).finally(() => setLoading(false)); }, []);
  useEffect(() => { if (!overview) return; getItems(segment === "Todos" ? "" : segment, reviewOnly).then(result => setItems(result.items)); }, [segment, reviewOnly, overview]);

  if (loading || !overview) return <div className="loading-screen"><Activity size={20} /> Cargando contrato operativo…</div>;
  const isDemo = overview.source === "demo";
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">D</div><div><strong>DDR</strong><span>Control tower</span></div></div>
      <div className="sidebar-section-label">Operación</div>
      <nav aria-label="Navegación principal">{nav.map(({ label, icon: Icon, active }) => <button className={`nav-item ${active ? "active" : ""}`} key={label}><Icon size={18} /><span>{label}</span>{label === "Artículos" && <small>517</small>}</button>)}</nav>
      <div className="sidebar-footer"><div className="footer-icon"><Database size={16} /></div><div><span>Fuente de datos</span><strong>{isDemo ? "Snapshot demo" : "Artefactos DDR"}</strong></div></div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div><p className="eyebrow">Demand driven replenishment / 2026</p><h1>Control operativo</h1></div><div className="topbar-status"><span className={`status-dot ${isDemo ? "amber" : "green"}`} />{isDemo ? "Modo degradado" : "Contratos verificados"}<span className="date-label">07 DIC 2026</span></div></header>
      {isDemo && <div className="demo-banner" role="status"><AlertTriangle size={17} /><div><strong>Datos DDR no montados</strong><span>Visualización con snapshot de desarrollo. Los Parquet reales activarán los KPIs verificados sin cambios en la UI.</span></div><button aria-label="Ver contratos">Ver contratos <Eye size={15} /></button></div>}
      <section className="hero-row"><div><p className="eyebrow cyan">Resumen ejecutivo</p><h2>La demanda, en contexto.</h2><p className="hero-copy">Una lectura única de forecast, servicio e impacto para la cadena agregada.</p></div><div className="granularity"><Layers3 size={16} /><span>{overview.granularity}</span></div></section>
      <section className="metrics-grid" aria-label="Indicadores clave">
        <MetricCard label="WRMSSE · CatBoost" value={overview.wrmsse.catboost.toFixed(3)} note={`${Math.abs(overview.wrmsse.delta_pct)}% mejor que seasonal naive`} tone="cyan" />
        <MetricCard label="Seasonal naive" value={overview.wrmsse.seasonal_naive.toFixed(3)} note="Benchmark de comparación" />
        <MetricCard label="Reducción de exceso" value={overview.excess_reduction_label} note="Al 95% de nivel de servicio" tone="amber" />
        <MetricCard label="Artículos bajo revisión" value={overview.review_items.toString()} note={`de ${overview.items} artículos objetivo`} tone="red" />
      </section>
      <section className="workspace-grid">
        <article className="panel panel-large"><div className="panel-heading"><div><p className="eyebrow">Cobertura del modelo</p><h3>Catálogo operativo</h3></div><div className="mini-stat"><span>Imputación</span><strong>{overview.imputed_blocks_pct}%</strong></div></div><div className="segment-tabs" role="tablist" aria-label="Filtrar por segmento">{segments.map(value => <button key={value} className={segment === value ? "selected" : ""} onClick={() => setSegment(value)}>{value}</button>)}<label className="review-toggle"><input type="checkbox" checked={reviewOnly} onChange={event => setReviewOnly(event.target.checked)} /> Solo review</label></div><div className="table-wrap"><table><thead><tr><th>Artículo</th><th>Segmento</th><th>Spend share</th><th>WAPE</th><th>Estado</th></tr></thead><tbody>{items.slice(0, 7).map(item => <tr key={item.item_id}><td className="mono">{item.item_id}</td><td><span className={`cell-badge ${item.cell.toLowerCase()}`}>{item.cell}</span></td><td>{(item.spend_share * 100).toFixed(2)}%</td><td>{(item.wape * 100).toFixed(1)}%</td><td>{item.review ? <span className="review-badge">Revisar</span> : <span className="ok-badge">Estable</span>}</td></tr>)}</tbody></table></div><div className="panel-foot">Mostrando {segment === "Todos" ? overview.items : "segmento"} artículos · lectura agregada por cadena</div></article>
        <article className="panel model-panel"><div className="panel-heading"><div><p className="eyebrow">Contrato de inferencia</p><h3>Modelo activo</h3></div><span className="verified-pill"><ShieldCheck size={15} /> {isDemo ? "Pendiente" : "Verificado"}</span></div><div className="model-name"><span className="model-chip">CB</span><div><strong>CatBoost global</strong><span>target: {overview.model.target}</span></div></div><div className="model-list"><div><span>Features</span><strong>{overview.model.features}</strong></div><div><span>Categóricas</span><strong>{overview.model.cat_features}</strong></div><div><span>Semilla</span><strong>42</strong></div><div><span>Horizonte</span><strong>28 días</strong></div></div><div className="ratio-note"><span>Transformación</span><code>units_hat = ratio_hat × units_prev</code></div></article>
      </section>
    </main>
  </div>;
}
