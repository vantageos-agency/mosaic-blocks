/**
 * anchoredPopover — the @ui-sdk/core primitive behind MosaicPopover.
 *
 * `createPopup` with the SDK's `popoverPreset` brings the top layer, presence,
 * Escape, outside presses, focus moving in and back, and placement beside an
 * anchor that keeps the popup in view (flipping to the other side when there is
 * no room). MosaicPopover has no trigger part: the host owns `open` and names the
 * anchor element, which the content part takes as its `anchor` prop. The
 * primitive owns no words. `useAnchoredPopover` creates the instance and renders
 * the content part.
 */
import {
  type ChangeDetails,
  type PopupContentProps,
  createPopup,
  definePrimitive,
  popupContent,
  popupState,
} from "@ui-sdk/core";
import { popoverPreset } from "@ui-sdk/core/popover";
import { type PartProps, usePart, usePrimitive } from "@ui-sdk/react/primitive";
import type * as React from "react";

export interface AnchoredPopoverOptions {
  /** Whether the popup is open. Controlled by the host. */
  open: boolean;
  /** Called on every open / close intent (Escape, outside press, focus leaving). */
  onOpenChange?: (open: boolean, details: ChangeDetails<string>) => void;
  /** `false`: the page stays usable. `true`: focus trap, scroll lock, inert page. `"trap-focus"`: focus trap only. */
  modal?: boolean | "trap-focus";
}

// Not exported: its inferred type names @ui-sdk/core's internal popup modules,
// which a declaration file cannot reference. `useAnchoredPopover` is the surface.
const anchoredPopover = definePrimitive({
  name: "mosaic-popover",
  options: {
    open: "boolean",
    onOpenChange: "callback",
    modal: "value",
  },
  state: (options: AnchoredPopoverOptions) => ({
    ...popupState(options),
    modal: options.modal ?? false,
  }),
  sync: (options) => ({ open: options.open, modal: options.modal ?? false }),
  api: (context) => createPopup(context, { preset: popoverPreset }),
  slots: (slot) => ({ content: popupContent(slot) }),
});

/**
 * Renders the popover's content part: the popup element, placed beside
 * `content.anchor`, or null while it is not mounted.
 */
export function useAnchoredPopover(
  options: AnchoredPopoverOptions,
  content: PopupContentProps,
  props: PartProps<"div">,
): React.JSX.Element | null {
  const handle = usePrimitive(anchoredPopover, options);
  return usePart(handle, "content", content, props);
}
