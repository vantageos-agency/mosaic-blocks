/**
 * MosaicAgentRoleForm — the create and edit form of MosaicAgentRoleEditor.
 * Internal: not exported from the package.
 *
 * Holds the draft, taken once from the role it was opened with: a later change
 * of the host's data never overwrites what the user is typing.
 */

import * as React from "react";
import { MosaicButton } from "../button/Button.js";
import { MosaicCallout } from "../callout/MosaicCallout.js";
import { MosaicCheckbox } from "../checkbox/MosaicCheckbox.js";
import { MosaicInput } from "../input/MosaicInput.js";
import type { MosaicAgentRoleEditorProps } from "./MosaicAgentRoleEditor.js";
import {
  type MosaicAgentRole,
  type MosaicAgentRoleInput,
  draftFromRole,
  payloadFromDraft,
  setGrant,
  toggleName,
} from "./agent-role-draft.js";

export interface MosaicAgentRoleFormProps
  extends Pick<MosaicAgentRoleEditorProps, "domains" | "tools" | "labels"> {
  /** The role the form was opened with, null to create one. */
  role: MosaicAgentRole | null;
  pending: boolean;
  saving: boolean;
  /** The host's words for the last refused save. */
  refusal: string | null;
  onSubmit: (input: MosaicAgentRoleInput) => void;
  onCancel: () => void;
  nameRef: React.RefObject<HTMLInputElement | null>;
  submitRef: React.RefObject<HTMLElement | null>;
}

const touchRow = "flex min-h-11 min-w-0 cursor-pointer items-center gap-2 text-sm text-foreground";

/** One of the two boxes of a domain. Its name is the domain, then the mode. */
function GrantBox({
  rowId,
  mode,
  text,
  checked,
  disabled,
  onChange,
}: {
  rowId: string;
  mode: "read" | "write";
  text: string;
  checked: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}) {
  const textId = `${rowId}-${mode}`;
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the checkbox primitive inside is the control
    <label className={touchRow}>
      <MosaicCheckbox
        aria-labelledby={`${rowId} ${textId}`}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
      <span id={textId}>{text}</span>
    </label>
  );
}

