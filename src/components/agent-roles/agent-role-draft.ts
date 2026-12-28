/**
 * agent-role-draft — the role shape and the pure edits of a role draft.
 *
 * The shape mirrors what an agent-roles store keeps; the blocks import neither
 * that store nor its backend. No React, no domain or tool name.
 */

/** One domain of a role. `read` and `write` are independent. */
export interface MosaicAgentRoleDomainGrant {
  domain: string;
  read: boolean;
  write: boolean;
}

/** The complete payload the editor hands to the host. */
export interface MosaicAgentRoleInput {
  name: string;
  domains: MosaicAgentRoleDomainGrant[];
  /** Tool names added to what the domains give. */
  add: string[];
  /** Tool names taken away. Removal wins over addition. */
  remove: string[];
}

/** A stored role. */
export interface MosaicAgentRole extends MosaicAgentRoleInput {
  id: string;
}

/** Outcome of the lookup of an existing agent's role. */
export type MosaicAgentCurrentRole =
  | { status: "resolved"; id: string; name: string }
  | { status: "absent"; cause: "unassigned" | "deleted" }
  | { status: "unresolved" };

/** A deep copy of the role, so that no edit and no later prop change is shared. */
export function draftFromRole(role: MosaicAgentRole | null): MosaicAgentRoleInput {
  if (role === null) return { name: "", domains: [], add: [], remove: [] };
  return {
    name: role.name,
    domains: role.domains.map((grant) => ({ ...grant })),
    add: [...role.add],
    remove: [...role.remove],
  };
}

export function setGrant(
  grants: MosaicAgentRoleDomainGrant[],
  domain: string,
  mode: "read" | "write",
  on: boolean,
): MosaicAgentRoleDomainGrant[] {
  if (!grants.some((grant) => grant.domain === domain)) {
    return [...grants, { domain, read: false, write: false, [mode]: on }];
  }
  return grants.map((grant) => (grant.domain === domain ? { ...grant, [mode]: on } : grant));
}

export function toggleName(names: string[], name: string, on: boolean): string[] {
  if (!on) return names.filter((other) => other !== name);
  return names.includes(name) ? names : [...names, name];
}

/**
 * A domain the host knows is left out when it grants neither read nor write.
 * A domain the host does not know is sent as it is: only the user removes it.
 */
export function payloadFromDraft(
  draft: MosaicAgentRoleInput,
  knownDomains: ReadonlySet<string>,
): MosaicAgentRoleInput {
  return {
    name: draft.name.trim(),
    domains: draft.domains.filter(
      (grant) => grant.read || grant.write || !knownDomains.has(grant.domain),
    ),
    add: draft.add,
    remove: draft.remove,
  };
}
