"use client";

/**
 * Internal plumbing of the blocks' own action menus (not exported): open state, outside
 * mousedown, focus on open, Escape/Tab, focus return, and the keyboard of the items
 * (`menu-navigation.primitive.ts`).
 *
 * Keyboard: opening moves focus to the first item; Up/Down move between items and wrap,
 * Home/End jump to the ends, a typed character jumps to the next item whose label starts
 * with it; Escape closes, returns focus to the trigger and goes no further, so a
 * surrounding dialog or panel stays open; Tab closes and lets focus move on.
 */

import { createParts, usePart, usePrimitive } from "@ui-sdk/react/primitive";
import * as React from "react";
import { menuNavigation } from "./menu-navigation.primitive.js";

/** One menu item. `value` is its key; pass `unavailable` with `disabled`. */
export const { Item: ActionMenuItem } = createParts(menuNavigation, { item: "button" });

export function useActionMenu() {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const navigation = usePrimitive(menuNavigation, {});

  React.useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  // Items bind in their own effects, which run before this one: the group is complete.
  React.useEffect(() => {
    if (open) navigation.api.focusFirst();
  }, [open, navigation]);

  return {
    open,
    navigation,
    close: () => setOpen(false),
    /**
     * Runs the host callback of an activated item and closes the menu. Focus goes back to
     * the trigger first, so it is not lost with the item, and a dialog the callback opens
     * can take it and give it back.
     */
    select: (callback: () => void) => {
      triggerRef.current?.focus();
      callback();
      setOpen(false);
    },
    /** For the element around the trigger and the menu. */
    containerProps: {
      ref: containerRef,
      onKeyDown: (event: React.KeyboardEvent) => {
        if (!open || (event.key !== "Escape" && event.key !== "Tab")) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
        }
        // On Tab the default move then starts from the trigger.
        triggerRef.current?.focus();
        setOpen(false);
      },
    },
    triggerProps: {
      ref: triggerRef,
      onClick: () => setOpen((v) => !v),
      "aria-haspopup": "menu" as const,
      "aria-expanded": open,
    },
  };
}

/** The `role="menu"` element. Render it only while `menu.open`. */
export function ActionMenuList({
  menu,
  ...props
}: React.ComponentPropsWithoutRef<"div"> & { menu: ReturnType<typeof useActionMenu> }) {
  return usePart(
    menu.navigation,
    "root",
    {},
    // Focus lives on the items; the menu itself is focusable only from script.
    { role: "menu", tabIndex: -1, ...props },
  );
}
