/**
 * MosaicArtifactChart — tests
 *
 * Coverage: renders title + type badge + point-count badge for bar/line/pie,
 * falls back to the required unsupported-type message for an unknown type,
 * data-slot anchors. Recharts' ResponsiveContainer needs real layout to
 * measure — jsdom reports 0×0, so these assert on the surrounding chrome
 * (title/badges/data-slot), not on rendered SVG geometry.
 *
 * `recharts` is an OPTIONAL peer dependency, injected via the `recharts`
 * prop (see the component docstring). Both poles this component claims to
 * support are covered here: recharts PRESENT (real `import * as Recharts
 * from "recharts"`, chart renders) and recharts ABSENT (`recharts` prop
 * omitted — no crash, `labels.unavailableMessage` renders instead).
 */

import { render, screen } from "@testing-library/react";
import type * as React from "react";
import * as Recharts from "recharts";
import { describe, expect, it } from "vitest";
import type {
  MosaicArtifactChartData,
  MosaicArtifactChartRecharts,
} from "./MosaicArtifactChart.js";
import { MosaicArtifactChart } from "./MosaicArtifactChart.js";

const labels = {
  typeBadgeLabel: (type: string) => `${type} Chart`,
  pointsLabel: (n: number) => `${n} points`,
  unsupportedTypeMessage: (type: string) => `Unsupported chart type: ${type}`,
  unavailableMessage: "Charts unavailable",
};

const barData: MosaicArtifactChartData = {
  title: "Q3 revenue",
  type: "bar",
  data: [
    { month: "Jul", value: 100 },
    { month: "Aug", value: 120 },
  ],
};

describe("MosaicArtifactChart", () => {
  it("renders title and type badge for a bar chart", () => {
    render(<MosaicArtifactChart data={barData} labels={labels} recharts={Recharts} />);
    expect(screen.getByText("Q3 revenue")).toBeTruthy();
    expect(screen.getByText("bar Chart")).toBeTruthy();
    expect(screen.getByText("2 points")).toBeTruthy();
  });

  it("sets data-slot='artifact-chart' on root", () => {
    render(<MosaicArtifactChart data={barData} labels={labels} recharts={Recharts} />);
    expect(document.querySelector("[data-slot='artifact-chart']")).toBeTruthy();
  });

  it("renders a line chart", () => {
    render(
      <MosaicArtifactChart
        data={{ ...barData, type: "line" }}
        labels={labels}
        recharts={Recharts}
      />,
    );
    expect(screen.getByText("line Chart")).toBeTruthy();
  });

  it("renders a pie chart", () => {
    render(
      <MosaicArtifactChart
        data={{ title: "Share", type: "pie", data: [{ name: "A", value: 60 }] }}
        labels={labels}
        recharts={Recharts}
      />,
    );
    expect(screen.getByText("pie Chart")).toBeTruthy();
  });

  it("shows the required unsupported-type message for an unknown type", () => {
    render(
      <MosaicArtifactChart
        data={{ title: "X", type: "scatter" as unknown as "bar", data: [] }}
        labels={labels}
        recharts={Recharts}
      />,
    );
    expect(screen.getByText("Unsupported chart type: scatter")).toBeTruthy();
  });
});

describe("MosaicArtifactChart — recharts absent (optional peer)", () => {
  it("renders labels.unavailableMessage instead of crashing when `recharts` is omitted", () => {
    render(<MosaicArtifactChart data={barData} labels={labels} />);
    expect(screen.getByText("Charts unavailable")).toBeTruthy();
    expect(document.querySelector("[data-slot='artifact-chart-unavailable']")).toBeTruthy();
  });

  it("still renders title/type-badge chrome without recharts", () => {
    render(<MosaicArtifactChart data={barData} labels={labels} />);
    expect(screen.getByText("Q3 revenue")).toBeTruthy();
    expect(screen.getByText("bar Chart")).toBeTruthy();
  });
});

// ── Default rendering is frozen ───────────────────────────────────────────────
//
// The horizontal / stacked / totals / legend / header / height options are
// opt-in. These snapshots were recorded on main 9b41e27, before any of them
// existed, and are never edited: a change to the default markup fails here.

