import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface DemandChartDatum {
  label: string;
  phase: "historical" | "test" | "future";
  actual: number | null;
  observed: number | null;
  forecast: number | null;
  baseline: number | null;
  lower: number | null;
  upper: number | null;
  imputed: boolean;
}

export function DemandComparisonChart({
  data,
  unitLabel,
  testStartLabel,
  testEndLabel,
}: {
  data: DemandChartDatum[];
  unitLabel: string;
  testStartLabel?: string;
  testEndLabel?: string;
}) {
  return (
    <div className="h-80 w-full" aria-label="Gráfico de demanda real frente a pronosticada">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 20, left: 6, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
          <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} />
          <YAxis
            tick={{ fill: "#94a3b8", fontSize: 11 }}
            label={{ value: unitLabel, angle: -90, position: "insideLeft", fill: "#94a3b8", fontSize: 11 }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#0b1322",
              borderColor: "#334155",
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {testStartLabel && testEndLabel && (
            <ReferenceArea
              x1={testStartLabel}
              x2={testEndLabel}
              fill="#38bdf8"
              fillOpacity={0.08}
              label={{ value: "Horizonte pronosticado", fill: "#38bdf8", fontSize: 11, position: "insideTop" }}
            />
          )}
          <Area
            type="monotone"
            dataKey="upper"
            name="Banda sup. (IC 90%)"
            stroke="none"
            fill="#38bdf8"
            fillOpacity={0.12}
          />
          <Line
            type="monotone"
            dataKey="observed"
            name="Venta observada (caja)"
            stroke="#64748b"
            strokeDasharray="4 4"
            dot={false}
            strokeWidth={1.5}
          />
          <Line
            type="monotone"
            dataKey="actual"
            name="Demanda real (sin quiebres)"
            stroke="#f1f5f9"
            strokeWidth={2}
            dot={(props: { cx?: number; cy?: number; payload?: DemandChartDatum }) => {
              if (!props.payload?.imputed || props.cx === undefined || props.cy === undefined) {
                return <g key={`d-${props.cx}`} />;
              }
              return (
                <circle
                  key={`imp-${props.payload.label}`}
                  cx={props.cx}
                  cy={props.cy}
                  r={4.5}
                  fill="#09111f"
                  stroke="#f59e0b"
                  strokeWidth={2}
                />
              );
            }}
          />
          <Line
            type="monotone"
            dataKey="forecast"
            name="Pronóstico CatBoost"
            stroke="#22d3ee"
            strokeWidth={2.6}
            dot={{ r: 3, fill: "#22d3ee" }}
          />
          <Line
            type="monotone"
            dataKey="baseline"
            name="Referencia año anterior"
            stroke="#a78bfa"
            strokeDasharray="2 3"
            strokeWidth={1.8}
            dot={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function GroupedMetricBarChart({
  data,
  xKey,
  bars,
  yLabel,
  referenceY,
}: {
  data: Record<string, unknown>[];
  xKey: string;
  bars: { key: string; name: string; color: string }[];
  yLabel: string;
  referenceY?: { value: number; label: string };
}) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
          <XAxis dataKey={xKey} tick={{ fill: "#94a3b8", fontSize: 11 }} />
          <YAxis
            tick={{ fill: "#94a3b8", fontSize: 11 }}
            label={{ value: yLabel, angle: -90, position: "insideLeft", fill: "#94a3b8", fontSize: 11 }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#0b1322",
              borderColor: "#334155",
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {referenceY && (
            <ReferenceLine
              y={referenceY.value}
              stroke="#fb7185"
              strokeDasharray="4 4"
              label={{ value: referenceY.label, fill: "#fb7185", fontSize: 10, position: "right" }}
            />
          )}
          {bars.map((b) => (
            <Bar key={b.key} dataKey={b.key} name={b.name} fill={b.color} radius={[4, 4, 0, 0]} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TradeoffLineChart({
  data,
  selectedServicePct,
}: {
  data: { z: number; servicePct: number; excessModelM: number; excessNaiveM: number; lostM: number }[];
  selectedServicePct: number;
}) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 18, left: 6, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
          <XAxis
            dataKey="servicePct"
            tick={{ fill: "#94a3b8", fontSize: 11 }}
            tickFormatter={(v: number) => `${v.toFixed(0)}%`}
          />
          <YAxis
            tick={{ fill: "#94a3b8", fontSize: 11 }}
            tickFormatter={(v: number) => `$${v.toFixed(1)}M`}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#0b1322",
              borderColor: "#334155",
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <ReferenceLine
            x={selectedServicePct}
            stroke="#22d3ee"
            strokeDasharray="4 4"
            label={{ value: `Meta ${selectedServicePct.toFixed(1)}%`, fill: "#22d3ee", fontSize: 10 }}
          />
          <Line type="monotone" dataKey="excessNaiveM" name="Sobrestock método actual (M US$)" stroke="#a78bfa" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="excessModelM" name="Sobrestock CatBoost (M US$)" stroke="#22d3ee" strokeWidth={2.5} dot={{ r: 2.5 }} />
          <Line type="monotone" dataKey="lostM" name="Venta perdida (M US$)" stroke="#fb7185" strokeDasharray="3 3" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
