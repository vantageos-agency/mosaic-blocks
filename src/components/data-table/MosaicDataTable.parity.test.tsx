/**
 * MosaicDataTable — stacked phone mode (task k171ghv4fvzxxt46yqp7h1j0th8m1xmh, D2).
 */

import { render, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MosaicDataTable } from "./MosaicDataTable.js";

interface Row {
  id: string;
  name: string;
  count: number;
}

const columns = [
  { key: "name", header: "Name" },
  { key: "count", header: "Count", align: "right" as const },
];
const rows: Row[] = [
  { id: "r1", name: "Alpha", count: 3 },
  { id: "r2", name: "Beta", count: 1 },
];

describe("MosaicDataTable stackedBelow", () => {
  it("labels every cell with its column header", () => {
    const { container } = render(
      <MosaicDataTable<Row>
        columns={columns}
        rows={rows}
        getRowKey={(r) => r.id}
        emptyMessage="Empty"
        stackedBelow="md"
      />,
    );
    const firstRow = container.querySelector<HTMLElement>('[data-slot="data-table-row"]');
    expect(firstRow).not.toBeNull();
    const labels = (firstRow as HTMLElement).querySelectorAll(
      '[data-slot="data-table-cell-label"]',
    );
    expect(Array.from(labels, (l) => l.textContent)).toEqual(["Name", "Count"]);
    expect(within(firstRow as HTMLElement).getByText("Alpha")).toBeTruthy();
  });

  it("renders rows as cards under the breakpoint, through breakpoint-prefixed classes", () => {
    const { container } = render(
      <MosaicDataTable<Row> columns={columns} rows={rows} emptyMessage="Empty" stackedBelow="md" />,
    );
    const table = container.querySelector('[data-slot="data-table"]') as HTMLElement;
    expect(table.getAttribute("data-stacked-below")).toBe("md");
    expect(table.className).toContain("max-md:block");
    const head = container.querySelector('[data-slot="data-table-header"]') as HTMLElement;
    expect(head.className).toContain("max-md:hidden");
    const row = container.querySelector('[data-slot="data-table-row"]') as HTMLElement;
    expect(row.className).toContain("max-md:rounded-xl");
    const label = container.querySelector('[data-slot="data-table-cell-label"]') as HTMLElement;
    expect(label.className).toContain("md:hidden");
  });

  it("follows the breakpoint it is given", () => {
    const { container } = render(
      <MosaicDataTable<Row> columns={columns} rows={rows} emptyMessage="Empty" stackedBelow="sm" />,
    );
    const table = container.querySelector('[data-slot="data-table"]') as HTMLElement;
    expect(table.className).toContain("max-sm:block");
    expect(table.className).not.toContain("max-md:block");
  });

  it("without stackedBelow, no cell carries a label", () => {
    const { container } = render(
      <MosaicDataTable<Row> columns={columns} rows={rows} emptyMessage="Empty" />,
    );
    expect(container.querySelector('[data-slot="data-table-cell-label"]')).toBeNull();
  });
});
