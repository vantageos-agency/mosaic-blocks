import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { MosaicAgentRoleEditor } from "./MosaicAgentRoleEditor.js";
import type { MosaicAgentRoleEditorProps } from "./MosaicAgentRoleEditor.js";

const labels: MosaicAgentRoleEditorProps["labels"] = {
  listLabel: "Roles",
  createLabel: "New role",
  editLabel: "Edit",
  editAriaLabel: (name) => `Edit role ${name}`,
  deleteLabel: "Delete",
  deleteAriaLabel: (name) => `Delete role ${name}`,
  loadingLabel: "Loading roles",
  emptyTitle: "No role yet",
  createTitle: "Create a role",
  editTitle: (name) => `Editing ${name}`,
  nameLabel: "Role name",
  nameEmptyMessage: "A name is needed",
  domainsHeading: "Domains",
  readLabel: "Read",
  writeLabel: "Write",
  unknownLabel: "No longer available",
  removeUnknownDomainLabel: "Remove",
  removeUnknownDomainAriaLabel: (domain) => `Remove domain ${domain}`,
  addedToolsHeading: "Added tools",
  removedToolsHeading: "Removed tools",
  removalWinsMessage: (names) => `Removal wins for ${names.join(", ")}`,
  saveLabel: "Save",
  savingLabel: "Saving",
  cancelLabel: "Cancel",
  deleteTitle: (name) => `Delete ${name}?`,
  deleteDescription: (name) => `Agents bound to ${name} keep the binding and read it as deleted`,
  deleteConfirmLabel: "Delete for good",
};

const domains = [
  { id: "billing", label: "Billing" },
  { id: "support", label: "Support", description: "Tickets" },
];
const tools = [
  { name: "send_invoice", label: "Send invoice", domainId: "billing", mode: "write" as const },
  { name: "read_ticket", domainId: "support", mode: "read" as const },
];
const clerk = {
  id: "r1",
  name: "Clerk",
  domains: [{ domain: "billing", read: true, write: false }],
  add: [],
  remove: [],
};
const legacy = {
  id: "r2",
  name: "Legacy",
  domains: [
    { domain: "archive", read: false, write: true },
    { domain: "support", read: true, write: false },
  ],
  add: ["old_export", "send_invoice"],
  remove: ["old_purge"],
};

const refusal = (reason: string) => Object.assign(new Error("refused"), { data: { reason } });

