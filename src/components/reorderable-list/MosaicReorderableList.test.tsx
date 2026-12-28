/**
 * MosaicReorderableList — behaviour contract (D2 reorder + D4 virtualization).
 *
 * The labels are test fixtures supplied by the host, exactly as a real host supplies
 * them: the library ships no words of its own.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  MosaicReorderableList,
  type MosaicReorderableListProps,
  type ReorderableItem,
  type ReorderableListLabels,
} from "../../index.js";
import { pointerDropIndex } from "./reorderable-list.primitive.js";

afterEach(cleanup);

const LABELS: ReorderableListLabels = {
  list: "Tâches (test)",
  listRoleDescription: "liste triable (test)",
  itemRoleDescription: "élément triable (test)",
  instructions: "Espace pour saisir (test)",
  message: (m) => `${m.type}:${m.label}:${m.position}/${m.total}`,
};

const ITEMS: ReorderableItem[] = [
  { id: "a", label: "Alpha" },
  { id: "b", label: "Bravo" },
  { id: "c", label: "Charlie" },
];

function monter(props: Partial<MosaicReorderableListProps> = {}) {
  const onReorder = vi.fn();
  const rendu = render(
    <MosaicReorderableList items={ITEMS} onReorder={onReorder} labels={LABELS} {...props} />,
  );
  return { onReorder, ...rendu };
}

/**
 * jsdom lays nothing out and cannot scroll: gives every element a real size and lets
 * `scrollTo` move `scrollTop`, so the virtualizer computes the window as a browser would.
 */
function layOut(viewport: number) {
  for (const prop of ["clientHeight", "offsetHeight"] as const) {
    Object.defineProperty(HTMLElement.prototype, prop, { configurable: true, value: viewport });
  }
  HTMLElement.prototype.getBoundingClientRect = function rect() {
    return {
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 200,
      bottom: viewport,
      width: 200,
      height: viewport,
      toJSON() {},
    };
  };
  Element.prototype.scrollTo = function scrollTo(this: Element, arg?: ScrollToOptions | number) {
    const top = typeof arg === "object" ? (arg.top ?? 0) : 0;
    Object.defineProperty(this, "scrollTop", { configurable: true, writable: true, value: top });
    this.dispatchEvent(new Event("scroll"));
  } as Element["scrollTo"];
}

function ids(): string[] {
  return screen.getAllByRole("option").map((o) => o.getAttribute("data-id") ?? "");
}

describe("MosaicReorderableList — structure and a11y (D2)", () => {
  it("renders a labelled listbox of options in the given order, with the host's role descriptions", () => {
    monter();
    const list = screen.getByRole("listbox", { name: LABELS.list });
    expect(list.getAttribute("aria-roledescription")).toBe(LABELS.listRoleDescription);
    expect(ids()).toEqual(["a", "b", "c"]);
    for (const option of screen.getAllByRole("option")) {
      expect(option.getAttribute("aria-roledescription")).toBe(LABELS.itemRoleDescription);
    }
  });

  it("gives the list one Tab stop (roving focus): exactly one option has tabindex 0", () => {
    monter();
    const stops = screen.getAllByRole("option").filter((o) => o.getAttribute("tabindex") === "0");
    expect(stops).toHaveLength(1);
  });

  it("points every option at the host's keyboard instructions", () => {
    monter();
    const option = screen.getAllByRole("option")[0] as HTMLElement;
    const described = option.getAttribute("aria-describedby");
    expect(described).toBeTruthy();
    expect(document.getElementById(described as string)?.textContent).toBe(LABELS.instructions);
  });
});

