"use client";

/**
 * MosaicPortalContainerProvider / usePortalContainer — where a portal-rendered
 * popup mounts.
 *
 * Why this exists: `MosaicAdaptiveModal` opens a native `<dialog>` with
 * `showModal()`. The dialog goes into the browser top layer and the rest of the
 * document becomes inert. A popup portalled to `document.body` (the default of
 * every `@base-ui/react` Portal and of react-aria's Popover) then sits under the
 * top layer and inside the inert part of the page: it cannot be seen or clicked.
 * The modal publishes its dialog element through this context, and every popup of
 * the library mounts its portal there instead.
 *
 * Three values, never two:
 *   - `undefined` — no modal above: the popup keeps its default container (body).
 *   - `null`      — a modal is above but its element is not mounted yet: base-ui's
 *                   Portal waits rather than mounting in the wrong place.
 *   - an element  — the container to portal into.
 *
 * Hosts use the same hook for their own portals (`container={usePortalContainer()}`)
 * so a host popup inside a Mosaic modal is reachable too.
 *
 * The context object is a process-wide singleton keyed by `Symbol.for`: the
 * package ships several bundles (root, `./registre`, ...) without code splitting,
 * so a module-level `createContext` would give each bundle its own context and a
 * modal from the root entry would be invisible to a popup from `./registre`.
 */

import * as React from "react";

/** The container a portal-rendered popup mounts into. See the module comment for the three states. */
export type MosaicPortalContainer = HTMLElement | null | undefined;

const CONTEXT_KEY = Symbol.for("@vantageos/mosaic-blocks/portal-container");

type GlobalWithContext = typeof globalThis & {
  [CONTEXT_KEY]?: React.Context<MosaicPortalContainer>;
};

function sharedContext(): React.Context<MosaicPortalContainer> {
  const holder = globalThis as GlobalWithContext;
  let context = holder[CONTEXT_KEY];
  if (!context) {
    context = React.createContext<MosaicPortalContainer>(undefined);
    context.displayName = "MosaicPortalContainerContext";
    holder[CONTEXT_KEY] = context;
  }
  return context;
}

/** The React context behind `usePortalContainer`; shared by every bundle of the package. */
export const MosaicPortalContainerContext: React.Context<MosaicPortalContainer> = sharedContext();

export interface MosaicPortalContainerProviderProps {
  /**
   * The element popups below this provider portal into. `null` means "not mounted
   * yet": base-ui Portals wait for it instead of falling back to `document.body`.
   */
  container: HTMLElement | null;
  children: React.ReactNode;
}

/**
 * MosaicPortalContainerProvider — sets the portal container for every popup
 * below it. `MosaicAdaptiveModal` renders one around its content; a host that
 * opens its own top-layer surface (a native `<dialog>`, a `popover` element) can
 * render one too.
 */
export function MosaicPortalContainerProvider({
  container,
  children,
}: MosaicPortalContainerProviderProps) {
  return (
    <MosaicPortalContainerContext.Provider value={container}>
      {children}
    </MosaicPortalContainerContext.Provider>
  );
}

MosaicPortalContainerProvider.displayName = "MosaicPortalContainerProvider";

/**
 * usePortalContainer — the container a popup should portal into: the nearest
 * open Mosaic modal's element, `null` while that element is not mounted yet, or
 * `undefined` when no modal is above (keep the default container).
 */
export function usePortalContainer(): MosaicPortalContainer {
  return React.useContext(MosaicPortalContainerContext);
}
