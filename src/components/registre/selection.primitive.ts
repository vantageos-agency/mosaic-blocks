/**
 * rowSelection — the @ui-sdk/core primitive behind GrilleRegistre's row selection.
 *
 * A headless primitive (no parts rendered): it holds the selected row ids and gives
 * GrilleRegistre `createSelection`'s rules — one row on a plain click, add/remove on
 * Ctrl/Cmd-click, a range from the anchor on Shift-click, select all on Ctrl/Cmd+A.
 * `createChange` makes the selection controlled when the host passes `value`, and
 * self-managed otherwise. The row order (what a range and select-all reach) is read
 * from the grid, so it follows the grid's current sort and filter.
 */
import { createChange, createSelection, definePrimitive } from "@ui-sdk/core";

export interface RowSelectionOptions {
  /** Controlled selection: row ids. Leave undefined for a grid that manages its own. */
  value?: string[];
  /** Called with the next selection of row ids. */
  onValueChange?: (value: string[]) => void;
  /** Every row id in the order the grid shows now (after sort and filter). */
  order?: () => readonly string[];
}

export interface RowSelectionState {
  value: string[];
}

export const rowSelection = definePrimitive({
  name: "mosaic-row-selection",
  options: {
    value: "list",
    onValueChange: "callback",
    order: "callback",
  },
  controlled: ["value"],
  state: (options: RowSelectionOptions): RowSelectionState => ({ value: options.value ?? [] }),
  sync: (options) => (options.value === undefined ? {} : { value: options.value }),
  api: (context) => {
    const change = createChange(context);
    const selection = createSelection(context, {
      key: "value",
      set: (value, details) => change("value", value, details),
      order: () => context.options().order?.() ?? [],
      multiple: () => true,
    });
    return { selection };
  },
  slots: (slot) => ({ root: slot({}) }),
});
