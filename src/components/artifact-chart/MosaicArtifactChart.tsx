/**
 * MosaicArtifactChart — dumb, contract-agnostic chart artifact renderer
 *
 * Renders a normalized chart artifact payload with Recharts (already the
 * charting library mosaic-blocks standardizes on). Owns no knowledge of its
 * runtime source (@ai-sdk-tools/artifacts vs the MCP Apps ui:// bridge); it
 * consumes the same `data` shape either source normalizes to.
 *
 * Read-only presentation. Ported from any-debate-ai's ChartArtifact,
 * stripped of the type-switcher/refresh/download toolbar to keep this a
 * pure render component, per the C1 adapter contract.
 *
 * `recharts` is a genuinely OPTIONAL peer dependency (see package.json
 * peerDependenciesMeta) — only hosts rendering chart artifacts need it.
 * mosaic-blocks does not bundle it: this component follows the repo's
 * canonical optional-peer pattern (dependency injection, see
 * MosaicUserButton/MosaicMultiTenantProvider) instead of a static top-level
 * `import ... from "recharts"`, which would make recharts a hard runtime
 * requirement and contradict the "optional" contract — a caller without
 * recharts installed would crash at module-resolution time. Only
 * `import type` is used below: type-only imports are erased at build time,
 * so no runtime dependency on recharts exists in the published bundle.
 * Callers that DO want charts pass the recharts primitives via the
 * `recharts` prop; callers that don't render `labels.unavailableMessage`.
 *
 * data-slot="artifact-chart" on the root.
 *
 * i18n: zero hardcoded user-facing strings — every label is a required
 * prop (mosaic-blocks doctrine, see src/__tests__/i18n-no-hardcoded-literals.test.ts).
 */

import type * as React from "react";
import type {
  BarChart as BarChartType,
  Bar as BarType,
  CartesianGrid as CartesianGridType,
  Cell as CellType,
  Legend as LegendType,
  LineChart as LineChartType,
  Line as LineType,
  PieChart as PieChartType,
  Pie as PieType,
  ResponsiveContainer as ResponsiveContainerType,
  Tooltip as TooltipType,
  XAxis as XAxisType,
  YAxis as YAxisType,
} from "recharts";

// ── Utility ───────────────────────────────────────────────────────────────────

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

// No hex fallbacks on purpose: --color-chart-N is declared by src/styles.css
// from the tokens package (light + dark sets). A hardcoded fallback would win
// silently whenever that declaration went missing and paint the same colours in
// both themes — the defect this replaced. A host that skips styles.css sees the
// missing series at once instead of a plausible-looking wrong palette.
const CHART_COLORS = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
];

// ── Data shape ────────────────────────────────────────────────────────────────

export type MosaicArtifactChartType = "bar" | "line" | "pie";

export interface MosaicArtifactChartConfig {
  xAxis?: string;
  colors?: string[];
  /**
   * Show a legend. Recharts' legend on the bar/line/pie charts; in the
   * `layout: "horizontal"` bar chart, a dot legend (coloured dot + series name)
   * above the rows.
   */
  legend?: boolean;
  grid?: boolean;
  /**
   * Bar charts only. `"horizontal"` draws one row per category (category value
   * at the left, bars growing to the right) instead of the default vertical
   * columns. The rows are content-sized and render without the `recharts` peer.
   * Omitted: the default vertical bar chart, unchanged.
   */
  layout?: "horizontal";
  /**
   * Bar charts only. Stack the series of a category into one bar: one segment
   * per series, each sized by its value. Horizontal layout: the bars are scaled
   * against the largest row total. Vertical layout: every `Bar` shares one
   * recharts `stackId`. Omitted: one bar per series.
   */
  stacked?: boolean;
  /**
   * Horizontal bar layout only. Show each row's total (the sum of its series
   * values) at the end of the row, formatted by `labels.totalLabel` when given.
   */
  totals?: boolean;
}