describe("MosaicReorderableList — keyboard reorder (D2)", () => {
  it("Space picks up, ArrowDown moves, Space drops: onReorder receives the ordered ids once", () => {
    const { onReorder } = monter();
    const first = screen.getAllByRole("option")[0] as HTMLElement;
    first.focus();
    fireEvent.keyDown(first, { key: " " });
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(onReorder).not.toHaveBeenCalled(); // draft only until the drop
    fireEvent.keyDown(first, { key: " " });
    expect(onReorder).toHaveBeenCalledTimes(1);
    expect(onReorder).toHaveBeenCalledWith(["b", "a", "c"]);
  });

  it("Escape puts the item back: onReorder is never called", () => {
    const { onReorder } = monter();
    const first = screen.getAllByRole("option")[0] as HTMLElement;
    first.focus();
    fireEvent.keyDown(first, { key: " " });
    fireEvent.keyDown(first, { key: "ArrowDown" });
    fireEvent.keyDown(first, { key: "Escape" });
    expect(onReorder).not.toHaveBeenCalled();
    expect(ids()).toEqual(["a", "b", "c"]);
  });

  it("End moves the picked-up item to the end", () => {
    const { onReorder } = monter();
    const first = screen.getAllByRole("option")[0] as HTMLElement;
    first.focus();
    fireEvent.keyDown(first, { key: "Enter" });
    fireEvent.keyDown(first, { key: "End" });
    fireEvent.keyDown(first, { key: "Enter" });
    expect(onReorder).toHaveBeenCalledWith(["b", "c", "a"]);
  });

  it("shows the draft order while the item is held, before any commit", () => {
    monter();
    const first = screen.getAllByRole("option")[0] as HTMLElement;
    first.focus();
    fireEvent.keyDown(first, { key: " " });
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(ids()).toEqual(["b", "a", "c"]);
  });

  it("without a pick-up, arrows only move focus (roving), nothing is reordered", () => {
    const { onReorder } = monter();
    const first = screen.getAllByRole("option")[0] as HTMLElement;
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getAllByRole("option")[1]);
    expect(onReorder).not.toHaveBeenCalled();
  });

  it("announces each step through the host's message function", async () => {
    monter();
    const first = screen.getAllByRole("option")[0] as HTMLElement;
    first.focus();
    fireEvent.keyDown(first, { key: " " });
    // The SDK's live region writes the text after a short debounce.
    await waitFor(() => {
      const region = document.querySelector('[role="alert"][data-ui-sdk-announcer]');
      expect(region?.textContent).toBe("grab:Alpha:1/3");
    });
  });
});

describe("MosaicReorderableList — pointer drag (D2)", () => {
  // jsdom lays nothing out: give each option a 40px band so a drag has middles to pass.
  beforeAll(() => {
    HTMLElement.prototype.getBoundingClientRect = function rect(this: HTMLElement) {
      const index = Array.from(this.parentElement?.children ?? []).indexOf(this);
      const top = Math.max(index, 0) * 40;
      return {
        x: 0,
        y: top,
        left: 0,
        top,
        right: 200,
        bottom: top + 40,
        width: 200,
        height: 40,
        toJSON() {},
      };
    };
  });

  it("dragging the first item past the second's middle emits the new order on release", async () => {
    const { onReorder } = monter();
    const first = screen.getAllByRole("option")[0] as HTMLElement;
    const down = { clientX: 10, clientY: 10, button: 0, buttons: 1, pointerId: 1, isPrimary: true };
    act(() => {
      fireEvent.pointerDown(first, down);
    });
    act(() => {
      fireEvent.pointerMove(document, { ...down, clientY: 70 });
    });
    // The SDK coalesces moves into one animation frame.
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    });
    expect(onReorder).not.toHaveBeenCalled(); // a draft until release
    act(() => {
      fireEvent.pointerUp(document, { ...down, clientY: 70, buttons: 0 });
    });
    expect(onReorder).toHaveBeenCalledTimes(1);
    expect(onReorder).toHaveBeenCalledWith(["b", "a", "c"]);
  });
});

