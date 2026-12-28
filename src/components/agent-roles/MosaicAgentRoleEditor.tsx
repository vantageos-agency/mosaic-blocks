/**
 * MosaicAgentRoleEditor — list, create, edit and delete the agent tool roles
 * of an organisation.
 *
 * UI only. Roles, domains and tools are host data: the library knows no role,
 * domain or tool by name. The host wires `onCreate`, `onUpdate` and `onDelete`
 * to its own backend; each returns a promise, and a rejection is shown as a
 * refusal in the host's words (`describeRefusal`). A refused write keeps the
 * draft; a refused read (`loadRefusal`) is never shown as an empty list.
 *
 * A stored role may name a domain or a tool the host no longer lists: it is
 * shown, marked, and saved as it was unless the user removes it.
 *
 * No "use client" — prepend-use-client.mjs adds it to dist.
 * Design tokens: semantic classes only. Every visible string and accessible
 * name is a required prop.
 *
 * @example
 * <MosaicAgentRoleEditor
 *   roles={roles}
 *   domains={domains}
 *   tools={tools}
 *   onCreate={(input) => createRole(input)}
 *   onUpdate={(roleId, input) => updateRole({ roleId, patch: input })}
 *   onDelete={(roleId) => deleteRole({ roleId })}
 *   describeRefusal={(error) => messageFor(error)}
 *   labels={labels}
 * />
 */

import * as React from "react";
import { MosaicButton } from "../button/Button.js";
import { MosaicCallout } from "../callout/MosaicCallout.js";
import { MosaicDeleteConfirmationDialog } from "../delete-confirmation-dialog/MosaicDeleteConfirmationDialog.js";
import { MosaicEmptyState } from "../empty-state/MosaicEmptyState.js";
import { MosaicAgentRoleForm } from "./MosaicAgentRoleForm.js";
import type { MosaicAgentRole, MosaicAgentRoleInput } from "./agent-role-draft.js";

// ── Utility ───────────────────────────────────────────────────────────────────

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface MosaicAgentRoleDomain {
  id: string;
  label: string;
  description?: string;
}

export interface MosaicAgentRoleTool {
  /** The tool name a role stores in `add` and `remove`. */
  name: string;
  label?: string;
  description?: string;
  domainId: string;
  mode: "read" | "write";
}

export interface MosaicAgentRoleEditorLabels {
  /** Accessible name of the role list. */
  listLabel: string;
  createLabel: string;
  editLabel: string;
  editAriaLabel: (roleName: string) => string;
  deleteLabel: string;
  deleteAriaLabel: (roleName: string) => string;
  loadingLabel: string;
  emptyTitle: string;
  createTitle: string;
  editTitle: (roleName: string) => string;
  nameLabel: string;
  nameEmptyMessage: string;
  domainsHeading: string;
  readLabel: string;
  writeLabel: string;
  /** Marks a stored domain or tool the host no longer lists. */
  unknownLabel: string;
  removeUnknownDomainLabel: string;
  removeUnknownDomainAriaLabel: (domain: string) => string;
  addedToolsHeading: string;
  removedToolsHeading: string;
  /** Said when a tool is both added and removed. */
  removalWinsMessage: (toolNames: string[]) => string;
  saveLabel: string;
  savingLabel: string;
  cancelLabel: string;
  deleteTitle: (roleName: string) => string;
  /** Must say that agents bound to the role keep the binding and read it as deleted. */
  deleteDescription: (roleName: string) => string;
  deleteConfirmLabel: string;
}

export interface MosaicAgentRoleEditorProps {
  roles: MosaicAgentRole[];
  domains: MosaicAgentRoleDomain[];
  tools: MosaicAgentRoleTool[];
  onCreate: (input: MosaicAgentRoleInput) => Promise<unknown>;
  onUpdate: (roleId: string, input: MosaicAgentRoleInput) => Promise<unknown>;
  onDelete: (roleId: string) => Promise<unknown>;
  /** The host's words for an error thrown by one of the three writes. */
  describeRefusal: (error: unknown) => string;
  /** Reading the roles was refused or failed. Shown instead of the list. */
  loadRefusal?: string;
  isLoading?: boolean;
  labels: MosaicAgentRoleEditorLabels;
  className?: string;
  ref?: React.Ref<HTMLDivElement>;
}

/** Where the focus goes once the next render is on screen. */
type FocusTarget = { to: "name" | "submit" | "create" } | { to: "edit" | "delete"; roleId: string };

// ── Component ─────────────────────────────────────────────────────────────────