export interface MosaicArtifactChartData {
  title: string;
  type: MosaicArtifactChartType;
  data: Record<string, unknown>[];
  config?: MosaicArtifactChartConfig;
  metadata?: {
    dataSource?: string;
    description?: string;
  };
}

export interface MosaicArtifactChartLabels {
  /** Formats the chart-type badge, e.g. (type) => `${type} Chart`. */
  typeBadgeLabel: (type: MosaicArtifactChartType) => string;
  /** Formats the point-count badge, e.g. (n) => `${n} points`. */
  pointsLabel: (count: number) => string;
  /** Shown when `data.type` is not one of bar/line/pie. */
  unsupportedTypeMessage: (type: string) => string;
  /** Shown when the `recharts` prop is not supplied (optional peer absent). */
  unavailableMessage: string;
  /**
   * Formats a row total when `config.totals` is set, e.g. (n) => `${n} bookings`.
   * Omitted: the number itself.
   */
  totalLabel?: (total: number) => string;
}

/**
 * Recharts primitives injected by the caller. Optional peer dependency —
 * omit entirely when the host app does not render charts; the component
 * then renders `labels.unavailableMessage` instead of crashing.
 *
 * @example
 * import * as Recharts from "recharts"
 * <MosaicArtifactChart data={data} labels={labels} recharts={Recharts} />
 */
export interface MosaicArtifactChartRecharts {
  BarChart: typeof BarChartType;
  Bar: typeof BarType;
  LineChart: typeof LineChartType;
  Line: typeof LineType;
  PieChart: typeof PieChartType;
  Pie: typeof PieType;
  Cell: typeof CellType;
  XAxis: typeof XAxisType;
  YAxis: typeof YAxisType;
  CartesianGrid: typeof CartesianGridType;
  Tooltip: typeof TooltipType;
  Legend: typeof LegendType;
  ResponsiveContainer: typeof ResponsiveContainerType;
}

export interface MosaicArtifactChartProps {
  data: MosaicArtifactChartData;
  labels: MosaicArtifactChartLabels;
  /** recharts primitives — omit when the optional recharts peer is absent. */
  recharts?: MosaicArtifactChartRecharts;
  /** Hide the header (title, chart-type badge and point-count badge). */
  hideHeader?: boolean;
  /**
   * Height of the chart area in pixels. The bar/line/pie charts size
   * themselves at 100% of that area, which only resolves when the area has a
   * definite height: inside a parent with no fixed height, pass `height`.
   * Omitted: the area fills the root (`flex-1`, at least 16rem), unchanged.
   * The `layout: "horizontal"` bar chart is content-sized and needs no height.
   */
  height?: number;
  className?: string;
  ref?: React.Ref<HTMLDivElement>;
}

// ── Render helpers ────────────────────────────────────────────────────────────

function seriesKeys(rows: Record<string, unknown>[], xAxisKey: string): string[] {
  return Object.keys(rows[0] ?? {}).filter((key) => key !== xAxisKey);
}

