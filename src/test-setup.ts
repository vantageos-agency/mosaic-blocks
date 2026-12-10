// ── jsdom polyfills for mosaic-blocks tests ───────────────────────────────────

// 0. PointerEvent — not a constructor in jsdom; @base-ui/react dispatches it
//    in interactive components (Checkbox, Radio, Switch, etc.)
if (typeof window.PointerEvent !== "function") {
  class PointerEventPolyfill extends MouseEvent {
    readonly pointerId: number;
    readonly width: number;
    readonly height: number;
    readonly pressure: number;
    readonly tiltX: number;
    readonly tiltY: number;
    readonly pointerType: string;
    readonly isPrimary: boolean;

    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
      this.pointerId = params.pointerId ?? 0;
      this.width = params.width ?? 1;
      this.height = params.height ?? 1;
      this.pressure = params.pressure ?? 0;
      this.tiltX = params.tiltX ?? 0;
      this.tiltY = params.tiltY ?? 0;
      this.pointerType = params.pointerType ?? "mouse";
      this.isPrimary = params.isPrimary ?? false;
    }
  }
  // @ts-ignore — polyfill assignment
  window.PointerEvent = PointerEventPolyfill;
}

// 1. window.matchMedia — not supported in jsdom
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});

// 1.5. ResizeObserver — not supported in jsdom; Recharts' ResponsiveContainer
//      (artifact-chart) requires it to measure its container on mount.
if (typeof window.ResizeObserver !== "function") {
  class ResizeObserverPolyfill {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  // @ts-ignore — polyfill assignment
  window.ResizeObserver = ResizeObserverPolyfill;
  // @ts-ignore — recharts reads the global, not window., in some paths
  global.ResizeObserver = ResizeObserverPolyfill;
}

// 1.6. CSS.escape — absent from jsdom; react-aria (under @heroui/react's Drawer
//      and Popover) calls it on mount to read a <meta> CSP nonce.
if (typeof globalThis.CSS === "undefined" || typeof globalThis.CSS.escape !== "function") {
  const cssEscape = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`);
  // @ts-ignore — polyfill assignment
  globalThis.CSS = { ...(globalThis.CSS ?? {}), escape: cssEscape };
}

// 2. HTMLDialogElement.showModal / close — not supported in jsdom
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
}
if (!HTMLDialogElement.prototype.close) {
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
}

// 3. Element.getAnimations — absent from jsdom; @ui-sdk/core's presence
//    (motion/presence.js) waits on a closing popup's animations before unmounting
//    it (MosaicPopover). No animation runs in jsdom, so the list is empty.
if (typeof Element.prototype.getAnimations !== "function") {
  Element.prototype.getAnimations = () => [];
}
