import { useMemo } from "react";
import { createComponentImplementation } from "@a2ui/react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ChartApi } from "@/lib/a2ui/apis";

const TONES = ["accent", "gold", "teal", "plum", "muted"] as const;

function colorFor(index: number, tone?: (typeof TONES)[number]): string {
  const name = tone ?? TONES[index % TONES.length];
  return `var(--ec-chart-${name})`;
}

function formatValue(value: number, format?: string, currency?: string): string {
  if (!Number.isFinite(value)) return "—";
  if (format === "percent") return `${value.toFixed(1)}%`;
  if (format === "currency") {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency?.toUpperCase() || "USD",
      maximumFractionDigits: 0,
    }).format(value);
  }
  if (format === "compact") {
    return new Intl.NumberFormat(undefined, { notation: "compact" }).format(value);
  }
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
}

export const Chart = createComponentImplementation(ChartApi, ({ props }) => {
  const kind = props.kind ?? "bar";
  const height = Math.min(360, Math.max(160, props.height ?? 220));
  const format = props.valueFormat;

  const labels = useMemo(() => {
    if (props.labels.length) return props.labels;
    const longest = Math.max(...props.series.map((series) => series.values.length), 0);
    return Array.from({ length: longest }, (_, index) => String(index + 1));
  }, [props.labels, props.series]);

  const rows = useMemo(
    () =>
      labels.map((label, index) => {
        const row: Record<string, string | number> = { label };
        for (const series of props.series) {
          row[series.name] = series.values[index] ?? 0;
        }
        return row;
      }),
    [labels, props.series],
  );

  const hasData = labels.length > 0 && props.series.some((series) => series.values.length > 0);

  const tooltipFormatter = (value: unknown, name: unknown): [string, string] => [
    formatValue(Number(value ?? 0), format, props.currency),
    String(name ?? ""),
  ];

  return (
    <div className="ec-chart">
      {props.title ? <div className="ec-section-title">{props.title}</div> : null}
      {props.caption ? <div className="ec-section-caption">{props.caption}</div> : null}
      {!hasData ? (
        <div className="ec-empty">No numerical data to chart.</div>
      ) : (
        <div
          className="ec-chart-canvas"
          style={{ height }}
          role="img"
          aria-label={props.title ?? "Chart"}
        >
          <ResponsiveContainer width="100%" height="100%">
            {kind === "donut" ? (
              <PieChart>
                <Pie
                  data={labels.map((label, index) => ({
                    name: label,
                    value: props.series[0]?.values[index] ?? 0,
                  }))}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="52%"
                  outerRadius="80%"
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {labels.map((label, index) => (
                    <Cell
                      key={label}
                      fill={colorFor(index, props.series[0]?.tone)}
                      stroke="var(--ec-surface)"
                      strokeWidth={2}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => formatValue(Number(value), format, props.currency)}
                  contentStyle={{
                    background: "var(--ec-surface)",
                    border: "1px solid var(--ec-line)",
                    borderRadius: 10,
                    color: "var(--ec-ink)",
                  }}
                />
                <Legend
                  formatter={(value) => (
                    <span style={{ color: "var(--ec-ink-2)", fontSize: 12 }}>{value}</span>
                  )}
                />
              </PieChart>
            ) : kind === "line" ? (
              <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid stroke="var(--ec-line)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--ec-muted)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--ec-line)" }}
                />
                <YAxis
                  tick={{ fill: "var(--ec-muted)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                />
                <Tooltip
                  formatter={tooltipFormatter}
                  contentStyle={{
                    background: "var(--ec-surface)",
                    border: "1px solid var(--ec-line)",
                    borderRadius: 10,
                    color: "var(--ec-ink)",
                  }}
                />
                {props.series.length > 1 ? <Legend /> : null}
                {props.series.map((series, index) => (
                  <Line
                    key={series.name}
                    type="monotone"
                    dataKey={series.name}
                    stroke={colorFor(index, series.tone)}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            ) : kind === "area" ? (
              <AreaChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid stroke="var(--ec-line)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--ec-muted)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--ec-line)" }}
                />
                <YAxis
                  tick={{ fill: "var(--ec-muted)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                />
                <Tooltip
                  formatter={tooltipFormatter}
                  contentStyle={{
                    background: "var(--ec-surface)",
                    border: "1px solid var(--ec-line)",
                    borderRadius: 10,
                    color: "var(--ec-ink)",
                  }}
                />
                {props.series.length > 1 ? <Legend /> : null}
                {props.series.map((series, index) => (
                  <Area
                    key={series.name}
                    type="monotone"
                    dataKey={series.name}
                    stackId={props.stacked ? "stack" : undefined}
                    stroke={colorFor(index, series.tone)}
                    fill={colorFor(index, series.tone)}
                    fillOpacity={0.18}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            ) : (
              <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid stroke="var(--ec-line)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--ec-muted)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--ec-line)" }}
                />
                <YAxis
                  tick={{ fill: "var(--ec-muted)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                />
                <Tooltip
                  formatter={tooltipFormatter}
                  contentStyle={{
                    background: "var(--ec-surface)",
                    border: "1px solid var(--ec-line)",
                    borderRadius: 10,
                    color: "var(--ec-ink)",
                  }}
                />
                {props.series.length > 1 ? <Legend /> : null}
                {props.series.map((series, index) => (
                  <Bar
                    key={series.name}
                    dataKey={series.name}
                    stackId={props.stacked ? "stack" : undefined}
                    fill={colorFor(index, series.tone)}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
});
