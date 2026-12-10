/**
 * MosaicQuickActionsMenu — keyboard contract (UI SDK wave 2, D1).
 *
 * The menu's items form one roving group (`createRovingFocus`): a single Tab stop,
 * Up/Down move focus, Home/End jump to the ends, and typing a character jumps to the
 * next item whose label starts with it (`createTypeahead`). Opening the menu moves
 * focus to its first item; Escape closes it and gives focus back to the trigger.
 * The public props are unchanged.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { describe, expect, it, vi } from "vitest";

import { MosaicDeviceProvider } from "../device-provider/MosaicDeviceProvider.js";
import { MosaicQuickActionsMenu } from "./MosaicQuickActionsMenu.js";

function Wrapper({ children }: { children: React.ReactNode }) {
  return <MosaicDeviceProvider>{children}</MosaicDeviceProvider>;
}

const actions = [
  { id: "new-session", label: "New Session", onClick: vi.fn() },
  { id: "new-agent", label: "New Agent", onClick: vi.fn() },
  { id: "templates", label: "Templates", onClick: vi.fn() },
  { id: "import", label: "Import", onClick: vi.fn(), separator: true },
];

async function openMenu() {
  render(
    <Wrapper>
      <MosaicQuickActionsMenu
        actions={actions}
        emptyMessage="No actions available."
        label="Quick Actions"
        menuTitle="Quick Actions"
      />
    </Wrapper>,
  );
  const trigger = screen.getByRole("button", { name: "Quick Actions" });
  await userEvent.click(trigger);
  return trigger;
}

function item(name: string): HTMLElement {
  return screen.getByRole("menuitem", { name });
}

function press(key: string) {
  act(() => {
    fireEvent.keyDown(document.activeElement as Element, { key });
  });
}

describe("MosaicQuickActionsMenu — roving focus (D1)", () => {
  it("moves focus to the first item when the menu opens", async () => {
    await openMenu();
    expect(document.activeElement).toBe(item("New Session"));
  });

  it("moves focus to the first item again when the menu reopens", async () => {
    const trigger = await openMenu();
    press("End");
    press("Escape");
    await userEvent.click(trigger);
    expect(document.activeElement).toBe(item("New Session"));
  });

  it("gives the menu exactly one Tab stop", async () => {
    await openMenu();
    const stops = screen.getAllByRole("menuitem").filter((el) => el.tabIndex === 0);
    expect(stops).toHaveLength(1);
  });

  it("moves focus down and up with the arrow keys", async () => {
    await openMenu();
    press("ArrowDown");
    expect(document.activeElement).toBe(item("New Agent"));
    press("ArrowDown");
    expect(document.activeElement).toBe(item("Templates"));
    press("ArrowUp");
    expect(document.activeElement).toBe(item("New Agent"));
  });

  it("jumps to the last item with End and the first with Home", async () => {
    await openMenu();
    press("End");
    expect(document.activeElement).toBe(item("Import"));
    press("Home");
    expect(document.activeElement).toBe(item("New Session"));
  });

  it("wraps from the last item to the first", async () => {
    await openMenu();
    press("End");
    press("ArrowDown");
    expect(document.activeElement).toBe(item("New Session"));
  });
});

describe("MosaicQuickActionsMenu — typeahead (D1)", () => {
  it("jumps to the item whose label starts with the typed character", async () => {
    await openMenu();
    press("i");
    expect(document.activeElement).toBe(item("Import"));
  });

  it("steps through the items that start with the same character", async () => {
    await openMenu();
    // Focus starts on "New Session": the next "n" item is "New Agent", then it wraps.
    press("n");
    expect(document.activeElement).toBe(item("New Agent"));
    press("n");
    expect(document.activeElement).toBe(item("New Session"));
  });

  it("finds an item further down the list", async () => {
    await openMenu();
    press("t");
    expect(document.activeElement).toBe(item("Templates"));
  });
});

describe("MosaicQuickActionsMenu — dismissal (D1)", () => {
  it("closes on Escape and returns focus to the trigger", async () => {
    const trigger = await openMenu();
    press("Escape");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
