/**
 * reorderableList — the @ui-sdk/core primitive behind MosaicReorderableList.
 *
 * Composes SDK behaviours and nothing else: `createChange` (controlled order),
 * `createReorder` (pointer drag + keyboard reorder, draft until drop),
 * `createRovingFocus` (one Tab stop, arrow focus until an item is picked up) and,
 * when the host passes `typeaheadLabel`, `createTypeahead` (a typed character moves
 * focus to the next item whose label starts with the typed text).
 * The primitive owns no words: the screen-reader message and the item names come
 * from the host through options.
 */
import {
  type ReorderDraft,
  type ReorderMessage,
  createChange,
  createReorder,
  createRovingFocus,
  createTypeahead,
  definePrimitive,
  isTypeaheadKey,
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
  /**
   * The text typeahead matches for an item id. Without it, typed characters do
   * nothing. It covers the whole order, mounted or not.
   */
  typeaheadLabel?: (key: string) => string | undefined;
  /** Brings an item that may not be mounted (a windowed list) into view before it takes focus. */
  reveal?: (key: string) => void;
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
    typeaheadLabel: "callback",
    reveal: "callback",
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
    const search = createTypeahead();
    /**
     * Moves focus to the next item whose label starts with the typed text, over the
     * whole order (labels come from the host, so unmounted rows are searched too).
     * True when the key was the typeahead's. Runs only after `reorder.keydown`, which
     * swallows every key while an item is picked up, and owns Space and Enter.
     */
    const typeahead = (event: KeyboardEvent, key: string): boolean => {
      const labelOf = context.options().typeaheadLabel;
      if (!labelOf || !isTypeaheadKey(event)) return false;
      const order = reorder.order(context.store.get());
      const index = search(
        event.key,
        order.map((id) => labelOf(id) ?? ""),
        order.indexOf(key),
      );
      const match = order[index];
      if (match !== undefined) {
        event.preventDefault();
        context.options().reveal?.(match);
        roving.focus(match);
      }
      return true;
    };
    return { roving, reorder, typeahead };
  },
  slots: (slot) => ({
    root: slot<
      Record<never, never>,
      { order: string[]; moving: string | null; focused: string | null }
    >({
      attrs: () => ({ role: "listbox" }),
      // `moving` and `focused` let a windowed host keep those rows mounted.
      state: (state, { api }) => ({
        order: api.reorder.order(state),
        moving: state.moving?.key ?? null,
        focused: state.focused,
      }),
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
          if (api.typeahead(event, key)) return;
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