describe("MosaicArtifactChart — default rendering unchanged", () => {
  it("bar chart with recharts present: markup identical to main 9b41e27", () => {
    const { container } = render(
      <MosaicArtifactChart data={barData} labels={labels} recharts={Recharts} />,
    );
    expect(container.innerHTML).toMatchInlineSnapshot(
      `"<div data-slot="artifact-chart" class="flex h-full flex-col rounded-lg border border-border bg-background"><div class="flex items-center gap-3 border-border border-b px-4 py-3"><h3 class="font-medium text-base">Q3 revenue</h3><span data-slot="artifact-chart-type-badge" class="rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground text-xs">bar Chart</span><span class="rounded-full border border-border px-2 py-0.5 text-muted-foreground text-xs">2 points</span></div><div class="min-h-64 flex-1 p-6"><div class="recharts-responsive-container" style="width: 100%; height: 100%; min-width: 0;"></div></div></div>"`,
    );
  });

  it("recharts absent: markup identical to main 9b41e27", () => {
    const { container } = render(<MosaicArtifactChart data={barData} labels={labels} />);
    expect(container.innerHTML).toMatchInlineSnapshot(
      `"<div data-slot="artifact-chart" class="flex h-full flex-col rounded-lg border border-border bg-background"><div class="flex items-center gap-3 border-border border-b px-4 py-3"><h3 class="font-medium text-base">Q3 revenue</h3><span data-slot="artifact-chart-type-badge" class="rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground text-xs">bar Chart</span><span class="rounded-full border border-border px-2 py-0.5 text-muted-foreground text-xs">2 points</span></div><div class="min-h-64 flex-1 p-6"><div data-slot="artifact-chart-unavailable" class="flex h-full items-center justify-center text-muted-foreground text-sm">Charts unavailable</div></div></div>"`,
    );
  });
});

// ── Horizontal stacked layout (D1–D4) ─────────────────────────────────────────

// The reference chart: one row per month, one segment per service.
const volumeData: MosaicArtifactChartData = {
  title: "Volume",
  type: "bar",
  data: [
    { month: "M1", Sales: 0, Syndic: 1, Management: 0 },
    { month: "M2", Sales: 2, Syndic: 1, Management: 2 },
  ],
  config: { xAxis: "month", layout: "horizontal", stacked: true },
};

type StubProps = { children?: React.ReactNode } & Record<string, unknown>;

/** Recharts stand-in recording the props each primitive receives. */
function rechartsStub(calls: Record<string, StubProps[]>): MosaicArtifactChartRecharts {
  const log = (name: string, p: StubProps) => {
    calls[name] = [...(calls[name] ?? []), p];
  };
  const record = (name: string) => (p: StubProps) => {
    log(name, p);
    return null;
  };
  const pass = (name: string) => (p: StubProps) => {
    log(name, p);
    return <div data-testid={name}>{p.children}</div>;
  };
  return {
    BarChart: pass("BarChart"),
    LineChart: pass("LineChart"),
    PieChart: pass("PieChart"),
    ResponsiveContainer: pass("ResponsiveContainer"),
    Pie: pass("Pie"),
    Bar: record("Bar"),
    Line: record("Line"),
    Cell: record("Cell"),
    XAxis: record("XAxis"),
    YAxis: record("YAxis"),
    CartesianGrid: record("CartesianGrid"),
    Tooltip: record("Tooltip"),
    Legend: record("Legend"),
  } as unknown as MosaicArtifactChartRecharts;
}

const rows = () => [...document.querySelectorAll<HTMLElement>("[data-slot='artifact-chart-row']")];
const segmentsOf = (row: HTMLElement) => [
  ...row.querySelectorAll<HTMLElement>("[data-slot='artifact-chart-segment']"),
];

