/**
 * MosaicAgentRolePicker — choose exactly one role for an agent, and say which
 * role an existing agent has.
 *
 * UI only: the roles are host data and the host assigns the chosen one. The
 * four lookup outcomes each have their own host text; a lookup that failed
 * ("unresolved") is never worded as "no role" by the component. A refused read
 * (`loadRefusal`) is never shown as an organisation without roles.
 *
 * No "use client" — prepend-use-client.mjs adds it to dist.
 * Design tokens: semantic classes only. Every visible string is a required prop.
 *
 * @example
 * <MosaicAgentRolePicker
 *   roles={roles}
 *   value={roleId}
 *   onValueChange={setRoleId}
 *   name="roleId"
 *   required
 *   labels={labels}
 * />
 */

import * as React from "react";
import { MosaicCallout } from "../callout/MosaicCallout.js";
import { MosaicEmptyState } from "../empty-state/MosaicEmptyState.js";
import { MosaicRadioGroup, MosaicRadioGroupItem } from "../radio-group/MosaicRadioGroup.js";
import type { MosaicAgentCurrentRole, MosaicAgentRole } from "./agent-role-draft.js";

// ── Utility ───────────────────────────────────────────────────────────────────

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface MosaicAgentRolePickerLabels {
  /** Visible heading and accessible name of the choice. */
  groupLabel: string;
  loadingLabel: string;
  emptyMessage: string;
  currentResolved: (roleName: string) => string;
  currentUnassigned: string;
  currentDeleted: string;
  currentUnresolved: string;
}

export interface MosaicAgentRolePickerProps {
  roles: Pick<MosaicAgentRole, "id" | "name">[];
  /** The chosen role, null while none is. */
  value: string | null;
  onValueChange: (roleId: string) => void;
  /** Form field name the chosen role id is submitted under. */
  name?: string;
  required?: boolean;
  disabled?: boolean;
  /** The role an existing agent has. Leave out when the agent is being created. */
  currentRole?: MosaicAgentCurrentRole;
  /** Reading the roles was refused or failed. Shown instead of the choices. */
  loadRefusal?: string;
  /** Assigning the role was refused or failed. */
  refusal?: string;
  isLoading?: boolean;
  labels: MosaicAgentRolePickerLabels;
  className?: string;
  ref?: React.Ref<HTMLDivElement>;
}

function currentRoleText(
  current: MosaicAgentCurrentRole,
  labels: MosaicAgentRolePickerLabels,
): string {
  switch (current.status) {
    case "resolved":
      return labels.currentResolved(current.name);
    case "absent":
      return current.cause === "deleted" ? labels.currentDeleted : labels.currentUnassigned;
    case "unresolved":
      return labels.currentUnresolved;
  }
}

// ── Component ─────────────────────────────────────────────────────────────────

export function MosaicAgentRolePicker({
  roles,
  value,
  onValueChange,
  name,
  required,
  disabled,
  currentRole,
  loadRefusal,
  refusal,
  isLoading,
  labels,
  className,
  ref,
}: MosaicAgentRolePickerProps) {
  const headingId = React.useId();

  let choices: React.ReactNode;
  if (loadRefusal !== undefined) {
    choices = <MosaicCallout variant="warning" title={loadRefusal} />;
  } else if (isLoading) {
    choices = (
      <output className="block py-6 text-center text-sm text-muted-foreground">
        {labels.loadingLabel}
      </output>
    );
  } else if (roles.length === 0) {
    choices = <MosaicEmptyState title={labels.emptyMessage} />;
  } else {
    choices = (
      <MosaicRadioGroup
        aria-labelledby={headingId}
        name={name}
        required={required}
        disabled={disabled}
        value={value}
        onValueChange={(next) => onValueChange(next as string)}
      >
        {roles.map((role) => (
          <MosaicRadioGroupItem
            key={role.id}
            value={role.id}
            className="min-h-11 min-w-0 rounded-md border border-border px-3 text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring data-[checked]:border-foreground"
          >
            <span className="min-w-0 break-words [overflow-wrap:anywhere]">{role.name}</span>
          </MosaicRadioGroupItem>
        ))}
      </MosaicRadioGroup>
    );
  }

  return (
    <div
      ref={ref}
      data-slot="agent-role-picker"
      className={cn("flex w-full min-w-0 flex-col gap-3", className)}
    >
      <span id={headingId} className="text-sm font-semibold text-foreground">
        {labels.groupLabel}
      </span>
      {currentRole ? (
        <p
          data-slot="agent-role-picker-current"
          data-status={currentRole.status}
          data-role-id={currentRole.status === "resolved" ? currentRole.id : undefined}
          className="break-words text-sm text-muted-foreground"
        >
          {currentRoleText(currentRole, labels)}
        </p>
      ) : null}
      {refusal !== undefined ? <MosaicCallout variant="warning" title={refusal} /> : null}
      {choices}
    </div>
  );
}

MosaicAgentRolePicker.displayName = "MosaicAgentRolePicker";
