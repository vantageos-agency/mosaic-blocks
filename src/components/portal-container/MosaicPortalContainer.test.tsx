import { render, screen } from "@testing-library/react";
import { createPortal } from "react-dom";
import { describe, expect, it } from "vitest";

import { MosaicAdaptiveModal } from "../adaptive-modal/MosaicAdaptiveModal.js";
import { MosaicDeviceProvider } from "../device-provider/MosaicDeviceProvider.js";
import {
  MosaicPortalContainerContext,
  MosaicPortalContainerProvider,
  usePortalContainer,
} from "./MosaicPortalContainer.js";

function Probe() {
  const container = usePortalContainer();
  const state = container === undefined ? "none" : container === null ? "pending" : "element";
  return <span data-testid="probe">{state}</span>;
}

/** A host's own portal, written the way the module comment tells hosts to write it. */
function HostPopup() {
  const container = usePortalContainer();
  if (container === null) return null;
  return createPortal(<p>Host popup</p>, container ?? document.body);
}

describe("usePortalContainer", () => {
  it("is undefined with no provider above (keep the default container)", () => {
    render(<Probe />);
    expect(screen.getByTestId("probe").textContent).toBe("none");
  });

  it("is null while the provider's element is not mounted (wait)", () => {
    render(
      <MosaicPortalContainerProvider container={null}>
        <Probe />
      </MosaicPortalContainerProvider>,
    );
    expect(screen.getByTestId("probe").textContent).toBe("pending");
  });

  it("is the open MosaicAdaptiveModal's <dialog> element inside it", () => {
    render(
      <MosaicDeviceProvider>
        <MosaicAdaptiveModal isOpen onClose={() => {}} title="Modal" closeAriaLabel="Close">
          <Probe />
          <HostPopup />
        </MosaicAdaptiveModal>
      </MosaicDeviceProvider>,
    );
    const dialog = document.querySelector('dialog[data-slot="adaptive-modal"]');
    expect(screen.getByTestId("probe").textContent).toBe("element");
    // A host portal using the hook lands inside the top-layer dialog too.
    expect(dialog?.contains(screen.getByText("Host popup"))).toBe(true);
  });

  it("the context object is a process-wide singleton (shared by every bundle of the package)", () => {
    const key = Symbol.for("@vantageos/mosaic-blocks/portal-container");
    expect((globalThis as Record<symbol, unknown>)[key]).toBe(MosaicPortalContainerContext);
  });
});
