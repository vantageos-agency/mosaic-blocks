import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { MosaicAgentRolePicker } from "./MosaicAgentRolePicker.js";
import type { MosaicAgentRolePickerProps } from "./MosaicAgentRolePicker.js";

const labels: MosaicAgentRolePickerProps["labels"] = {
  groupLabel: "Role of the agent",
  loadingLabel: "Loading roles",
  emptyMessage: "This organisation has no role",
  currentResolved: (name) => `Current role: ${name}`,
  currentUnassigned: "No role assigned",
  currentDeleted: "The assigned role was deleted",
  currentUnresolved: "The current role could not be read",
};

const roles = [
  { id: "r1", name: "Clerk" },
  { id: "r2", name: "Manager" },
];

function Controlled({
  onChange,
  ...props
}: Partial<MosaicAgentRolePickerProps> & { onChange?: (id: string) => void }) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <MosaicAgentRolePicker
      roles={roles}
      labels={labels}
      {...props}
      value={value}
      onValueChange={(id) => {
        setValue(id);
        onChange?.(id);
      }}
    />
  );
}

const radio = (name: string) => screen.getByRole("radio", { name });

describe("MosaicAgentRolePicker", () => {
  it("chooses exactly one role", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    expect(screen.getByRole("radiogroup", { name: "Role of the agent" })).toBeTruthy();
    await user.click(radio("Clerk"));
    await user.click(radio("Manager"));
    expect(radio("Manager").getAttribute("aria-checked")).toBe("true");
    expect(radio("Clerk").getAttribute("aria-checked")).not.toBe("true");
    expect(onChange).toHaveBeenLastCalledWith("r2");
  });

  it("is usable from the keyboard", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    await user.tab();
    expect(document.activeElement).toBe(radio("Clerk"));
    await user.keyboard("{ArrowDown}");
    expect(onChange).toHaveBeenLastCalledWith("r2");
  });

  it("carries the choice into a form under its name", async () => {
    const user = userEvent.setup();
    render(
      <form aria-label="agent">
        <Controlled name="roleId" required />
      </form>,
    );
    expect(screen.getByRole("radiogroup").getAttribute("aria-required")).toBe("true");
    await user.click(radio("Manager"));
    const form = screen.getByRole("form") as HTMLFormElement;
    expect(new FormData(form).get("roleId")).toBe("r2");
  });

  it.each([
    [{ status: "resolved", id: "r1", name: "Clerk" }, "Current role: Clerk"],
    [{ status: "absent", cause: "unassigned" }, "No role assigned"],
    [{ status: "absent", cause: "deleted" }, "The assigned role was deleted"],
    [{ status: "unresolved" }, "The current role could not be read"],
  ] as const)("says the current role state %o", (currentRole, text) => {
    render(<Controlled currentRole={currentRole} />);
    expect(screen.getByText(text)).toBeTruthy();
    const all = [
      "Current role: Clerk",
      "No role assigned",
      "The assigned role was deleted",
      "The current role could not be read",
    ];
    for (const other of all.filter((t) => t !== text)) expect(screen.queryByText(other)).toBeNull();
  });

  it("shows a read refusal instead of the roles and never the empty text", () => {
    render(<Controlled roles={[]} loadRefusal="You may not read the roles" />);
    expect(screen.getByRole("alert").textContent).toContain("You may not read the roles");
    expect(screen.queryByText("This organisation has no role")).toBeNull();
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });

  it("says when the organisation has no role", () => {
    render(<Controlled roles={[]} />);
    expect(screen.getByText("This organisation has no role")).toBeTruthy();
  });

  it("has a loading state", () => {
    render(<Controlled roles={[]} isLoading />);
    expect(screen.getByRole("status").textContent).toContain("Loading roles");
    expect(screen.queryByText("This organisation has no role")).toBeNull();
  });

  it("shows a failed assignment and keeps the choices", () => {
    render(<Controlled refusal="Only an administrator can assign a role" />);
    expect(screen.getByRole("alert").textContent).toContain(
      "Only an administrator can assign a role",
    );
    expect(screen.getAllByRole("radio")).toHaveLength(2);
  });
});