describe("MosaicReorderableList — virtualization (D4)", () => {
  const MANY: ReorderableItem[] = Array.from({ length: 2000 }, (_, i) => ({
    id: `r${i}`,
    label: `Ligne ${i}`,
  }));
  const VIEWPORT = 400;
  const ROW = 40;

  // jsdom reports every element at 0x0: the scroller needs a real size or no row is "visible".
  beforeAll(() => {
    for (const prop of ["clientHeight", "offsetHeight"] as const) {
      Object.defineProperty(HTMLElement.prototype, prop, { configurable: true, value: VIEWPORT });
    }
    HTMLElement.prototype.getBoundingClientRect = function rect() {
      return {
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 200,
        bottom: VIEWPORT,
        width: 200,
        height: VIEWPORT,
        toJSON() {},
      };
    };
  });

  it("renders only the visible rows (plus overscan) of 2000 when the threshold is crossed", () => {
    monter({
      items: MANY,
      virtualize: { threshold: 100, rowHeight: ROW, viewportHeight: VIEWPORT },
    });
    const rendered = screen.getAllByRole("option").length;
    expect(rendered).toBeGreaterThan(0);
    expect(rendered).toBeLessThan(100);
    expect(rendered).toBeLessThan(MANY.length / 10);
  });

  it("keeps aria-setsize / aria-posinset true to the FULL list on rendered rows", () => {
    monter({
      items: MANY,
      virtualize: { threshold: 100, rowHeight: ROW, viewportHeight: VIEWPORT },
    });
    const first = screen.getAllByRole("option")[0] as HTMLElement;
    expect(first.getAttribute("aria-setsize")).toBe(String(MANY.length));
    expect(first.getAttribute("aria-posinset")).toBe("1");
  });

  it("renders every row when the list is at or under the threshold", () => {
    monter({
      items: MANY.slice(0, 100),
      virtualize: { threshold: 100, rowHeight: ROW, viewportHeight: VIEWPORT },
    });
    expect(screen.getAllByRole("option")).toHaveLength(100);
  });

  it("renders every row when no virtualize prop is given", () => {
    monter({ items: MANY.slice(0, 300) });
    expect(screen.getAllByRole("option")).toHaveLength(300);
  });
});

