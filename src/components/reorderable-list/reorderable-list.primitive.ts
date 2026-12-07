/**
 * reorderableList — the @ui-sdk/core primitive behind MosaicReorderableList.
 *
 * Composes three SDK behaviours and nothing else: `createChange` (controlled order),
 * `createReorder` (pointer drag + keyboard reorder, draft until drop) and
 * `createRovingFocus` (one Tab stop, arrow focus until an item is picked up).
 * The primitive owns no words: the screen-reader message and the item names come
 * from the host through options.
 */
import {
  type ReorderDraft,
  type ReorderMessage,
  createChange,
  createReorder,
  createRovingFocus,
  definePrimitive,
} from "@ui-sdk/core";

export interface ReorderableListOptions {
  /** The committed order: item ids, top to bottom. Controlled by the host. */
  value: string[];
  /** Called once per drop with the new order. */
  onValueChange?: (value: string[]) => void;
  /** The name screen readers hear for an item id. */
  label?: (key: string) => string | undefined;
  /** The announcement for each step (grab, move, drop, cancel). */
  message?: (message: ReorderMessage) => string;
}

export interface ReorderableListState {
  value: string[];
  focused: string | null;
  moving: ReorderDraft | null;
}

export const reorderableList = definePrimitive({
  name: "mosaic-reorderable-list",
  options: {
    value: "list",
    onValueChange: "callback",
    label: "callback",
    message: "callback",
  },
  controlled: ["value"],
  live: ["moving"],
  state: (options: ReorderableListOptions): ReorderableListState => ({
    value: options.value,
    focused: null,
    moving: null,
  }),
  sync: (options) => ({ value: options.value }),
  api: (context) => {
    const change = createChange(context);
    const roving = createRovingFocus<ReorderableListState, { value: string }>(context, {
      slot: "item",
      key: "focused",
    });
    const reorder = createReorder<ReorderableListState, { value: string }>(context, {
      slot: "item",
      key: "value",
      draft: "moving",
      set: (value, details) => change("value", value, details),
      label: (key) => context.options().label?.(key),
      message: (message) => {
        const custom = context.options().message;
        // No library word: without a host message the announcement is the bare item label.
        return custom ? custom(message) : message.label;
      },
    });
    return { roving, reorder };
  },
  slots: (slot) => ({
    root: slot<Record<never, never>, { order: string[] }>({
      attrs: () => ({ role: "listbox" }),
      state: (state, { api }) => ({ order: api.reorder.order(state) }),
    }),
    item: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => ({
        role: "option",
        "aria-selected": String(part.api.reorder.moving(state, part.key)),
        tabindex: part.api.roving.tabIndex(state, part),
        "data-dragging": part.api.reorder.dragging(state, part.key) ? "" : undefined,
        style: "touch-action:none;user-select:none",
      }),
      on: {
        keydown: (event, { el, api, key }) => {
          if (api.reorder.keydown(event, key)) return;
          if (el) api.roving.keydown(event, el);
        },
        pointerdown: (event, { api, key }) => api.reorder.pointerdown(event, key),
      },
      bind: (el, part) => {
        const cleanups = [part.api.roving.bind(el, part), part.api.reorder.bind(el, part)];
        return () => {
          for (const cleanup of cleanups) cleanup();
        };
      },
    }),
  }),
});
