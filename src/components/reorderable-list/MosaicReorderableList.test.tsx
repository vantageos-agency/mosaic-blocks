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