describe("MosaicReorderableList — keyboard typeahead (getTypeaheadLabel)", () => {
  const NAMED: ReorderableItem[] = [
    { id: "a", label: "Alpha" },
    { id: "b", label: "Bravo" },
    { id: "c", label: "Beta" },
    { id: "d", label: "Charlie" },
    { id: "e", label: "Delta" },
  ];
  const typeaheadLabel = (item: ReorderableItem) => item.label;

  function option(id: string): HTMLElement {
    return document.querySelector(`[role="option"][data-id="${id}"]`) as HTMLElement;
  }

  function type(text: string) {
    for (const key of text) {
      fireEvent.keyDown(document.activeElement as HTMLElement, { key });
    }
  }

  it("typing a prefix moves focus to the matching row (case-insensitive)", () => {
    monter({ items: NAMED, getTypeaheadLabel: typeaheadLabel });
    option("a").focus();
    type("CH");
    expect(document.activeElement).toBe(option("d"));
  });

  it("a prefix with no match keeps focus where it is", () => {
    monter({ items: NAMED, getTypeaheadLabel: typeaheadLabel });
    option("b").focus();
    type("z");
    expect(document.activeElement).toBe(option("b"));
  });

  it("searches past the end and wraps around to the top", () => {
    monter({ items: NAMED, getTypeaheadLabel: typeaheadLabel });
    option("d").focus();
    type("a");
    expect(document.activeElement).toBe(option("a"));
  });

  it("repeating the same letter cycles through the rows that start with it", () => {
    monter({ items: NAMED, getTypeaheadLabel: typeaheadLabel });
    option("a").focus();
    type("b");
    expect(document.activeElement).toBe(option("b"));
    type("b");
    expect(document.activeElement).toBe(option("c"));
    type("b");
    expect(document.activeElement).toBe(option("b"));
  });

  it("while an item is grabbed, letters neither move focus nor reorder; arrows and Space still work", () => {
    const { onReorder } = monter({ items: NAMED, getTypeaheadLabel: typeaheadLabel });
    const first = option("a");
    first.focus();
    fireEvent.keyDown(first, { key: " " });
    type("d");
    expect(document.activeElement).toBe(first);
    expect(ids()).toEqual(["a", "b", "c", "d", "e"]);
    fireEvent.keyDown(first, { key: "ArrowDown" });
    fireEvent.keyDown(first, { key: " " });
    expect(onReorder).toHaveBeenCalledTimes(1);
    expect(onReorder).toHaveBeenCalledWith(["b", "a", "c", "d", "e"]);
  });

  it("Enter still grabs and drops with the prop set", () => {
    const { onReorder } = monter({ items: NAMED, getTypeaheadLabel: typeaheadLabel });
    const first = option("a");
    first.focus();
    fireEvent.keyDown(first, { key: "Enter" });
    fireEvent.keyDown(first, { key: "End" });
    fireEvent.keyDown(first, { key: "Enter" });
    expect(onReorder).toHaveBeenCalledWith(["b", "c", "d", "e", "a"]);
  });

  it("without getTypeaheadLabel, letters do nothing", () => {
    const { onReorder } = monter({ items: NAMED });
    option("a").focus();
    type("d");
    expect(document.activeElement).toBe(option("a"));
    expect(onReorder).not.toHaveBeenCalled();
  });

  describe("with virtualize", () => {
    const VIEWPORT = 400;
    const ROW = 40;
    const TARGET = 450;
    const MANY: ReorderableItem[] = Array.from({ length: 600 }, (_, i) => ({
      id: `r${i}`,
      label: i === TARGET ? "Zulu target" : `Ligne ${i}`,
    }));

    beforeAll(() => layOut(VIEWPORT));

    it("reaches a row far below the window: scrolls it in, then focuses it", async () => {
      monter({
        items: MANY,
        getTypeaheadLabel: typeaheadLabel,
        virtualize: { threshold: 100, rowHeight: ROW, viewportHeight: VIEWPORT },
      });
      expect(option(`r${TARGET}`)).toBeNull(); // not mounted before the search
      const first = option("r0");
      first.focus();
      act(() => {
        fireEvent.keyDown(first, { key: "z" });
      });
      await waitFor(() => {
        expect(document.activeElement).toBe(option(`r${TARGET}`));
      });
      // Scrolled in, not only mounted: the row's place is inside the viewport.
      const { scrollTop } = screen.getByRole("listbox");
      expect(scrollTop).toBeLessThanOrEqual(TARGET * ROW);
      expect(scrollTop + VIEWPORT).toBeGreaterThanOrEqual((TARGET + 1) * ROW);
      expect(screen.getAllByRole("option").length).toBeLessThan(100);
    });
  });
});