describe("MosaicArtifactChart — D1 horizontal stacked layout", () => {
  it("renders one row per category, labelled with the category value", () => {
    render(<MosaicArtifactChart data={volumeData} labels={labels} recharts={Recharts} />);
    expect(rows()).toHaveLength(2);
    expect(
      rows().map((r) => r.querySelector("[data-slot='artifact-chart-row-label']")?.textContent),
    ).toEqual(["M1", "M2"]);
  });

  it("draws one segment per non-zero series value, in series order, grown by its value", () => {
    render(<MosaicArtifactChart data={volumeData} labels={labels} recharts={Recharts} />);
    const [m1, m2] = rows() as [HTMLElement, HTMLElement];
    expect(segmentsOf(m1).map((s) => s.dataset.series)).toEqual(["Syndic"]);
    expect(segmentsOf(m2).map((s) => s.dataset.series)).toEqual(["Sales", "Syndic", "Management"]);
    expect(segmentsOf(m2).map((s) => s.style.flexGrow)).toEqual(["2", "1", "2"]);
  });

  it("sizes each bar by its row total relative to the largest row total", () => {
    render(<MosaicArtifactChart data={volumeData} labels={labels} recharts={Recharts} />);
    const bars = rows().map(
      (r) => r.querySelector<HTMLElement>("[data-slot='artifact-chart-bar']")?.style.width,
    );
    expect(bars).toEqual(["20%", "100%"]);
  });

  it("colours each segment through the series colour mechanism (--color-chart-N by series index)", () => {
    render(<MosaicArtifactChart data={volumeData} labels={labels} recharts={Recharts} />);
    const m2 = rows()[1] as HTMLElement;
    expect(segmentsOf(m2).map((s) => s.style.backgroundColor)).toEqual([
      "var(--color-chart-1)",
      "var(--color-chart-2)",
      "var(--color-chart-3)",
    ]);
  });

  it("honours config.colors when the payload supplies them", () => {
    render(
      <MosaicArtifactChart
        data={{ ...volumeData, config: { ...volumeData.config, colors: ["var(--a)", "var(--b)"] } }}
        labels={labels}
        recharts={Recharts}
      />,
    );
    const m2 = rows()[1] as HTMLElement;
    expect(segmentsOf(m2).map((s) => s.style.backgroundColor)).toEqual([
      "var(--a)",
      "var(--b)",
      "var(--a)",
    ]);
  });

  it("renders without the optional recharts peer (the layout needs no charting library)", () => {
    render(<MosaicArtifactChart data={volumeData} labels={labels} />);
    expect(rows()).toHaveLength(2);
    expect(screen.queryByText("Charts unavailable")).toBeNull();
  });

  it("without stacked, draws one bar per series in each row, sized against the largest single value", () => {
    render(
      <MosaicArtifactChart
        data={{ ...volumeData, config: { xAxis: "month", layout: "horizontal" } }}
        labels={labels}
      />,
    );
    const m2 = rows()[1] as HTMLElement;
    const bars = [...m2.querySelectorAll<HTMLElement>("[data-slot='artifact-chart-bar']")];
    expect(bars.map((b) => b.dataset.series)).toEqual(["Sales", "Syndic", "Management"]);
    expect(bars.map((b) => b.style.width)).toEqual(["100%", "50%", "100%"]);
  });

  it("stacked on the default (vertical) bar chart gives every Bar one shared stackId", () => {
    const calls: Record<string, StubProps[]> = {};
    render(
      <MosaicArtifactChart
        data={{ ...barData, data: [{ month: "Jul", a: 1, b: 2 }], config: { stacked: true } }}
        labels={labels}
        recharts={rechartsStub(calls)}
      />,
    );
    const ids = (calls.Bar ?? []).map((p) => p.stackId);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBeTruthy();
    expect(new Set(ids).size).toBe(1);
  });

  it("without stacked, a vertical Bar carries no stackId", () => {
    const calls: Record<string, StubProps[]> = {};
    render(<MosaicArtifactChart data={barData} labels={labels} recharts={rechartsStub(calls)} />);
    expect((calls.Bar ?? []).every((p) => !("stackId" in p))).toBe(true);
  });
});

describe("MosaicArtifactChart — D2 row totals", () => {
  const totals = () =>
    [...document.querySelectorAll("[data-slot='artifact-chart-row-total']")].map(
      (t) => t.textContent,
    );

  it("config.totals shows each row's total at the end of the row", () => {
    render(
      <MosaicArtifactChart
        data={{ ...volumeData, config: { ...volumeData.config, totals: true } }}
        labels={labels}
      />,
    );
    expect(totals()).toEqual(["1", "5"]);
    const m2 = rows()[1] as HTMLElement;
    expect(m2.lastElementChild?.getAttribute("data-slot")).toBe("artifact-chart-row-total");
  });

  it("labels.totalLabel formats the total when supplied", () => {
    render(
      <MosaicArtifactChart
        data={{ ...volumeData, config: { ...volumeData.config, totals: true } }}
        labels={{ ...labels, totalLabel: (n: number) => `${n} bookings` }}
      />,
    );
    expect(totals()).toEqual(["1 bookings", "5 bookings"]);
  });

  it("no totals unless asked", () => {
    render(<MosaicArtifactChart data={volumeData} labels={labels} />);
    expect(totals()).toEqual([]);
  });
});

