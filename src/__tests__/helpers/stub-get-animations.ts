/**
 * stubGetAnimations — gives jsdom an `Element.prototype.getAnimations` for the
 * suites that render a @ui-sdk/core popup (MosaicPopover and its hosts).
 *
 * jsdom has no Web Animations API. The SDK's presence (motion/presence.js) calls
 * `getAnimations()` on a closing popup to wait for its exit animation, and throws
 * without it. No animation runs in jsdom, so the stub returns an empty list.
 *
 * Scoped to the calling suite (installed in beforeAll, removed in afterAll), never
 * global: @base-ui/react switches to an asynchronous unmount when the method
 * exists, which changes the timing other suites assert on.
 */
import { afterAll, beforeAll } from "vitest";

export function stubGetAnimations(): void {
  let installed = false;
  beforeAll(() => {
    if (typeof Element.prototype.getAnimations === "function") return;
    Element.prototype.getAnimations = () => [];
    installed = true;
  });
  afterAll(() => {
    if (installed) Reflect.deleteProperty(Element.prototype, "getAnimations");
  });
}
