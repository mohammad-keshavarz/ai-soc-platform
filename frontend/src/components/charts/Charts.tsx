import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn, formatNumber } from "@/lib/utils";
import { severityStyle } from "@/lib/severity";

const axisStyle = {
  fontSize: 10,
  fill: "var(--text-subtle)",
  fontFamily: "inherit",
};

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number | string; color?: string; payload?: Record<string, unknown> }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-[var(--shadow-lg)]">
      {label && <p className="mb-1 text-[10px] text-text-subtle">{label}</p>}
      {payload.map((entry, index) => (
        <p key={index} className="flex items-center gap-1.5 font-medium text-text">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: entry.color }} />
          {formatNumber(Number(entry.value))}
        </p>
      ))}
    </div>
  );
}

export function TrendChart({
  data,
  color = "var(--brand-gold)",
  height = 220,
  labelFormatter,
}: {
  data: { bucket: string; count: number }[];
  color?: string;
  height?: number;
  labelFormatter?: (value: string) => string;
}) {
  const gradientId = `trend-${color.replace(/[^a-z0-9]/gi, "")}`;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 6, left: -22, bottom: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.32} />
            <stop offset="100%" stopColor={color} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis
          dataKey="bucket"
          tick={axisStyle}
          tickLine={false}
          axisLine={{ stroke: "var(--border)" }}
          tickFormatter={(value: string) => {
            if (labelFormatter) return labelFormatter(value);
            const date = new Date(value);
            return `${String(date.getHours()).padStart(2, "0")}:00`;
          }}
          minTickGap={24}
        />
        <YAxis tick={axisStyle} tickLine={false} axisLine={false} allowDecimals={false} width={34} />
        <Tooltip
          content={<ChartTooltip />}
          labelFormatter={(value) => {
            const date = new Date(String(value));
            return labelFormatter ? labelFormatter(String(value)) : date.toLocaleString();
          }}
        />
        <Area
          type="monotone"
          dataKey="count"
          stroke={color}
          strokeWidth={2}
          fill={`url(#${gradientId})`}
          dot={false}
          activeDot={{ r: 3.5, strokeWidth: 0 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function SeverityDonut({
  data,
  height = 190,
  centerLabel,
  centerValue,
}: {
  data: { severity: string; count: number }[];
  height?: number;
  centerLabel?: string;
  centerValue?: number | string;
}) {
  const filtered = data.filter((entry) => entry.count > 0);
  const total = data.reduce((sum, entry) => sum + entry.count, 0);
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={filtered.length ? filtered : [{ severity: "empty", count: 1 }]}
            dataKey="count"
            nameKey="severity"
            innerRadius="66%"
            outerRadius="90%"
            paddingAngle={filtered.length > 1 ? 2 : 0}
            strokeWidth={0}
          >
            {(filtered.length ? filtered : [{ severity: "empty", count: 1 }]).map((entry) => (
              <Cell
                key={entry.severity}
                fill={entry.severity === "empty" ? "var(--surface-muted)" : severityStyle(entry.severity).hex}
              />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold text-text tabular">
          {centerValue ?? formatNumber(total)}
        </span>
        <span className="text-[10px] uppercase tracking-wide text-text-subtle">
          {centerLabel ?? "total"}
        </span>
      </div>
    </div>
  );
}

export function BarsChart({
  data,
  height = 200,
  color = "var(--brand-gold)",
  xKey = "name",
  yKey = "count",
}: {
  data: Record<string, unknown>[];
  height?: number;
  color?: string;
  xKey?: string;
  yKey?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 6, right: 6, left: -24, bottom: 0 }} barCategoryGap="28%">
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey={xKey} tick={axisStyle} tickLine={false} axisLine={{ stroke: "var(--border)" }} interval={0} />
        <YAxis tick={axisStyle} tickLine={false} axisLine={false} allowDecimals={false} width={34} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--surface-hover)" }} />
        <Bar dataKey={yKey} fill={color} radius={[4, 4, 0, 0]} maxBarSize={38} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function BarList({
  items,
  emptyLabel = "—",
  tone = "bg-brand-gold",
}: {
  items: { name: string; count: number }[];
  emptyLabel?: string;
  tone?: string;
}) {
  const max = Math.max(1, ...items.map((item) => item.count));
  if (items.length === 0) return <p className="py-6 text-center text-xs text-text-subtle">{emptyLabel}</p>;
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item.name}>
          <div className="mb-1 flex items-center justify-between gap-2 text-xs">
            <span className="truncate text-text-muted">{item.name}</span>
            <span className="font-medium text-text tabular">{item.count}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
            <div
              className={cn("h-full rounded-full", tone)}
              style={{ width: `${(item.count / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
