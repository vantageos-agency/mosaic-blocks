/**
 * MosaicPopover — placement contract (UI SDK wave 2, D3).
 *
 * The popup is placed by `createPopup` (@ui-sdk/core, `popoverPreset`): the popup
 * element itself sits beside the host's anchor, on the requested side, `sideOffset`
 * 4px away, and flips to the other side when the viewport has no room. The public
 * props are unchanged.
 *
 * jsdom lays nothing out, so the geometry is given: a 1024x768 viewport, an anchor
 * rectangle per test, and a 200x100 popup measured where its inline style puts it.
 */
import { render } from "@testing-library/react";
import * as React from "react";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { stubGetAnimations } from "../../__tests__/helpers/stub-get-animations.js";
import { MosaicPopover } from "./MosaicPopover.js";

// MosaicPopover is a @ui-sdk/core popup: jsdom needs getAnimations for its exit.
stubGetAnimations();

const POPUP = { width: 200, height: 100 };
const VIEWPORT = { width: 1024, height: 768 };

const saved = {
  offsetWidth: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth"),
  offsetHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight"),
  getBoundingClientRect: Object.getOwnPropertyDescriptor(
    Element.prototype,
    "getBoundingClientRect",
  ),
};

beforeAll(() => {
  // Every element but the anchor (which sets its own) measures as the popup, at the
  // place its inline left / top put it — what a browser would report after layout.
  Element.prototype.getBoundingClientRect = function rect(this: HTMLElement) {
    const left = Number.parseFloat(this.style?.left ?? "") || 0;
    const top = Number.parseFloat(this.style?.top ?? "") || 0;
    return {
      x: left,
      y: top,
      left,
      top,
      width: POPUP.width,
      height: POPUP.height,
      right: left + POPUP.width,
      bottom: top + POPUP.height,
      toJSON() {},
    } as DOMRect;
  };
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get: () => POPUP.width,
  });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get: () => POPUP.height,
  });
  Object.defineProperty(document.documentElement, "clientWidth", {
    configurable: true,
    value: VIEWPORT.width,
  });
  Object.defineProperty(document.documentElement, "clientHeight", {
    configurable: true,
    value: VIEWPORT.height,
  });
});

afterAll(() => {
  for (const prop of ["offsetWidth", "offsetHeight"] as const) {
    const descriptor = saved[prop];
    if (descriptor) Object.defineProperty(HTMLElement.prototype, prop, descriptor);
  }
  if (saved.getBoundingClientRect) {
    Object.defineProperty(Element.prototype, "getBoundingClientRect", saved.getBoundingClientRect);
  }
  Reflect.deleteProperty(document.documentElement, "clientWidth");
  Reflect.deleteProperty(document.documentElement, "clientHeight");
});

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function Harness({ rect, side }: { rect: Rect; side?: "top" | "bottom" }) {
  const anchorRef = React.useRef<HTMLInputElement>(null);
  const setAnchor = React.useCallback(
    (el: HTMLInputElement | null) => {
      anchorRef.current = el;
      if (!el) return;
      el.getBoundingClientRect = () =>
        ({
          ...rect,
          left: rect.x,
          top: rect.y,
          right: rect.x + rect.width,
          bottom: rect.y + rect.height,
          toJSON() {},
        }) as DOMRect;
    },
    [rect],
  );
  return (
    <div>
      <input ref={setAnchor} aria-label="Anchor" />
      <MosaicPopover open onOpenChange={() => {}} anchor={anchorRef} side={side}>
        <p>Entries</p>
      </MosaicPopover>
    </div>
  );
}

function popup(): HTMLElement {
  const el = document.querySelector<HTMLElement>('[data-slot="popover"]');
  if (!el) throw new Error('no [data-slot="popover"] element rendered');
  return el;
}

describe("MosaicPopover — placement through the UI SDK popup (D3)", () => {
  it("places the popup itself below the anchor, aligned to its start, 4px away", () => {
    render(<Harness rect={{ x: 100, y: 100, width: 120, height: 20 }} />);
    const el = popup();
    expect(el.getAttribute("data-side")).toBe("bottom");
    expect(el.getAttribute("data-align")).toBe("start");
    expect(el.style.left).toBe("100px");
    expect(el.style.top).toBe("124px");
  });

  it("opens on the requested side", () => {
    render(<Harness rect={{ x: 100, y: 300, width: 120, height: 20 }} side="top" />);
    const el = popup();
    expect(el.getAttribute("data-side")).toBe("top");
    expect(el.style.top).toBe(`${300 - 4 - POPUP.height}px`);
  });

  it("flips to the other side when the viewport has no room below the anchor", () => {
    render(<Harness rect={{ x: 100, y: 700, width: 120, height: 20 }} />);
    const el = popup();
    expect(el.getAttribute("data-side")).toBe("top");
    expect(el.style.top).toBe(`${700 - 4 - POPUP.height}px`);
  });

  it("gives the placed element the dialog role", () => {
    render(<Harness rect={{ x: 100, y: 100, width: 120, height: 20 }} />);
    expect(popup().getAttribute("role")).toBe("dialog");
  });
});
