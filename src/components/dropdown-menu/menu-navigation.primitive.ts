/**
 * menuNavigation — the @ui-sdk/core primitive behind the keyboard of the blocks' own action menus
 * (internal, not exported; `action-menu.tsx` is its only consumer).
 *
 * Composes two SDK behaviours and nothing else: `createRovingFocus` (one Tab stop,
 * Up/Down between items, Home/End to the ends, wrapping past either end) and
 * `createTypeahead` (a typed character moves focus to the next item whose label
 * starts with it, as the WAI-ARIA menu pattern describes). The labels are read from
 * the rendered items (`labelOf`), so the primitive owns no words.
 */
import {
  createRovingFocus,
  createTypeahead,
  definePrimitive,
  isTypeaheadKey,
  labelOf,
} from "@ui-sdk/core";

export interface MenuNavigationState {
  /** Key of the item holding the Tab stop; null until focus has been in the menu. */
  focused: string | null;
}

export type MenuItemProps = {
  /** Unique, stable key of the item in its menu: never derived from the label. */
  value: string;
  /** True for a disabled item, which the keyboard passes over. */
  unavailable?: boolean;
};

export const menuNavigation = definePrimitive({
  name: "mosaic-menu-navigation",
  options: {},
  state: (): MenuNavigationState => ({ focused: null }),
  api: (context) => {
    const roving = createRovingFocus<MenuNavigationState, MenuItemProps>(context, {
      slot: "item",
      key: "focused",
      orientation: () => "vertical",
      loop: () => true,
      // A disabled button cannot take focus: arrows, Home/End and typeahead pass over it.
      disabled: (item) => !!item.props.unavailable,
      focusable: (item) => !item.props.unavailable,
    });
    const typeahead = createTypeahead();
    return {
      roving,
      /** Focuses the first item, as a menu does each time it opens (not the one focused last). */
      focusFirst: () => roving.focus(roving.items()[0]?.key),
      /** Moves focus to the next item whose label starts with the typed text. True when the key was the typeahead's. */
      typeahead: (event: KeyboardEvent, el: HTMLElement): boolean => {
        if (!isTypeaheadKey(event)) return false;
        // Space activates the item unless a typed query is in progress ("New S…").
        if (event.key === " " && !typeahead.active()) return false;
        const items = roving.items();
        const current = items.findIndex((item) => item.el === el);
        const index = typeahead(
          event.key,
          items.map((item) => labelOf(item.el)),
          current,
        );
        const match = items[index];
        if (match) {
          event.preventDefault();
          roving.focus(match.key);
        }
        return true;
      },
    };
  },
  slots: (slot) => ({
    root: slot({}),
    item: slot<MenuItemProps>({
      props: { value: "string", unavailable: "boolean" },
      attrs: (state, part) => ({
        tabindex: part.api.roving.tabIndex(state, part),
      }),
      on: {
        keydown: (event, { el, api }) => {
          if (!el) return;
          if (api.typeahead(event, el)) return;
          api.roving.keydown(event, el);
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
});