export function MosaicAgentRoleEditor({
  roles,
  domains,
  tools,
  onCreate,
  onUpdate,
  onDelete,
  describeRefusal,
  loadRefusal,
  isLoading,
  labels,
  className,
  ref,
}: MosaicAgentRoleEditorProps) {
  const [editing, setEditing] = React.useState<{
    key: number;
    role: MosaicAgentRole | null;
  } | null>(null);
  const [pending, setPending] = React.useState<"save" | "delete" | null>(null);
  const [saveFailure, setSaveFailure] = React.useState<{ error: unknown } | null>(null);
  const [deleteFailure, setDeleteFailure] = React.useState<{ error: unknown } | null>(null);
  const [toDelete, setToDelete] = React.useState<MosaicAgentRole | null>(null);
  const [focusTarget, setFocusTarget] = React.useState<FocusTarget | null>(null);
  // The state is read one render late; the ref stops a second submit at once.
  const busy = React.useRef(false);
  const opened = React.useRef(0);
  const nameRef = React.useRef<HTMLInputElement>(null);
  const submitRef = React.useRef<HTMLElement>(null);
  const createRef = React.useRef<HTMLElement>(null);
  const rowButtons = React.useRef(new Map<string, HTMLElement>());

  React.useEffect(() => {
    if (focusTarget === null) return;
    // After the dialog has handed the focus back, so that this choice stays.
    const timer = setTimeout(() => {
      if ("roleId" in focusTarget) {
        const button = rowButtons.current.get(`${focusTarget.to}:${focusTarget.roleId}`);
        (button ?? createRef.current)?.focus();
      } else if (focusTarget.to === "name") nameRef.current?.focus();
      else if (focusTarget.to === "submit") submitRef.current?.focus();
      else createRef.current?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, [focusTarget]);

  const rowRef = (kind: "edit" | "delete", roleId: string) => (node: HTMLElement | null) => {
    if (node) rowButtons.current.set(`${kind}:${roleId}`, node);
    else rowButtons.current.delete(`${kind}:${roleId}`);
  };

  function open(role: MosaicAgentRole | null) {
    setDeleteFailure(null);
    setFocusTarget({ to: "name" });
    if (editing !== null && (editing.role?.id ?? null) === (role?.id ?? null)) return;
    setSaveFailure(null);
    opened.current += 1;
    setEditing({ key: opened.current, role });
  }

  function close(role: MosaicAgentRole | null) {
    setEditing(null);
    setSaveFailure(null);
    setFocusTarget(role === null ? { to: "create" } : { to: "edit", roleId: role.id });
  }

  async function save(input: MosaicAgentRoleInput) {
    if (busy.current || editing === null) return;
    busy.current = true;
    setPending("save");
    setSaveFailure(null);
    setDeleteFailure(null);
    try {
      if (editing.role === null) await onCreate(input);
      else await onUpdate(editing.role.id, input);
      close(editing.role);
    } catch (error) {
      setSaveFailure({ error });
      setFocusTarget({ to: "submit" });
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  async function remove(role: MosaicAgentRole) {
    if (busy.current) return;
    busy.current = true;
    setPending("delete");
    setDeleteFailure(null);
    try {
      await onDelete(role.id);
      setEditing((current) => (current?.role?.id === role.id ? null : current));
      setFocusTarget({ to: "create" });
    } catch (error) {
      setDeleteFailure({ error });
      setFocusTarget({ to: "delete", roleId: role.id });
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  const disabled = pending !== null;
  const readable = loadRefusal === undefined && !isLoading;

  let list: React.ReactNode;
  if (loadRefusal !== undefined) {
    list = <MosaicCallout variant="warning" title={loadRefusal} />;
  } else if (isLoading) {
    list = (
      <output className="block py-6 text-center text-sm text-muted-foreground">
        {labels.loadingLabel}
      </output>
    );
  } else if (roles.length === 0) {
    list = <MosaicEmptyState title={labels.emptyTitle} />;
  } else {
    list = (
      <ul aria-label={labels.listLabel} className="flex min-w-0 flex-col gap-2">
        {roles.map((role) => (
          <li
            key={role.id}
            data-slot="agent-role-row"
            className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="min-w-0 break-words text-sm font-medium text-foreground [overflow-wrap:anywhere]">
              {role.name}
            </span>
            <span className="flex shrink-0 flex-wrap gap-2">
              <MosaicButton
                ref={rowRef("edit", role.id)}
                variant="outline"
                className="min-h-11 min-w-11"
                disabled={disabled}
                aria-label={labels.editAriaLabel(role.name)}
                onClick={() => open(role)}
              >
                {labels.editLabel}
              </MosaicButton>
              <MosaicButton
                ref={rowRef("delete", role.id)}
                variant="destructive"
                className="min-h-11 min-w-11"
                disabled={disabled}
                aria-label={labels.deleteAriaLabel(role.name)}
                onClick={() => setToDelete(role)}
              >
                {labels.deleteLabel}
              </MosaicButton>
            </span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div
      ref={ref}
      data-slot="agent-role-editor"
      className={cn("flex w-full min-w-0 flex-col gap-4", className)}
    >
      {readable ? (
        <MosaicButton
          ref={createRef}
          className="min-h-11 self-stretch sm:self-start"
          disabled={disabled}
          onClick={() => open(null)}
        >
          {labels.createLabel}
        </MosaicButton>
      ) : null}

      {deleteFailure ? (
        <MosaicCallout variant="warning" title={describeRefusal(deleteFailure.error)} />
      ) : null}

      {list}

      {editing ? (
        <MosaicAgentRoleForm
          key={editing.key}
          role={editing.role}
          domains={domains}
          tools={tools}
          labels={labels}
          pending={disabled}
          saving={pending === "save"}
          refusal={saveFailure ? describeRefusal(saveFailure.error) : null}
          onSubmit={save}
          onCancel={() => close(editing.role)}
          nameRef={nameRef}
          submitRef={submitRef}
        />
      ) : null}

      {toDelete ? (
        <MosaicDeleteConfirmationDialog
          open
          onOpenChange={(isOpen) => {
            if (!isOpen) setToDelete(null);
          }}
          onConfirm={() => remove(toDelete)}
          title={labels.deleteTitle(toDelete.name)}
          description={labels.deleteDescription(toDelete.name)}
          cancelLabel={labels.cancelLabel}
          confirmLabel={labels.deleteConfirmLabel}
        />
      ) : null}
    </div>
  );
}

MosaicAgentRoleEditor.displayName = "MosaicAgentRoleEditor";
