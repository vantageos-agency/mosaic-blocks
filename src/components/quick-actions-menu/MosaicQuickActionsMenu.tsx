"use client";

/**
 * MosaicQuickActionsMenu — generic dropdown quick-actions button
 *
 * Ported from components/dashboard/QuickActionsMenu.tsx
 *
 * Features:
 * - Dropdown menu triggered by a "+" button
 * - Action items with icon + label
 * - Separator support
 * - Mobile-aware width
 * - Keyboard: roving focus + typeahead through the shared action menu (../dropdown-menu/action-menu.tsx)
 * - All hrefs/routes are props (no next/link hardcoded)
 *
 * next/Link removed → renderItem prop or href + onClick.
 * All debate-specific actions stripped — items are generic props.
 */

import * as React from "react";
import { useDevice } from "../device-provider/MosaicDeviceProvider.js";
import { ActionMenuItem, ActionMenuList, useActionMenu } from "../dropdown-menu/action-menu.js";

// ── Utility ───────────────────────────────────────────────────────────────────

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface MosaicQuickAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  href?: string;
  /** If true, renders a separator BEFORE this item */
  separator?: boolean;
}

export interface MosaicQuickActionsMenuProps {
  actions?: MosaicQuickAction[];
  /** Trigger button label (hidden on mobile when icon-only). Required, no default. */
  label: string;
  /** Custom trigger icon */
  triggerIcon?: React.ReactNode;
  /** Menu header label. Required, no default. */
  menuTitle: string;
  /** Custom link renderer for href items */
  renderLink?: (
    action: MosaicQuickAction,
    children: React.ReactNode,
    className: string,
  ) => React.ReactNode;
  /** Message shown when `actions` is empty. Required, no default. */
  emptyMessage: string;
  className?: string;
}

// ── Inline icons ──────────────────────────────────────────────────────────────

function PlusIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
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
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

// ── Default actions (generic) ─────────────────────────────────────────────────

const DEFAULT_ACTIONS: MosaicQuickAction[] = [];

// ── Component ─────────────────────────────────────────────────────────────────

export function MosaicQuickActionsMenu({
  actions = DEFAULT_ACTIONS,
  label,
  triggerIcon,
  menuTitle,
  renderLink,
  emptyMessage,
  className,
}: MosaicQuickActionsMenuProps) {
  const { isMobile } = useDevice();
  const menu = useActionMenu();

  const itemClass = cn(
    "flex w-full items-center gap-2 px-3 py-2 text-sm text-foreground",
    "hover:bg-accent hover:text-accent-foreground",
    "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
    "min-h-[44px]",
  );

  function renderAction(action: MosaicQuickAction) {
    const content = (
      <>
        {action.icon}
        {action.label}
      </>
    );
    if (action.href && renderLink) {
      const custom = renderLink(action, content, itemClass);
      // A host link element joins the roving group; anything else renders as given.
      return React.isValidElement(custom) ? (
        <ActionMenuItem value={action.id} role="menuitem" render={custom} />
      ) : (
        custom
      );
    }
    if (action.href) {
      return (
        <ActionMenuItem
          value={action.id}
          role="menuitem"
          // biome-ignore lint/a11y/useAnchorContent: the part renders the icon and label as the link's children
          render={<a href={action.href} />}
          className={itemClass}
          onClick={menu.close}
        >
          {content}
        </ActionMenuItem>
      );
    }
    return (
      <ActionMenuItem
        value={action.id}
        type="button"
        role="menuitem"
        onClick={() => menu.select(() => action.onClick?.())}
        className={itemClass}
      >
        {content}
      </ActionMenuItem>
    );
  }

  return (
    <div
      {...menu.containerProps}
      data-slot="quick-actions-menu"
      className={cn("relative", className)}
    >
      <button
        {...menu.triggerProps}
        type="button"
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-md border border-border bg-background",
          "min-h-[44px] min-w-[44px] px-3 py-2 text-sm font-medium text-foreground",
          "hover:bg-accent hover:text-accent-foreground",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        )}
        aria-label={label}
      >
        {triggerIcon ?? <PlusIcon />}
        <span className={cn("hidden md:inline")}>{label}</span>
      </button>

      {menu.open && (
        <ActionMenuList
          menu={menu}
          aria-label={menuTitle}
          className={cn(
            "absolute right-0 top-full z-50 mt-1 rounded-md border border-border bg-popover py-1 shadow-md",
            isMobile ? "w-[min(90vw,280px)]" : "w-56",
          )}
        >
          {menuTitle && (
            <div className="px-3 py-1.5">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                {menuTitle}
              </p>
            </div>
          )}
          <div className={cn(menuTitle && "border-t border-border")} />

          {actions.map((action) => (
            <React.Fragment key={action.id}>
              {action.separator && <div className="my-1 border-t border-border" />}
              {renderAction(action)}
            </React.Fragment>
          ))}

          {actions.length === 0 && (
            <p className="px-3 py-4 text-center text-sm text-muted-foreground">{emptyMessage}</p>
          )}
        </ActionMenuList>
      )}
    </div>
  );
}

MosaicQuickActionsMenu.displayName = "MosaicQuickActionsMenu";
