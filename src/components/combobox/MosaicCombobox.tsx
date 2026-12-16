/**
 * MosaicCombobox — @base-ui/react Combobox primitive
 *
 * Path taken: @base-ui/react/combobox (NATIVE in @base-ui/react@1.5.0 — confirmed present).
 * The `combobox` subpath exports Combobox.Root / Input / Trigger / Portal /
 * Positioner / Popup / List / Item / Empty / useFilter.
 *
 * Props: items[], value, onValueChange, placeholder.
 * Filtering: built-in useFilter from @base-ui/react/combobox with "contains" strategy.
 *
 * Host-filtered mode (opt-in, for a server search as the user types):
 *   - onInputValueChange(text, reason): fires whenever the input text changes, with
 *     the text and why it changed ("input", "pick", "revert", "clear").
 *   - hostFiltered: the popup lists `items` exactly as given, with no internal
 *     "contains" filtering, so results the host already searched are never
 *     filtered twice. Keyboard navigation and selection are unchanged.
 *   - statusMessage: host-supplied node (loading, "directory unavailable") shown
 *     above the list inside the popup, in a Combobox.Status live region
 *     (data-slot="combobox-status"). No default text: the host owns the language.
 *     While it holds content (not null/false/""), it replaces the empty message.
 *     Pass null rather than omitting it to keep the live region mounted.
 * With none of these props set, the rendered output is unchanged.
 *
 * Free-text mode (opt-in, `freeText`): the host accepts either a picked item or any
 * typed text. Text that matches no item stays in the input when the popup closes,
 * `inputValue` prefills or controls the text, and `onInputValueChange(text, reason)`
 * tells a keystroke from the block's own rewrites of the input.
 *
 * Selected label: the input shows the selected item's label, never its raw value.
 *   - selectedLabel: host-supplied label for the selected value, used when that
 *     value is not found in the current `items` (a host searching a server
 *     replaces `items` as the user types; when editing a saved record the list
 *     may not contain it yet). Resolution order for the selected value: the
 *     matching item's label, then `selectedLabel`, then the label last seen for
 *     that value in a previous `items`, then the raw value (the final fallback).
 *     It is host-supplied UI text, so the host owns its language.
 *
 * data-slot="combobox" on the wrapper div.
 * Styling: Tailwind v4 semantic tokens only.
 */

import { Combobox } from "@base-ui/react/combobox";
import * as React from "react";
import { usePortalContainer } from "../portal-container/MosaicPortalContainer.js";

// Positioner placement types, derived from the public Combobox.Positioner
// props contract (no private subpath import — `@base-ui/react` exports no
// `./utils` entry point).
type PositionerSide = NonNullable<Combobox.Positioner.Props["side"]>;
type PositionerAlign = NonNullable<Combobox.Positioner.Props["align"]>;
type PositionerCollisionBoundary = Combobox.Positioner.Props["collisionBoundary"];
type PositionerCollisionPadding = Combobox.Positioner.Props["collisionPadding"];

// ── Utility ──────────────────────────────────────────────────────────────────

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface MosaicComboboxItem {
  value: string;
  label: string;
  disabled?: boolean;
}

/**
 * Why the input text changed, as the second argument of `onInputValueChange`.
 * Derived from the `reason` of the `@base-ui/react` Combobox change event:
 *
 * | base-ui reason                     | InputChangeReason | Meaning                                              |
 * | ---------------------------------- | ----------------- | ---------------------------------------------------- |
 * | `input-change`, `input-paste`      | `"input"`         | the user typed or pasted                             |
 * | `item-press`                       | `"pick"`          | the input was filled with the picked item's label    |
 * | `input-clear`, `clear-press`       | `"clear"`         | the block emptied the input (text matched no pick)   |
 * | `none` and any other reason        | `"revert"`        | the block restored the selected item's label         |
 */
export type InputChangeReason = "input" | "pick" | "revert" | "clear";

function toInputChangeReason(baseUiReason: string): InputChangeReason {
  switch (baseUiReason) {
    case "input-change":
    case "input-paste":
      return "input";
    case "item-press":
      return "pick";
    case "input-clear":
    case "clear-press":
      return "clear";
    default:
      return "revert";
  }
}