function deferred() {
  let resolve: () => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup(props: Partial<MosaicAgentRoleEditorProps> = {}) {
  const all: MosaicAgentRoleEditorProps = {
    roles: [clerk, legacy],
    domains,
    tools,
    onCreate: vi.fn(async () => {}),
    onUpdate: vi.fn(async () => {}),
    onDelete: vi.fn(async () => {}),
    describeRefusal: (error) => `Refused: ${(error as { data: { reason: string } }).data.reason}`,
    labels,
    ...props,
  };
  const user = userEvent.setup();
  const view = render(<MosaicAgentRoleEditor {...all} />);
  const rerender = (next: Partial<MosaicAgentRoleEditorProps>) =>
    view.rerender(<MosaicAgentRoleEditor {...all} {...next} />);
  return { user, props: all, rerender };
}

type User = ReturnType<typeof userEvent.setup>;
const box = (name: string) => screen.getByRole("checkbox", { name });
const button = (name: string) => screen.getByRole("button", { name });
const nameField = () => screen.getByRole("textbox", { name: "Role name" });

async function openCreate(user: User, name: string) {
  await user.click(button("New role"));
  await user.type(nameField(), name);
}

describe("MosaicAgentRoleEditor payload", () => {
  it("sends a read-only domain, the name trimmed, and nothing for an untouched domain", async () => {
    const { user, props } = setup();
    await openCreate(user, "  Reader  ");
    await user.click(box("Billing Read"));
    await user.click(button("Save"));
    expect(props.onCreate).toHaveBeenCalledWith({
      name: "Reader",
      domains: [{ domain: "billing", read: true, write: false }],
      add: [],
      remove: [],
    });
  });

  it("keeps write without read", async () => {
    const { user, props } = setup();
    await openCreate(user, "Writer");
    await user.click(box("Support Write"));
    await user.click(button("Save"));
    expect(props.onCreate).toHaveBeenCalledWith(
      expect.objectContaining({ domains: [{ domain: "support", read: false, write: true }] }),
    );
  });

  it("leaves out a domain unticked again", async () => {
    const { user, props } = setup();
    await user.click(button("Edit role Clerk"));
    await user.click(box("Billing Read"));
    await user.click(button("Save"));
    expect(props.onUpdate).toHaveBeenCalledWith("r1", {
      name: "Clerk",
      domains: [],
      add: [],
      remove: [],
    });
  });

  it("sends the added and removed tools", async () => {
    const { user, props } = setup();
    await openCreate(user, "Tools");
    await user.click(box("Added tools Send invoice"));
    await user.click(box("Removed tools read_ticket"));
    await user.click(button("Save"));
    expect(props.onCreate).toHaveBeenCalledWith({
      name: "Tools",
      domains: [],
      add: ["send_invoice"],
      remove: ["read_ticket"],
    });
  });
});

describe("MosaicAgentRoleEditor keeps what the host no longer knows", () => {
  it("shows an unknown domain and unknown tools, marked, and saves them untouched", async () => {
    const { user, props } = setup();
    await user.click(button("Edit role Legacy"));
    expect(box("archive Write").getAttribute("aria-checked")).toBe("true");
    expect(box("archive Read").getAttribute("aria-checked")).not.toBe("true");
    expect(box("Added tools old_export").getAttribute("aria-checked")).toBe("true");
    expect(box("Removed tools old_purge").getAttribute("aria-checked")).toBe("true");
    expect(screen.getAllByText("No longer available")).toHaveLength(3);
    await user.click(button("Save"));
    const { id, ...stored } = legacy;
    expect(props.onUpdate).toHaveBeenCalledWith(id, stored);
  });

  it("lets the user remove them", async () => {
    const { user, props } = setup();
    await user.click(button("Edit role Legacy"));
    await user.click(button("Remove domain archive"));
    await user.click(box("Added tools old_export"));
    await user.click(box("Removed tools old_purge"));
    await user.click(button("Save"));
    expect(props.onUpdate).toHaveBeenCalledWith("r2", {
      name: "Legacy",
      domains: [{ domain: "support", read: true, write: false }],
      add: ["send_invoice"],
      remove: [],
    });
  });

  it("says removal wins for a tool in both lists and changes neither", async () => {
    const { user, props } = setup();
    await openCreate(user, "Both");
    expect(screen.queryByText(/Removal wins/)).toBeNull();
    await user.click(box("Added tools Send invoice"));
    await user.click(box("Removed tools Send invoice"));
    expect(screen.getByText("Removal wins for Send invoice")).toBeTruthy();
    await user.click(button("Save"));
    expect(props.onCreate).toHaveBeenCalledWith(
      expect.objectContaining({ add: ["send_invoice"], remove: ["send_invoice"] }),
    );
  });
});

describe("MosaicAgentRoleEditor name, pending and refusals", () => {
  it("does not submit an empty name and says why on the field", async () => {
    const { user, props } = setup();
    await openCreate(user, "   ");
    await user.click(button("Save"));
    expect(props.onCreate).not.toHaveBeenCalled();
    expect(nameField().getAttribute("aria-invalid")).toBe("true");
    expect(
      document.getElementById(nameField().getAttribute("aria-describedby") ?? "")?.textContent,
    ).toBe("A name is needed");
    expect(document.activeElement).toBe(nameField());
  });

  it("disables the controls while saving and submits once", async () => {
    const wait = deferred();
    const onCreate = vi.fn(() => wait.promise);
    const { user } = setup({ onCreate });
    await openCreate(user, "Slow{Enter}");
    expect((button("Saving") as HTMLButtonElement).disabled).toBe(true);
    expect((button("Cancel") as HTMLButtonElement).disabled).toBe(true);
    expect((button("New role") as HTMLButtonElement).disabled).toBe(true);
    expect((button("Edit role Clerk") as HTMLButtonElement).disabled).toBe(true);
    expect((button("Delete role Clerk") as HTMLButtonElement).disabled).toBe(true);
    expect((nameField() as HTMLButtonElement).disabled).toBe(true);
    expect(box("Billing Read").getAttribute("aria-disabled")).toBe("true");
    await user.type(nameField(), "{Enter}");
    await user.click(button("Saving"));
    expect(onCreate).toHaveBeenCalledTimes(1);
    await act(async () => wait.resolve());
    expect(screen.queryByRole("textbox", { name: "Role name" })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(button("New role")));
  });

  it("submits once for two submits fired in the same tick", async () => {
    const onCreate = vi.fn(() => deferred().promise);
    const { user } = setup({ onCreate });
    await openCreate(user, "Twice");
    const form = nameField().closest("form") as HTMLFormElement;
    act(() => {
      form.requestSubmit();
      form.requestSubmit();
    });
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it("shows a refused create and keeps the draft as typed", async () => {
    const onCreate = vi.fn(async () => {
      throw refusal("role-not-admin");
    });
    const { user } = setup({ onCreate });
    await openCreate(user, "  Boss ");
    await user.click(box("Billing Write"));
    await user.click(button("Save"));
    expect((await screen.findByRole("alert")).textContent).toContain("Refused: role-not-admin");
    expect((nameField() as HTMLInputElement).value).toBe("  Boss ");
    expect(box("Billing Write").getAttribute("aria-checked")).toBe("true");
  });

  it("shows a refused update and keeps the draft", async () => {
    const onUpdate = vi.fn(async () => {
      throw refusal("name-taken");
    });
    const { user } = setup({ onUpdate });
    await user.click(button("Edit role Clerk"));
    await user.clear(nameField());
    await user.type(nameField(), "Legacy");
    await user.click(button("Save"));
    expect((await screen.findByRole("alert")).textContent).toContain("Refused: name-taken");
    expect((nameField() as HTMLInputElement).value).toBe("Legacy");
  });

  it("asks before deleting, naming the role, and cancelling deletes nothing", async () => {
    const { user, props } = setup();
    await user.click(button("Delete role Clerk"));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain("Delete Clerk?");
    expect(dialog.textContent).toContain("Agents bound to Clerk keep the binding");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(props.onDelete).not.toHaveBeenCalled();
  });

  it("deletes on confirmation and moves focus to the create button", async () => {
    const { user, props } = setup();
    await user.click(button("Delete role Clerk"));
    await user.click(button("Delete for good"));
    expect(props.onDelete).toHaveBeenCalledWith("r1");
    await waitFor(() => expect(document.activeElement).toBe(button("New role")));
  });

  it("shows a refused delete and keeps the role listed", async () => {
    const onDelete = vi.fn(async () => {
      throw refusal("role-not-admin");
    });
    const { user } = setup({ onDelete });
    await user.click(button("Delete role Clerk"));
    await user.click(button("Delete for good"));
    expect((await screen.findByRole("alert")).textContent).toContain("Refused: role-not-admin");
    expect((button("Delete role Clerk") as HTMLButtonElement).disabled).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(button("Delete role Clerk")));
  });
});

describe("MosaicAgentRoleEditor list states, draft and focus", () => {
  it("shows a read refusal instead of the list, never the empty state", () => {
    setup({ roles: [], loadRefusal: "You may not read the roles" });
    expect(screen.getByRole("alert").textContent).toContain("You may not read the roles");
    expect(screen.queryByText("No role yet")).toBeNull();
    expect(screen.queryByRole("list", { name: "Roles" })).toBeNull();
    expect(screen.queryByRole("button", { name: "New role" })).toBeNull();
  });

  it("has a loading state distinct from the empty one", () => {
    setup({ roles: [], isLoading: true });
    expect(screen.getByRole("status").textContent).toContain("Loading roles");
    expect(screen.queryByText("No role yet")).toBeNull();
  });

  it("says when the organisation has no role", () => {
    setup({ roles: [] });
    expect(screen.getByText("No role yet")).toBeTruthy();
  });

  it("does not overwrite the draft when the roles prop changes", async () => {
    const { user, rerender } = setup();
    await user.click(button("Edit role Clerk"));
    await user.type(nameField(), " draft");
    rerender({ roles: [{ ...clerk, name: "Renamed elsewhere", domains: [] }, legacy] });
    expect((nameField() as HTMLInputElement).value).toBe("Clerk draft");
    expect(box("Billing Read").getAttribute("aria-checked")).toBe("true");
  });

  it("starts from the other role when one is opened", async () => {
    const { user } = setup();
    await user.click(button("Edit role Clerk"));
    await user.type(nameField(), " draft");
    await user.click(button("Edit role Legacy"));
    expect((nameField() as HTMLInputElement).value).toBe("Legacy");
  });

  it("moves focus to the name on open and back to the opener on close", async () => {
    const { user } = setup();
    button("Edit role Clerk").focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(document.activeElement).toBe(nameField()));
    await user.click(button("Cancel"));
    await waitFor(() => expect(document.activeElement).toBe(button("Edit role Clerk")));
  });
});
