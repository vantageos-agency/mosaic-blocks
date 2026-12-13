/**
 * MosaicAdaptiveModal — header styling slot, text close button, close control on
 * the phone layout (task k171ghv4fvzxxt46yqp7h1j0th8m1xmh, D4).
 *
 * jsdom's matchMedia (src/test-setup.ts) matches nothing, so MosaicDeviceProvider
 * reports a phone viewport by default; desktopViewport() makes every min-width
 * query match.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MosaicDeviceProvider } from "../device-provider/MosaicDeviceProvider.js";
import { MosaicAdaptiveModal } from "./MosaicAdaptiveModal.js";

type MatchMedia = typeof window.matchMedia;
const originalMatchMedia: MatchMedia = window.matchMedia;

function desktopViewport() {
  window.matchMedia = ((query: string) => ({
    ...originalMatchMedia(query),
    matches: true,
  })) as MatchMedia;
}

afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

function headerOf(title: string): HTMLElement {
  const heading = screen.getByRole("heading", { hidden: true, name: title });
  // The header is the element carrying the bottom border around the heading.
  let el: HTMLElement | null = heading;
  while (el && !el.classList.contains("border-b")) el = el.parentElement;
  if (!el) throw new Error("header element not found");
  return el;
}

describe("MosaicAdaptiveModal headerClassName", () => {
  it("is applied to the header on the desktop layout", () => {
    desktopViewport();
    render(
      <MosaicDeviceProvider>
        <MosaicAdaptiveModal
          isOpen
          onClose={() => {}}
          title="Title"
          closeAriaLabel="Close"
          headerClassName="bg-muted"
        >
          <p>Body</p>
        </MosaicAdaptiveModal>
      </MosaicDeviceProvider>,
    );
    expect(headerOf("Title").className).toContain("bg-muted");
  });

  it("is applied to the header on the phone layout", () => {
    render(
      <MosaicDeviceProvider>
        <MosaicAdaptiveModal
          isOpen
          onClose={() => {}}
          title="Title"
          closeAriaLabel="Close"
          headerClassName="bg-muted"
        >
          <p>Body</p>
        </MosaicAdaptiveModal>
      </MosaicDeviceProvider>,
    );
    expect(headerOf("Title").className).toContain("bg-muted");
  });
});

describe("MosaicAdaptiveModal closeLabel", () => {
  it("renders a text close button on desktop, named by its label", () => {
    desktopViewport();
    const onClose = vi.fn();
    render(
      <MosaicDeviceProvider>
        <MosaicAdaptiveModal
          isOpen
          onClose={onClose}
          title="Title"
          closeAriaLabel="Close dialog"
          closeLabel="Done"
        >
          <p>Body</p>
        </MosaicAdaptiveModal>
      </MosaicDeviceProvider>,
    );
    const button = screen.getByRole("button", { hidden: true, name: "Done" });
    expect(button.textContent).toBe("Done");
    expect(button.querySelector("svg")).toBeNull();
    fireEvent.click(button);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("MosaicAdaptiveModal showCloseOnMobile", () => {
  it("renders an icon close control on the phone layout, named by closeAriaLabel", () => {
    const onClose = vi.fn();
    render(
      <MosaicDeviceProvider>
        <MosaicAdaptiveModal
          isOpen
          onClose={onClose}
          title="Title"
          closeAriaLabel="Close dialog"
          showCloseOnMobile
        >
          <p>Body</p>
        </MosaicAdaptiveModal>
      </MosaicDeviceProvider>,
    );
    const button = screen.getByRole("button", { hidden: true, name: "Close dialog" });
    fireEvent.click(button);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders the text close button on the phone layout when closeLabel is set", () => {
    const onClose = vi.fn();
    render(
      <MosaicDeviceProvider>
        <MosaicAdaptiveModal
          isOpen
          onClose={onClose}
          title="Title"
          closeAriaLabel="Close dialog"
          closeLabel="Done"
          showCloseOnMobile
        >
          <p>Body</p>
        </MosaicAdaptiveModal>
      </MosaicDeviceProvider>,
    );
    fireEvent.click(screen.getByRole("button", { hidden: true, name: "Done" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("without it, the phone layout keeps no close button", () => {
    render(
      <MosaicDeviceProvider>
        <MosaicAdaptiveModal isOpen onClose={() => {}} title="Title" closeAriaLabel="Close dialog">
          <p>Body</p>
        </MosaicAdaptiveModal>
      </MosaicDeviceProvider>,
    );
    expect(screen.queryByRole("button", { hidden: true })).toBeNull();
  });
});