export interface MosaicComboboxProps {
  /** List of options */
  items: MosaicComboboxItem[];
  /** Controlled selected value */
  value?: string;
  /** Callback when selected value changes. Receives null when selection is cleared. */
  onValueChange?: (value: string | null) => void;
  /** Uncontrolled default value */
  defaultValue?: string;
  /** Input placeholder */
  placeholder?: string;
  disabled?: boolean;
  name?: string;
  /**
   * Message shown when no item matches the filter. Required — the host
   * owns the language (e.g. `t('Combobox.empty')`). No default, no fallback.
   */
  emptyMessage: string;
  className?: string;
  /**
   * Which side of the input the popup opens against. Base UI may still
   * auto-flip to avoid a collision unless `collisionAvoidance` disables it.
   * @default 'bottom'
   */
  side?: PositionerSide;
  /**
   * How the popup aligns relative to the requested side.
   * @default 'center'
   */
  align?: PositionerAlign;
  /**
   * Element/rect the popup is confined to.
   * @default 'clipping-ancestors'
   */
  collisionBoundary?: PositionerCollisionBoundary;
  /**
   * Space to keep between the popup and the edge of the collision boundary.
   * @default 5
   */
  collisionPadding?: PositionerCollisionPadding;
  /**
   * Fires whenever the input text changes, with the text and the reason for the
   * change (see {@link InputChangeReason} for the mapping from base-ui). Use it to
   * search a server: act on `"input"`, ignore the block's own rewrites (`"pick"`,
   * `"revert"`, `"clear"`). A handler that reads only the text keeps working.
   */
  onInputValueChange?: (text: string, reason: InputChangeReason) => void;
  /**
   * Opt-in free-text mode: text the user typed that matches no item is kept in the
   * input when the popup closes (no revert to the selected label, no blank), so the
   * host can accept either a picked item or any typed text. Picking an item still
   * sets the input to that item's label and calls `onValueChange` with its value.
   * The block never rewrites the text on its own in this mode (no `"revert"` or
   * `"clear"` rewrite), so a host that keeps a selected `value` clears it itself when
   * it receives an `"input"` change.
   * @default false
   */
  freeText?: boolean;
  /**
   * Controlled input text. Use it to prefill a hand-typed value (for example when
   * editing a saved record, with `value` undefined). The block reports every change
   * through `onInputValueChange`; the host stores it and passes it back. Without it the
   * block owns the text, as before.
   */
  inputValue?: string;
  /**
   * When true, the popup lists `items` exactly as given: no internal "contains"
   * filtering, so results the host already filtered are never filtered twice.
   * @default false
   */
  hostFiltered?: boolean;
  /**
   * Host-supplied status (loading, "directory unavailable") rendered above the
   * list inside the popup, in a polite live region. No default text — the host
   * owns the language. While it holds content (not null/false/""), it replaces
   * the empty message. Pass `null` rather than omitting it to keep the live
   * region mounted between states.
   */
  statusMessage?: React.ReactNode;
  /**
   * Label of the selected value, shown in the input when that value is not
   * found in the current `items` (a host searching a server replaces `items`
   * as the user types, and when editing a saved record the list may not hold
   * the saved value). The matching item's label wins when there is one.
   * Without a match and without this prop, the input falls back to the label
   * last seen for the value, then to the raw value. Host-supplied UI text.
   */
  selectedLabel?: string;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * MosaicCombobox — production Combobox atom for @vantageos/mosaic-blocks.
 *
 * Built on @base-ui/react/combobox (native in 1.5.0).
 * Filtering via built-in useFilter with "contains" strategy.
 * Keyboard-accessible: ArrowDown/Up navigate, Enter selects, Escape closes.
 *
 * @example
 * <MosaicCombobox
 *   items={[{ value: "ts", label: "TypeScript" }]}
 *   placeholder="Search…"
 *   onValueChange={(v) => console.log(v)}
 *   emptyMessage={t('Combobox.empty')}
 * />
 */
export function MosaicCombobox({
  items,
  value,
  onValueChange,
  defaultValue,
  placeholder,
  disabled,
  name,
  emptyMessage,
  className,
  side,
  align,
  collisionBoundary,
  collisionPadding,
  onInputValueChange,
  freeText = false,
  inputValue: inputValueProp,
  hostFiltered = false,
  statusMessage,
  selectedLabel,
}: MosaicComboboxProps) {
  const portalContainer = usePortalContainer();
  const [typedValue, setTypedValue] = React.useState("");
  // Text used for the block's own filtering: the host's when it controls the input.
  const inputValue = inputValueProp ?? typedValue;

  // The selected value, controlled or not, so `selectedLabel` is applied to it only.
  const [internalValue, setInternalValue] = React.useState<string | null>(defaultValue ?? null);
  const currentValue = value !== undefined ? value : internalValue;

  // Labels seen so far, by value: a pick made from one `items` list keeps its label
  // after the host replaces `items` with a list that no longer contains it.
  const seenLabels = React.useRef(new Map<string, string>());
  for (const item of items) seenLabels.current.set(item.value, item.label);

  const itemToStringLabel = React.useCallback(
    (itemValue: string): string => {
      const match = items.find((item) => item.value === itemValue);
      if (match) return match.label;
      if (selectedLabel !== undefined && itemValue === currentValue) return selectedLabel;
      return seenLabels.current.get(itemValue) ?? itemValue;
    },
    [items, selectedLabel, currentValue],
  );

  const handleValueChange = React.useCallback(
    (next: string | null) => {
      setInternalValue(next);
      onValueChange?.(next);
    },
    [onValueChange],
  );

  const filter = Combobox.useFilter({ sensitivity: "base" });

  const filteredItems = React.useMemo(() => {
    if (hostFiltered || !inputValue) return items;
    return items.filter((item) => filter.contains(item.label, inputValue));
  }, [items, inputValue, filter, hostFiltered]);

  const handleInputValueChange = React.useCallback(
    (text: string, details: Combobox.Root.ChangeEventDetails) => {
      const reason = toInputChangeReason(details.reason);
      // Free-text mode: the text belongs to the user and the host. The block's own
      // rewrites (revert to the selected label, blank after a close) are cancelled
      // before they reach the input and are not reported.
      if (freeText && (reason === "revert" || reason === "clear")) {
        details.cancel();
        return;
      }
      setTypedValue(text);
      onInputValueChange?.(text, reason);
    },
    [freeText, onInputValueChange],
  );

  const hasStatusContent =
    statusMessage !== undefined &&
    statusMessage !== null &&
    statusMessage !== false &&
    statusMessage !== "";

  return (
    <Combobox.Root
      value={value}
      onValueChange={handleValueChange}
      itemToStringLabel={itemToStringLabel}
      defaultValue={defaultValue}
      disabled={disabled}
      name={name}
      inputValue={inputValueProp}
      onInputValueChange={handleInputValueChange}
      autoHighlight
    >
      <div data-slot="combobox" className={cn("relative w-full", className)}>
        <Combobox.Input
          placeholder={placeholder}
          className={cn(
            "h-9 w-full rounded-md border border-border bg-background px-3 py-2",
            "text-sm text-foreground shadow-xs outline-none",
            "placeholder:text-muted-foreground",
            "focus-visible:ring-ring focus-visible:ring-[3px]",
            "disabled:cursor-not-allowed disabled:opacity-50",
          )}
        />

        <Combobox.Portal container={portalContainer}>
          <Combobox.Positioner
            sideOffset={4}
            side={side}
            align={align}
            collisionBoundary={collisionBoundary}
            collisionPadding={collisionPadding}
          >
            <Combobox.Popup
              className={cn(
                "z-50 min-w-[8rem] overflow-hidden rounded-md border border-border",
                "bg-popover p-1 text-popover-foreground shadow-md",
                "origin-[var(--transform-origin)]",
                "transition-[transform,scale,opacity]",
                "data-[open]:scale-100 data-[open]:opacity-100",
                "data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
                "data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
              )}
            >
              {statusMessage !== undefined && (
                <Combobox.Status
                  data-slot="combobox-status"
                  className="px-2 py-1.5 text-sm text-muted-foreground"
                >
                  {statusMessage}
                </Combobox.Status>
              )}
              <Combobox.List>
                {filteredItems.length === 0
                  ? !hasStatusContent && (
                      <Combobox.Empty className="py-2 text-center text-sm text-muted-foreground">
                        {emptyMessage}
                      </Combobox.Empty>
                    )
                  : filteredItems.map((item) => (
                      <Combobox.Item
                        key={item.value}
                        value={item.value}
                        disabled={item.disabled}
                        className={cn(
                          "relative flex cursor-pointer select-none items-center rounded-sm px-2 py-1.5",
                          "text-sm text-popover-foreground outline-none",
                          "data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground",
                          "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
                          "data-[selected]:font-medium",
                        )}
                      >
                        {item.label}
                      </Combobox.Item>
                    ))}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </div>
    </Combobox.Root>
  );
}