/** A series value as a non-negative number; anything else counts as 0. */
function toAmount(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function percent(value: number, scale: number): string {
  return `${scale > 0 ? (value / scale) * 100 : 0}%`;
}

/**
 * Horizontal bar layout: plain markup, one row per category. Content-sized, so
 * it renders with a usable height in any parent and without the recharts peer.
 */
function renderHorizontal(
  data: MosaicArtifactChartData,
  labels: MosaicArtifactChartLabels,
): React.ReactNode {
  const xAxisKey = data.config?.xAxis ?? Object.keys(data.data[0] ?? {})[0] ?? "";
  const colors = data.config?.colors ?? CHART_COLORS;
  const keys = seriesKeys(data.data, xAxisKey);
  const stacked = data.config?.stacked === true;
  const showTotals = data.config?.totals === true;
  const colorOf = (index: number) => colors[index % colors.length];

  const rows = data.data.map((row, index) => {
    const values = keys.map((key) => toAmount(row[key]));
    return {
      key: `${String(row[xAxisKey])}-${index}`,
      category: String(row[xAxisKey] ?? ""),
      values,
      total: values.reduce((sum, v) => sum + v, 0),
    };
  });
  const scale = stacked
    ? Math.max(0, ...rows.map((r) => r.total))
    : Math.max(0, ...rows.flatMap((r) => r.values));

  return (
    <div data-slot="artifact-chart-horizontal" className="flex flex-col gap-3">
      {data.config?.legend && (
        <ul
          data-slot="artifact-chart-legend"
          className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"
        >
          {keys.map((key, index) => (
            <li
              key={key}
              data-slot="artifact-chart-legend-item"
              className="flex items-center gap-1.5"
            >
              <span
                aria-hidden="true"
                data-slot="artifact-chart-legend-dot"
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: colorOf(index) }}
              />
              {key}
            </li>
          ))}
        </ul>
      )}
      <ul
        data-slot="artifact-chart-rows"
        className={cn(
          "grid items-center gap-x-4 gap-y-2 text-sm",
          showTotals ? "grid-cols-[auto_minmax(0,1fr)_auto]" : "grid-cols-[auto_minmax(0,1fr)]",
        )}
      >
        {rows.map((row) => (
          <li
            key={row.key}
            data-slot="artifact-chart-row"
            className={cn(
              "grid grid-cols-subgrid items-center",
              showTotals ? "col-span-3" : "col-span-2",
            )}
          >
            <span data-slot="artifact-chart-row-label" className="text-muted-foreground">
              {row.category}
            </span>
            {stacked ? (
              <div className="min-w-0">
                <div
                  data-slot="artifact-chart-bar"
                  className="flex h-4 gap-0.5"
                  style={{ width: percent(row.total, scale) }}
                >
                  {keys.map((key, index) =>
                    row.values[index] ? (
                      <span
                        key={key}
                        data-slot="artifact-chart-segment"
                        data-series={key}
                        data-value={row.values[index]}
                        className="h-full min-w-0 rounded-sm"
                        style={{
                          flexGrow: row.values[index],
                          flexBasis: 0,
                          backgroundColor: colorOf(index),
                        }}
                      />
                    ) : null,
                  )}
                </div>
              </div>
            ) : (
              <div className="flex min-w-0 flex-col gap-0.5">
                {keys.map((key, index) => (
                  <span
                    key={key}
                    data-slot="artifact-chart-bar"
                    data-series={key}
                    data-value={row.values[index]}
                    className="h-2 rounded-sm"
                    style={{
                      width: percent(row.values[index] ?? 0, scale),
                      backgroundColor: colorOf(index),
                    }}
                  />
                ))}
              </div>
            )}
            {showTotals && (
              <span
                data-slot="artifact-chart-row-total"
                className="text-right font-medium tabular-nums"
              >
                {labels.totalLabel ? labels.totalLabel(row.total) : row.total}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function renderChart(
  data: MosaicArtifactChartData,
  labels: MosaicArtifactChartLabels,
  recharts: MosaicArtifactChartRecharts,
): React.ReactNode {
  const {
    BarChart,
    Bar,
    LineChart,
    Line,
    PieChart,
    Pie,
    Cell,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
  } = recharts;
  const xAxisKey = data.config?.xAxis ?? Object.keys(data.data[0] ?? {})[0] ?? "";
  const colors = data.config?.colors ?? CHART_COLORS;

  if (data.type === "bar") {
    const stack = data.config?.stacked ? { stackId: "stack" } : {};
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data.data} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
          {data.config?.grid && <CartesianGrid strokeDasharray="3 3" />}
          <XAxis dataKey={xAxisKey} />
          <YAxis />
          <Tooltip />
          {data.config?.legend && <Legend />}
          {seriesKeys(data.data, xAxisKey).map((key, index) => (
            <Bar key={key} dataKey={key} fill={colors[index % colors.length]} {...stack} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    );
  }

  if (data.type === "line") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data.data} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
          {data.config?.grid && <CartesianGrid strokeDasharray="3 3" />}
          <XAxis dataKey={xAxisKey} />
          <YAxis />
          <Tooltip />
          {data.config?.legend && <Legend />}
          {seriesKeys(data.data, xAxisKey).map((key, index) => (
            <Line
              key={key}
              type="monotone"
              dataKey={key}
              stroke={colors[index % colors.length]}
              strokeWidth={2}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    );
  }

  if (data.type === "pie") {
    const nameKey = Object.keys(data.data[0] ?? {})[0] ?? "name";
    const valueKey = Object.keys(data.data[0] ?? {})[1] ?? "value";
    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data.data} cx="50%" cy="50%" outerRadius={80} dataKey={valueKey}>
            {data.data.map((entry, index) => (
              <Cell key={String(entry[nameKey] ?? index)} fill={colors[index % colors.length]} />
            ))}
          </Pie>
          <Tooltip />
          {data.config?.legend && <Legend />}
        </PieChart>
      </ResponsiveContainer>
    );
  }

  return (
    <div className="flex h-full items-center justify-center text-muted-foreground text-sm">
      {labels.unsupportedTypeMessage(data.type)}
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * MosaicArtifactChart — read-only chart artifact renderer (bar/line/pie).
 *
 * @example
 * <MosaicArtifactChart
 *   data={{ title: "Q3 revenue", type: "bar", data: [{ month: "Jul", value: 100 }] }}
 *   labels={{
 *     typeBadgeLabel: (t) => `${t} Chart`,
 *     pointsLabel: (n) => `${n} points`,
 *     unsupportedTypeMessage: (t) => `Unsupported chart type: ${t}`,
 *     unavailableMessage: "Charts unavailable",
 *   }}
 *   recharts={Recharts}
 * />
 *
 * @example Horizontal stacked bars: one row per month, one segment per series,
 * row totals at the right, dot legend above, no header.
 * <MosaicArtifactChart
 *   hideHeader
 *   data={{
 *     title: t("stats.volumeTitle"),
 *     type: "bar",
 *     data: [{ month: "Nov", Sales: 0, Syndic: 1 }, { month: "Dec", Sales: 2, Syndic: 1 }],
 *     config: { xAxis: "month", layout: "horizontal", stacked: true, totals: true, legend: true },
 *   }}
 *   labels={labels}
 * />
 */
export function MosaicArtifactChart({
  data,
  labels,
  recharts,
  hideHeader,
  height,
  className,
  ref,
}: MosaicArtifactChartProps) {
  const horizontal = data.type === "bar" && data.config?.layout === "horizontal";
  const areaClass = horizontal || height !== undefined ? "p-6" : "min-h-64 flex-1 p-6";
  return (
    <div
      ref={ref}
      data-slot="artifact-chart"
      className={cn(
        "flex h-full flex-col rounded-lg border border-border bg-background",
        className,
      )}
    >
      {!hideHeader && (
        <div className="flex items-center gap-3 border-border border-b px-4 py-3">
          <h3 className="font-medium text-base">{data.title}</h3>
          <span
            data-slot="artifact-chart-type-badge"
            className="rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground text-xs"
          >
            {labels.typeBadgeLabel(data.type)}
          </span>
          <span className="rounded-full border border-border px-2 py-0.5 text-muted-foreground text-xs">
            {labels.pointsLabel(data.data.length)}
          </span>
        </div>
      )}

      <div className={areaClass} style={height === undefined ? undefined : { height }}>
        {horizontal ? (
          renderHorizontal(data, labels)
        ) : recharts ? (
          renderChart(data, labels, recharts)
        ) : (
          <div
            data-slot="artifact-chart-unavailable"
            className="flex h-full items-center justify-center text-muted-foreground text-sm"
          >
            {labels.unavailableMessage}
          </div>
        )}
      </div>

      {(data.metadata?.dataSource || data.metadata?.description) && (
        <div className="border-border border-t px-4 py-3">
          <div className="flex items-center gap-4 text-muted-foreground text-xs">
            {data.metadata?.dataSource && <span>{data.metadata.dataSource}</span>}
            {data.metadata?.description && <span>{data.metadata.description}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

MosaicArtifactChart.displayName = "MosaicArtifactChart";