describe("MosaicArtifactChart — D3 dot legend and hidden header", () => {
  it("config.legend renders a dot legend above the rows, one coloured dot + series name per series", () => {
    render(
      <MosaicArtifactChart
        data={{ ...volumeData, config: { ...volumeData.config, legend: true } }}
        labels={labels}
      />,
    );
    const legend = document.querySelector<HTMLElement>("[data-slot='artifact-chart-legend']");
    expect(legend).toBeTruthy();
    const items = [
      ...(legend as HTMLElement).querySelectorAll("[data-slot='artifact-chart-legend-item']"),
    ];
    expect(items.map((i) => i.textContent)).toEqual(["Sales", "Syndic", "Management"]);
    const dots = [
      ...(legend as HTMLElement).querySelectorAll<HTMLElement>(
        "[data-slot='artifact-chart-legend-dot']",
      ),
    ];
    expect(dots.map((d) => d.style.backgroundColor)).toEqual([
      "var(--color-chart-1)",
      "var(--color-chart-2)",
      "var(--color-chart-3)",
    ]);
    // Above the rows: the legend precedes the first row in document order.
    const firstRow = rows()[0] as HTMLElement;
    expect(
      (legend as HTMLElement).compareDocumentPosition(firstRow) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("no legend unless asked", () => {
    render(<MosaicArtifactChart data={volumeData} labels={labels} />);
    expect(document.querySelector("[data-slot='artifact-chart-legend']")).toBeNull();
  });

  it("hideHeader removes the title and both badges", () => {
    render(<MosaicArtifactChart data={volumeData} labels={labels} hideHeader />);
    expect(screen.queryByText("Volume")).toBeNull();
    expect(screen.queryByText("bar Chart")).toBeNull();
    expect(screen.queryByText("2 points")).toBeNull();
    expect(document.querySelector("[data-slot='artifact-chart-type-badge']")).toBeNull();
    expect(rows()).toHaveLength(2);
  });

  it("hideHeader also applies to the default chart types", () => {
    render(<MosaicArtifactChart data={barData} labels={labels} recharts={Recharts} hideHeader />);
    expect(screen.queryByText("Q3 revenue")).toBeNull();
    expect(screen.queryByText("bar Chart")).toBeNull();
  });
});

describe("MosaicArtifactChart — D4 usable height without a fixed-height parent", () => {
  it("height gives the chart area a definite pixel height, so ResponsiveContainer's 100% resolves", () => {
    const calls: Record<string, StubProps[]> = {};
    render(
      <MosaicArtifactChart
        data={barData}
        labels={labels}
        recharts={rechartsStub(calls)}
        height={320}
      />,
    );
    const area = screen.getByTestId("ResponsiveContainer").parentElement as HTMLElement;
    expect(area.style.height).toBe("320px");
    // The min-height-only classes are dropped: a percentage height cannot resolve against them.
    expect(area.className).not.toMatch(/\bmin-h-64\b/);
    expect(area.className).not.toMatch(/\bflex-1\b/);
  });

  it("without height, the chart area keeps its default classes and no inline height", () => {
    const calls: Record<string, StubProps[]> = {};
    render(<MosaicArtifactChart data={barData} labels={labels} recharts={rechartsStub(calls)} />);
    const area = screen.getByTestId("ResponsiveContainer").parentElement as HTMLElement;
    expect(area.style.height).toBe("");
    expect(area.className).toMatch(/\bmin-h-64\b/);
  });

  it("the horizontal layout is content-sized: its area depends on no ancestor height", () => {
    render(<MosaicArtifactChart data={volumeData} labels={labels} />);
    const area = document.querySelector("[data-slot='artifact-chart-horizontal']")
      ?.parentElement as HTMLElement;
    expect(area.className).not.toMatch(/\bmin-h-64\b/);
    expect(area.className).not.toMatch(/\bflex-1\b/);
    expect(area.style.height).toBe("");
  });
});
