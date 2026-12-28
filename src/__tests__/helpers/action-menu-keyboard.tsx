/**
 * The keyboard contract every block's own action menu keeps, run against one component.
 * Each component's `*.keyboard.test.tsx` says how to render it and what its menu holds.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

export interface MenuItemCase {
  name: string;
  /** Host callback of the item, when it calls one directly. */
  spy?: ReturnType<typeof vi.fn>;
  args?: unknown[];
}

export interface MenuCase {
  element: React.ReactElement;
  trigger: () => HTMLElement;
  /** Items in menu order; at least two. */
  items: MenuItemCase[];
  /** A key, and the name of the item typing it from the first item reaches. */
  typeahead: [string, string];
}

export function describeActionMenuKeyboard(component: string, build: () => MenuCase) {
  async function mount() {
    const menuCase = build();
    const user = userEvent.setup();
    const outer = vi.fn();
    const view = render(
      <div onKeyDown={(event) => outer(event.key)}>
        <button type="button">Before</button>
        {menuCase.element}
        <button type="button">After</button>
      </div>,
    );
    return { ...menuCase, user, outer, view };
  }

  async function open() {
    const mounted = await mount();
    await mounted.user.click(mounted.trigger());
    return mounted;
  }

  const item = (name: string) => screen.getByRole("menuitem", { name });
  const focused = () => document.activeElement;

  describe(`${component} — action menu keyboard`, () => {
    afterEach(cleanup);

    it("focuses the first item on opening, with one Tab stop", async () => {
      const { items, trigger } = await open();
      expect(focused()).toBe(item(items[0].name));
      expect(trigger().getAttribute("aria-haspopup")).toBe("menu");
      expect(trigger().getAttribute("aria-expanded")).toBe("true");
      const stops = screen.getAllByRole("menuitem").filter((el) => el.tabIndex === 0);
      expect(stops).toHaveLength(1);
    });

    it("holds every control of the menu as a menu item of the group", async () => {
      const { items } = await open();
      const controls = screen.getByRole("menu").querySelectorAll("button, a, input, [tabindex]");
      expect(Array.from(controls)).toEqual(items.map(({ name }) => item(name)));
    });

    it("moves with ArrowDown and ArrowUp and wraps at both ends", async () => {
      const { items, user } = await open();
      for (const { name } of items.slice(1)) {
        await user.keyboard("{ArrowDown}");
        expect(focused()).toBe(item(name));
      }
      await user.keyboard("{ArrowDown}");
      expect(focused()).toBe(item(items[0].name));
      await user.keyboard("{ArrowUp}");
      expect(focused()).toBe(item(items[items.length - 1].name));
    });

    it("jumps with End and Home", async () => {
      const { items, user } = await open();
      await user.keyboard("{End}");
      expect(focused()).toBe(item(items[items.length - 1].name));
      await user.keyboard("{Home}");
      expect(focused()).toBe(item(items[0].name));
    });

    it("jumps to the item that starts with the typed character", async () => {
      const { typeahead, user } = await open();
      await user.keyboard(typeahead[0]);
      expect(focused()).toBe(item(typeahead[1]));
    });

    it("focuses the first item again on reopening", async () => {
      const { items, trigger, user } = await open();
      await user.keyboard("{End}{Escape}");
      await user.click(trigger());
      expect(focused()).toBe(item(items[0].name));
    });

    it("closes on Escape, returns focus to the trigger and keeps the key from what surrounds it", async () => {
      const { trigger, user, outer } = await open();
      const onDocument = vi.fn();
      const listener = (event: KeyboardEvent) => onDocument(event.key);
      document.addEventListener("keydown", listener);
      await user.keyboard("{Escape}");
      document.removeEventListener("keydown", listener);
      expect(screen.queryByRole("menu")).toBeNull();
      expect(focused()).toBe(trigger());
      expect(outer).not.toHaveBeenCalledWith("Escape");
      expect(onDocument).not.toHaveBeenCalledWith("Escape");
    });

    it("lets Escape through once the menu is closed", async () => {
      const { user, outer } = await open();
      await user.keyboard("{Escape}");
      await user.keyboard("{Escape}");
      expect(outer).toHaveBeenCalledTimes(1);
      expect(outer).toHaveBeenCalledWith("Escape");
    });

    // Fired directly: user-event computes the Tab destination from the removed item, a
    // browser from the focused element. What the block owes is checked here: the menu
    // closes, the default move is not prevented, and it starts from the trigger.
    it.each([false, true])("closes on Tab and lets focus move on (shift: %s)", async (shiftKey) => {
      const { trigger } = await open();
      const allowed = fireEvent.keyDown(focused() as Element, { key: "Tab", shiftKey });
      expect(allowed).toBe(true);
      expect(screen.queryByRole("menu")).toBeNull();
      expect(focused()).toBe(trigger());
    });

    it.each(["{Enter}", " "])(
      "activates each item with %j, focus on the trigger before the host is called",
      async (key) => {
        for (const [index, { name, spy, args }] of build().items.entries()) {
          if (!spy) continue;
          const mounted = await open();
          const own = mounted.items[index];
          let focusAtCall: Element | null = null;
          own.spy?.mockImplementation(() => {
            focusAtCall = focused();
          });
          for (let step = 0; step < index; step++) await mounted.user.keyboard("{ArrowDown}");
          expect(focused()).toBe(item(name));
          await mounted.user.keyboard(key);
          expect(own.spy).toHaveBeenCalledTimes(1);
          expect(own.spy).toHaveBeenCalledWith(...(args ?? []));
          expect(focusAtCall).toBe(mounted.trigger());
          expect(screen.queryByRole("menu")).toBeNull();
          expect(focused()).toBe(mounted.trigger());
          cleanup();
        }
      },
    );

    it("closes on a mousedown outside", async () => {
      const { user } = await open();
      await user.click(screen.getByRole("button", { name: "After" }));
      expect(screen.queryByRole("menu")).toBeNull();
    });
  });
}