describe("MosaicReorderableList — grabbed row under virtualize", () => {
  const VIEWPORT = 400;
  const ROW = 40;
  const MANY: ReorderableItem[] = Array.from({ length: 1000 }, (_, i) => ({
    id: `r${i}`,
    label: `Ligne ${i}`,
  }));
  const WINDOWED = { threshold: 100, rowHeight: ROW, viewportHeight: VIEWPORT };

  beforeAll(() => layOut(VIEWPORT));

  function row(id: string): HTMLElement | null {
    return document.querySelector(`[role="option"][data-id="${id}"]`);
  }

  for (const [name, keys, expected] of [
    ["End", ["End"], (order: string[]) => order.indexOf("r0") === 999],
    ["30 ArrowDown", Array(30).fill("ArrowDown"), (order: string[]) => order.indexOf("r0") === 30],
  ] as const) {
    it(`${name}: the grabbed row stays mounted and focused, and the drop fires onReorder`, () => {
      const { onReorder } = monter({ items: MANY, virtualize: WINDOWED });
      const grabbed = row("r0") as HTMLElement;
      grabbed.focus();
      fireEvent.keyDown(grabbed, { key: " " });
      for (const key of keys) {
        fireEvent.keyDown(document.activeElement as HTMLElement, { key });
        const { scrollTop } = screen.getByRole("listbox");
        const top = (Number(row("r0")?.getAttribute("aria-posinset")) - 1) * ROW;
        expect(scrollTop).toBeLessThanOrEqual(top); // in view after each move
        expect(scrollTop + VIEWPORT).toBeGreaterThanOrEqual(top + ROW);
      }
      expect(row("r0")).not.toBeNull();
      expect(document.activeElement).toBe(row("r0"));
      expect(screen.getAllByRole("option").length).toBeLessThan(100);
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: " " });
      expect(onReorder).toHaveBeenCalledTimes(1);
      const order = onReorder.mock.calls[0]?.[0] as string[];
      expect(order).toHaveLength(1000);
      expect(expected(order)).toBe(true);
    });
  }

  it("a row dragged by pointer stays mounted when the list scrolls away from it, without focus on it", async () => {
    monter({ items: MANY, virtualize: WINDOWED });
    const down = { clientX: 10, clientY: 10, button: 0, buttons: 1, pointerId: 1, isPrimary: true };
    act(() => {
      fireEvent.pointerDown(row("r1") as HTMLElement, down);
    });
    act(() => {
      fireEvent.pointerMove(document, { ...down, clientY: 30 });
    });
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    });
    expect(row("r1")?.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(document.body);
    act(() => screen.getByRole("listbox").scrollTo({ top: 8000 }));
    expect(row("r2")).toBeNull(); // the window did move away
    expect(row("r1")).not.toBeNull();
    act(() => {
      fireEvent.pointerUp(document, { ...down, clientY: 30, buttons: 0 });
    });
  });

  it("the focused row stays mounted and keeps focus when the list scrolls away from it", () => {
    monter({ items: MANY, virtualize: WINDOWED });
    act(() => (row("r1") as HTMLElement).focus());
    act(() => screen.getByRole("listbox").scrollTo({ top: 8000 }));
    expect(row("r2")).toBeNull(); // the window did move away
    expect(row("r1")).not.toBeNull();
    expect(document.activeElement).toBe(row("r1"));
  });
});

describe("MosaicReorderableList — a field inside a row", () => {
  it.each(["b", " ", "Enter", "ArrowDown", "End"])(
    "the key %j typed in the field stays there: no focus move, no pick-up",
    (key) => {
      const { onReorder } = monter({
        getTypeaheadLabel: (item) => item.label,
        renderItem: (item) => <input aria-label={item.label} />,
      });
      const field = screen.getByLabelText("Alpha");
      field.focus();
      expect(fireEvent.keyDown(field, { key })).toBe(true); // not prevented: the field receives it
      expect(document.activeElement).toBe(field);
      expect(document.querySelector('[aria-selected="true"]')).toBeNull();
      expect(onReorder).not.toHaveBeenCalled();
    },
  );
});

describe("pointerDropIndex — from a count of mounted rows to an index in the whole order", () => {
  const rest = Array.from({ length: 20 }, (_, i) => `r${i}`);
  const drop = (mounted: number[], passed: number, pinned: string | null = null) =>
    pointerDropIndex(rest, (key) => mounted.includes(Number(key.slice(1))), passed, pinned);

  it("is the count itself when every row is mounted", () => {
    const all = rest.map((_, i) => i);
    for (let passed = 0; passed <= rest.length; passed++) expect(drop(all, passed)).toBe(passed);
  });

  it("counts from the first row of the window", () => {
    expect([0, 1, 2, 3].map((passed) => drop([8, 9, 10], passed))).toEqual([8, 9, 10, 11]);
  });

  it("stays next to the window when the row holding the Tab stop is mounted far from it", () => {
    expect(drop([0, 8, 9, 10], 1, "r0")).toBe(8); // above the window
    expect(drop([8, 9, 10, 19], 3, "r19")).toBe(11); // below it
  });

  it("with no other row mounted, is the top", () => {
    expect(drop([], 0)).toBe(0);
  });
});