/** The added or the removed tools, every known tool offered. */
function ToolList({
  list,
  heading,
  selected,
  initial,
  tools,
  domains,
  labels,
  disabled,
  onToggle,
}: Pick<MosaicAgentRoleEditorProps, "tools" | "domains" | "labels"> & {
  list: "add" | "remove";
  heading: string;
  selected: string[];
  initial: string[];
  disabled: boolean;
  onToggle: (name: string, on: boolean) => void;
}) {
  const headingId = React.useId();
  const toolByName = new Map(tools.map((tool) => [tool.name, tool]));
  const domainLabel = new Map(domains.map((domain) => [domain.id, domain.label]));
  // Names the host does not know stay listed while the form is open, so an
  // untick can be taken back.
  const unknown = [...new Set([...initial, ...selected])].filter((name) => !toolByName.has(name));
  const names = [...tools.map((tool) => tool.name), ...unknown];
  return (
    <fieldset
      data-slot={`agent-role-tools-${list}`}
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col"
    >
      <legend id={headingId} className="text-sm font-semibold text-foreground">
        {heading}
      </legend>
      {names.map((name, index) => {
        const tool = toolByName.get(name);
        const textId = `${headingId}-${index}`;
        return (
          // biome-ignore lint/a11y/noLabelWithoutControl: the checkbox primitive inside is the control
          <label key={name} className={touchRow}>
            <MosaicCheckbox
              aria-labelledby={`${headingId} ${textId}`}
              checked={selected.includes(name)}
              disabled={disabled}
              onCheckedChange={(on) => onToggle(name, on)}
            />
            <span className="flex min-w-0 flex-col break-words">
              <span id={textId}>{tool?.label ?? name}</span>
              {tool ? (
                <span className="text-xs text-muted-foreground">
                  {domainLabel.get(tool.domainId) ?? tool.domainId} ·{" "}
                  {tool.mode === "read" ? labels.readLabel : labels.writeLabel}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">{labels.unknownLabel}</span>
              )}
              {tool?.description ? (
                <span className="text-xs text-muted-foreground">{tool.description}</span>
              ) : null}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

export function MosaicAgentRoleForm({
  role,
  domains,
  tools,
  labels,
  pending,
  saving,
  refusal,
  onSubmit,
  onCancel,
  nameRef,
  submitRef,
}: MosaicAgentRoleFormProps) {
  const uid = React.useId();
  const [initial] = React.useState(() => draftFromRole(role));
  const [draft, setDraft] = React.useState(initial);
  const [nameEmpty, setNameEmpty] = React.useState(false);

  const knownDomains = new Set(domains.map((domain) => domain.id));
  const unknownGrants = draft.domains.filter((grant) => !knownDomains.has(grant.domain));
  const toolByName = new Map(tools.map((tool) => [tool.name, tool]));
  const conflicts = draft.add
    .filter((name) => draft.remove.includes(name))
    .map((name) => toolByName.get(name)?.label ?? name);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (draft.name.trim().length === 0) {
      setNameEmpty(true);
      nameRef.current?.focus();
      return;
    }
    onSubmit(payloadFromDraft(draft, knownDomains));
  }

  const titleId = `${uid}-title`;
  const nameId = `${uid}-name`;
  const nameErrorId = `${uid}-name-error`;

  return (
    <form
      data-slot="agent-role-form"
      aria-labelledby={titleId}
      noValidate
      onSubmit={submit}
      className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-card p-3 sm:p-4"
    >
      <h3 id={titleId} className="break-words text-base font-semibold text-foreground">
        {role === null ? labels.createTitle : labels.editTitle(role.name)}
      </h3>

      <div className="flex min-w-0 flex-col gap-1">
        <label htmlFor={nameId} className="text-sm font-medium text-foreground">
          {labels.nameLabel}
        </label>
        <MosaicInput
          id={nameId}
          ref={nameRef}
          className="min-h-11"
          value={draft.name}
          disabled={pending}
          aria-required="true"
          aria-invalid={nameEmpty}
          aria-describedby={nameEmpty ? nameErrorId : undefined}
          onChange={(event) => {
            const name = event.currentTarget.value;
            setDraft((d) => ({ ...d, name }));
            if (name.trim().length > 0) setNameEmpty(false);
          }}
        />
        {nameEmpty ? (
          <p id={nameErrorId} role="alert" className="text-sm text-destructive">
            {labels.nameEmptyMessage}
          </p>
        ) : null}
      </div>

      <fieldset data-slot="agent-role-domains" className="flex min-w-0 flex-col gap-2">
        <legend className="text-sm font-semibold text-foreground">{labels.domainsHeading}</legend>
        {domains.map((domain, index) => {
          const rowId = `${uid}-domain-${index}`;
          const grant = draft.domains.find((g) => g.domain === domain.id);
          return (
            <div key={domain.id} className="flex min-w-0 flex-col break-words">
              <span id={rowId} className="text-sm font-medium text-foreground">
                {domain.label}
              </span>
              {domain.description ? (
                <span className="text-xs text-muted-foreground">{domain.description}</span>
              ) : null}
              <div className="flex flex-wrap gap-x-6">
                <GrantBox
                  rowId={rowId}
                  mode="read"
                  text={labels.readLabel}
                  checked={grant?.read ?? false}
                  disabled={pending}
                  onChange={(on) =>
                    setDraft((d) => ({ ...d, domains: setGrant(d.domains, domain.id, "read", on) }))
                  }
                />
                <GrantBox
                  rowId={rowId}
                  mode="write"
                  text={labels.writeLabel}
                  checked={grant?.write ?? false}
                  disabled={pending}
                  onChange={(on) =>
                    setDraft((d) => ({
                      ...d,
                      domains: setGrant(d.domains, domain.id, "write", on),
                    }))
                  }
                />
              </div>
            </div>
          );
        })}
        {unknownGrants.map((grant, index) => {
          const rowId = `${uid}-unknown-${index}`;
          return (
            <div key={grant.domain} className="flex min-w-0 flex-col break-words">
              <span id={rowId} className="text-sm font-medium text-foreground">
                {grant.domain}
              </span>
              <span className="text-xs text-muted-foreground">{labels.unknownLabel}</span>
              <div className="flex flex-wrap items-center gap-x-6">
                <GrantBox
                  rowId={rowId}
                  mode="read"
                  text={labels.readLabel}
                  checked={grant.read}
                  disabled={true}
                  onChange={(on) =>
                    setDraft((d) => ({
                      ...d,
                      domains: setGrant(d.domains, grant.domain, "read", on),
                    }))
                  }
                />
                <GrantBox
                  rowId={rowId}
                  mode="write"
                  text={labels.writeLabel}
                  checked={grant.write}
                  disabled={true}
                  onChange={(on) =>
                    setDraft((d) => ({
                      ...d,
                      domains: setGrant(d.domains, grant.domain, "write", on),
                    }))
                  }
                />
                <MosaicButton
                  variant="outline"
                  className="min-h-11"
                  disabled={pending}
                  aria-label={labels.removeUnknownDomainAriaLabel(grant.domain)}
                  onClick={() => {
                    setDraft((d) => ({
                      ...d,
                      domains: d.domains.filter((g) => g.domain !== grant.domain),
                    }));
                    // The button leaves with its row.
                    nameRef.current?.focus();
                  }}
                >
                  {labels.removeUnknownDomainLabel}
                </MosaicButton>
              </div>
            </div>
          );
        })}
      </fieldset>

      <ToolList
        list="add"
        heading={labels.addedToolsHeading}
        selected={draft.add}
        initial={initial.add}
        tools={tools}
        domains={domains}
        labels={labels}
        disabled={pending}
        onToggle={(name, on) => setDraft((d) => ({ ...d, add: toggleName(d.add, name, on) }))}
      />
      <ToolList
        list="remove"
        heading={labels.removedToolsHeading}
        selected={draft.remove}
        initial={initial.remove}
        tools={tools}
        domains={domains}
        labels={labels}
        disabled={pending}
        onToggle={(name, on) => setDraft((d) => ({ ...d, remove: toggleName(d.remove, name, on) }))}
      />

      {conflicts.length > 0 ? (
        <MosaicCallout variant="info" title={labels.removalWinsMessage(conflicts)} />
      ) : null}

      {refusal !== null ? <MosaicCallout variant="warning" title={refusal} /> : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <MosaicButton variant="outline" className="min-h-11" disabled={pending} onClick={onCancel}>
          {labels.cancelLabel}
        </MosaicButton>
        <MosaicButton ref={submitRef} type="submit" className="min-h-11" disabled={pending}>
          {saving ? labels.savingLabel : labels.saveLabel}
        </MosaicButton>
      </div>
    </form>
  );
}
