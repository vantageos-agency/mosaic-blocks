# hebe-artifact-chart-horizontal-stacked — `MosaicArtifactChart` gains a horizontal stacked bar layout, row totals, a dot legend, a hidden header and a sizing prop

**Version:** not bumped (a separate release PR derives the version)
**Branch:** hebe/artifact-chart-horizontal-stacked
**Task:** k179x06fmz20a6s77dzbnej9p58m0fa0

## Summary

The keys application's statistics chart (one row per month, one stacked segment per service, the row total at the right, a dot legend above, no header) could not be drawn with `MosaicArtifactChart`, and inside a parent with no fixed height its bar chart rendered empty. Every option is opt-in; the default rendering is unchanged.

## Changes

- `src/components/artifact-chart/MosaicArtifactChart.tsx`:
  - `MosaicArtifactChartConfig.layout?: "horizontal"` (bar charts): one row per category, category value at the left, bars growing right. Plain markup, content-sized, renders without the `recharts` peer.
  - `MosaicArtifactChartConfig.stacked?: boolean` (bar charts): horizontal, one segment per series grown by its value, bars scaled against the largest row total (without it, one bar per series scaled against the largest value); vertical, every recharts `Bar` shares one `stackId`.
  - `MosaicArtifactChartConfig.totals?: boolean` (horizontal): each row's total at the end of the row; `MosaicArtifactChartLabels.totalLabel?: (total: number) => string` formats it.
  - `MosaicArtifactChartConfig.legend` in the horizontal layout renders a dot legend (coloured dot + series name) above the rows.
  - `hideHeader?: boolean` hides the title and both badges, on every chart type.
  - `height?: number` gives the chart area a definite pixel height, so the bar/line/pie `ResponsiveContainer` (100%) resolves inside a parent with no fixed height.
  - Colours: `config.colors`, else `var(--color-chart-N)` by series index, as for the existing charts.
- `src/text-props.ts`: `MOSAIC_TEXT_PROPS` lists `totalLabel`.
- Tests: `src/components/artifact-chart/MosaicArtifactChart.test.tsx`, 20 new cases (D1 horizontal stacked, D2 totals, D3 legend and header, D4 height) and two frozen-markup snapshots of the default rendering recorded on main 9b41e27.
