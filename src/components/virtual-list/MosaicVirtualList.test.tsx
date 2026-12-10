/**
 * MosaicVirtualList — windowing contract (UI SDK wave 2, D2).
 *
 * Built on `createVirtualizer` from @ui-sdk/core: only the rows in view, plus the
 * SDK's overscan, are in the DOM, and scrolling the list moves that window.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MosaicVirtualList } from "./MosaicVirtualList.js";

interface Row {
  id: string;
  title: string;
}

const ROWS: Row[] = Array.from({ length: 5000 }, (_, i) => ({ id: `row-${i}`, title: `Row ${i}` }));
const VIEWPORT = 400;
const ROW = 40;

// jsdom lays nothing out: every element measures 0x0, so the scroller needs a real
// height or no row is "in view". Saved and restored so no other suite inherits it.
const saved = {
  clientHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight"),
  offsetHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight"),
};

beforeAll(() => {
  for (const prop of ["clientHeight", "offsetHeight"] as const) {
    Object.defineProperty(HTMLElement.prototype, prop, { configurable: true, value: VIEWPORT });
  }
});

afterAll(() => {
  for (const prop of ["clientHeight", "offsetHeight"] as const) {
    const descriptor = saved[prop];
    if (descriptor) Object.defineProperty(HTMLElement.prototype, prop, descriptor);
  }
});

function mount(items: readonly Row[] = ROWS) {
  return render(
    <MosaicVirtualList
      items={items}
      getKey={(row) => row.id}
      renderItem={(row) => <span>{row.title}</span>}
      rowHeight={ROW}
      height={VIEWPORT}
      aria-label="Rows"
    />,
  );
}

function mountedTitles(): string[] {
  return screen.getAllByRole("listitem").map((el) => el.textContent ?? "");
}

describe("MosaicVirtualList — windowing (D2)", () => {
  it("mounts fewer than 100 of 5000 rows", () => {
    mount();
    const mounted = screen.getAllByRole("listitem");
    expect(mounted.length).toBeGreaterThan(0);
    expect(mounted.length).toBeLessThan(100);
    expect(mountedTitles()).toContain("Row 0");
    expect(mountedTitles()).not.toContain("Row 4999");
  });

  it("keeps aria-setsize and aria-posinset true to the full list", () => {
    mount();
    const first = screen.getAllByRole("listitem")[0] as HTMLElement;
    expect(first.getAttribute("aria-setsize")).toBe("5000");
    expect(first.getAttribute("aria-posinset")).toBe("1");
  });

  it("sizes the inner box for every row, so the scrollbar covers the whole list", () => {
    mount();
    const list = screen.getByRole("list", { name: "Rows" });
    const box = list.firstElementChild as HTMLElement;
    expect(box.style.height).toBe(`${5000 * ROW}px`);
  });

  it("moves the mounted window when the list scrolls", () => {
    mount();
    const list = screen.getByRole("list", { name: "Rows" });
    Object.defineProperty(list, "scrollTop", {
      configurable: true,
      writable: true,
      value: 2500 * ROW,
    });
    act(() => {
      fireEvent.scroll(list);
    });
    const titles = mountedTitles();
    expect(titles).toContain("Row 2500");
    expect(titles).not.toContain("Row 0");
    expect(titles.length).toBeLessThan(100);
  });
});
