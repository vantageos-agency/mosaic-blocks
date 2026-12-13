"use client";

/**
 * MosaicAdaptiveModal — Dialog on desktop, bottom sheet on mobile (PC-03)
 *
 * Ported (source: private upstream) components/adaptive/AdaptiveModal.tsx
 *
 * Implementation: uses native <dialog> element for a11y (keyboard focus trap
 * handled by browser on showModal, Escape auto-closes).
 * - Desktop: centered modal overlay + dialog panel
 * - Mobile: bottom sheet (CSS slide-up)
 *
 * Framer-motion replaced with CSS transitions + @keyframes.
 * Respects prefers-reduced-motion.
 * No Radix/Vaul dependency — lib-portable.
 *
 * Popups: showModal() puts the <dialog> in the browser top layer and makes the
 * rest of the document inert, so a popup portalled to document.body would be
 * unreachable. The dialog element is published through
 * MosaicPortalContainerProvider; every portal-rendered popup of the library
 * mounts inside it. The dialog is `overflow-visible` so a popup positioned past
 * its edge is not clipped (the panel keeps its own scroll).
 */

import * as React from "react";
import { useDevice } from "../device-provider/MosaicDeviceProvider.js";
import { MosaicPortalContainerProvider } from "../portal-container/MosaicPortalContainer.js";

// ── Utility ───────────────────────────────────────────────────────────────────

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

// ── Keyframe injection ────────────────────────────────────────────────────────

const ANIM_ID = "mosaic-adaptive-modal-kf";

function injectStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(ANIM_ID)) return;
  const s = document.createElement("style");
  s.id = ANIM_ID;
  s.textContent = `
    @keyframes mosaic-modal-in {
      from { opacity: 0; transform: scale(0.96) translateY(4px); }
      to   { opacity: 1; transform: scale(1) translateY(0); }
    }
    @keyframes mosaic-sheet-in {
      from { transform: translateY(100%); }
      to   { transform: translateY(0); }
    }
    @keyframes mosaic-overlay-in {
      from { opacity: 0; }
      to   { opacity: 1; }
    }
    .mosaic-modal-panel {
      animation: mosaic-modal-in 200ms ease-out forwards;
    }
    .mosaic-sheet-panel {
      animation: mosaic-sheet-in 280ms ease-out forwards;
    }
    .mosaic-modal-overlay {
      animation: mosaic-overlay-in 150ms ease-out forwards;
    }
    dialog.mosaic-modal-dialog::backdrop {
      background: transparent;
    }
    @media (prefers-reduced-motion: reduce) {
      .mosaic-modal-panel,
      .mosaic-sheet-panel,
      .mosaic-modal-overlay {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(s);
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface MosaicAdaptiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  className?: string;
  description?: string;
  /**
   * aria-label for the desktop close button. Required — the host owns the
   * language (e.g. `t('AdaptiveModal.aria.close')`). No default, no fallback.
   */
  closeAriaLabel: string;
  /** Additional classes for the header (title row) on both layouts. */
  headerClassName?: string;
  /**
   * Visible label of a text close button. When set, the close control is a text
   * button named by this label instead of the icon button named by
   * `closeAriaLabel`. The host owns the language. Omitted: the icon button.
   */
  closeLabel?: string;
  /**
   * Renders the close control on the phone (bottom-sheet) layout too, in the
   * header next to the title. Omitted: the phone layout has no close control
   * (the backdrop and Escape close it).
   */
  showCloseOnMobile?: boolean;
}

const CLOSE_ICON_BUTTON_CLASS =
  "flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const CLOSE_TEXT_BUTTON_CLASS =
  "inline-flex min-h-8 items-center justify-center rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** The close control: a text button when `closeLabel` is set, otherwise the icon button. */
function CloseControl({
  onClose,
  closeAriaLabel,
  closeLabel,
}: {
  onClose: () => void;
  closeAriaLabel: string;
  closeLabel?: string;
}) {
  if (closeLabel !== undefined) {
    return (
      <button
        type="button"
        data-slot="adaptive-modal-close"
        onClick={onClose}
        className={CLOSE_TEXT_BUTTON_CLASS}
      >
        {closeLabel}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label={closeAriaLabel}
      className={CLOSE_ICON_BUTTON_CLASS}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </button>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * MosaicAdaptiveModal — unified modal/sheet. On desktop renders a centered
 * dialog; on mobile renders a bottom-sheet drawer. Single API for both.
 *
 * @example
 * // Host owns i18n (e.g. next-intl) — closeAriaLabel is always required.
 * <MosaicAdaptiveModal
 *   isOpen={open}
 *   onClose={() => setOpen(false)}
 *   title="Settings"
 *   closeAriaLabel={t('AdaptiveModal.aria.close')}
 * >
 *   <p>Modal body content</p> // allow-hardcode-i18n: JSDoc @example doc comment, not shipped code
 * </MosaicAdaptiveModal>
 */
export function MosaicAdaptiveModal({
  isOpen,
  onClose,
  title,
  children,
  className,
  description,
  closeAriaLabel,
  headerClassName,
  closeLabel,
  showCloseOnMobile,
}: MosaicAdaptiveModalProps) {
  const { isMobile } = useDevice();
  // The dialog element is state, not a ref: popups below read it from context
  // and must re-render once it mounts; a new <dialog> (layout switch) re-runs
  // the effects below.
  const [dialogElement, setDialogElement] = React.useState<HTMLDialogElement | null>(null);
  const titleId = React.useId();
  const descId = React.useId();

  React.useEffect(() => {
    injectStyles();
  }, []);

  // Control native dialog open/close
  React.useEffect(() => {
    const el = dialogElement;
    if (!el) return;
    if (isOpen) {
      if (!el.open) el.showModal();
    } else {
      if (el.open) el.close();
    }
  }, [isOpen, dialogElement]);

  // Native dialog fires 'cancel' on Escape — map to onClose
  React.useEffect(() => {
    const el = dialogElement;
    if (!el) return;
    const handler = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    el.addEventListener("cancel", handler);
    return () => el.removeEventListener("cancel", handler);
  }, [onClose, dialogElement]);

  // Lock body scroll when open
  React.useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Handle backdrop click: native <dialog> fires click on the dialog element when
  // the user clicks the ::backdrop. We close when the click target IS the dialog itself.
  const handleDialogClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  const withPortalContainer = (dialog: React.ReactElement) => (
    <MosaicPortalContainerProvider container={dialogElement}>
      {dialog}
    </MosaicPortalContainerProvider>
  );

  if (isMobile) {
    // Bottom sheet — rendered inside a <dialog>
    return withPortalContainer(
      <dialog
        ref={setDialogElement}
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        data-slot="adaptive-modal"
        className="mosaic-modal-dialog m-0 h-full w-full max-w-full overflow-visible border-0 bg-transparent p-0 backdrop:bg-black/50 open:flex open:items-end"
        onClick={handleDialogClick}
        onKeyDown={() => {
          /* Escape handled natively via dialog cancel event */
        }}
      >
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: stopPropagation on aria-hidden container is intentional backdrop isolation */}
        <div
          className={cn(
            "mosaic-sheet-panel relative w-full rounded-t-2xl border-t border-border bg-background",
            "max-h-[90dvh] flex flex-col",
            className,
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Drag handle */}
          <div className="flex justify-center pt-3 pb-1 shrink-0">
            <div className="h-1.5 w-10 rounded-full bg-muted-foreground/30" aria-hidden="true" />
          </div>
          {/* Header */}
          {showCloseOnMobile ? (
            <div
              className={cn(
                "flex items-start justify-between gap-3 px-4 pb-3 pt-1 shrink-0 border-b border-border",
                headerClassName,
              )}
            >
              <div className="min-w-0">
                <h2 id={titleId} className="text-base font-semibold text-foreground">
                  {title}
                </h2>
                {description && (
                  <p id={descId} className="text-sm text-muted-foreground mt-0.5">
                    {description}
                  </p>
                )}
              </div>
              <CloseControl
                onClose={onClose}
                closeAriaLabel={closeAriaLabel}
                closeLabel={closeLabel}
              />
            </div>
          ) : (
            <div className={cn("px-4 pb-3 pt-1 shrink-0 border-b border-border", headerClassName)}>
              <h2 id={titleId} className="text-base font-semibold text-foreground">
                {title}
              </h2>
              {description && (
                <p id={descId} className="text-sm text-muted-foreground mt-0.5">
                  {description}
                </p>
              )}
            </div>
          )}
          {/* Body */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4 pt-3">{children}</div>
        </div>
      </dialog>,
    );
  }

  // Desktop centered modal
  return withPortalContainer(
    <dialog
      ref={setDialogElement}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      data-slot="adaptive-modal"
      className="mosaic-modal-dialog fixed inset-0 m-auto overflow-visible border-0 bg-transparent p-0 backdrop:bg-black/50"
      onClick={handleDialogClick}
      onKeyDown={() => {
        /* Escape handled natively via dialog cancel event */
      }}
    >
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: stopPropagation only; keyboard handled by dialog cancel event */}
      <div
        className={cn(
          "mosaic-modal-panel relative w-[min(90vw,42rem)] rounded-xl border border-border bg-background shadow-xl",
          "max-h-[90vh] flex flex-col",
          className,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={cn(
            "flex items-center justify-between px-6 py-4 border-b border-border shrink-0",
            headerClassName,
          )}
        >
          <div>
            <h2 id={titleId} className="text-lg font-semibold text-foreground">
              {title}
            </h2>
            {description && (
              <p id={descId} className="text-sm text-muted-foreground mt-0.5">
                {description}
              </p>
            )}
          </div>
          <CloseControl onClose={onClose} closeAriaLabel={closeAriaLabel} closeLabel={closeLabel} />
        </div>
        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">{children}</div>
      </div>
    </dialog>,
  );
}

MosaicAdaptiveModal.displayName = "MosaicAdaptiveModal";
