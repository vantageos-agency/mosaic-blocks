import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { describeActionMenuKeyboard } from "../../__tests__/helpers/action-menu-keyboard.js";
import { MosaicDeviceProvider } from "../device-provider/MosaicDeviceProvider.js";
import { MosaicMemberList, type MosaicOrgRole } from "./MosaicOrgPanel.js";

const members = [{ id: "m2", name: "Bob", email: "bob@acme.com", role: "member" as const }];

const byRole = { admin: "Admin", member: "Member", owner: "Owner" };

function list(
  onChangeRole: (id: string, role: MosaicOrgRole) => void,
  onRemoveMember: (id: string) => void,
  adminLabel = "Admin",
) {
  return (
    <MosaicDeviceProvider>
      <MosaicMemberList
        members={members}
        onChangeRole={onChangeRole}
        onRemoveMember={onRemoveMember}
        roles={[
          { value: "admin", label: adminLabel },
          { value: "member", label: "Member" },
          { value: "owner", label: "Owner" },
        ]}
        searchPlaceholder="Search members"
        youLabel="you"
        memberActionsAriaLabel="Member actions"
        removeMemberLabel="Remove"
        emptyMessage="No members."
        inviteLabel="Invite"
        roleDescriptions={byRole}
        roleLabels={byRole}
        joinedLabel={(date) => `Joined ${date}`}
        makeRoleLabel={(label) => `Make ${label}`}
      />
    </MosaicDeviceProvider>
  );
}

const trigger = () => screen.getByRole("button", { name: "Member actions" });

describeActionMenuKeyboard("MosaicMemberList", () => {
  const onChangeRole = vi.fn();
  const onRemoveMember = vi.fn();
  return {
    element: list(onChangeRole, onRemoveMember),
    trigger,
    items: [
      { name: "Make Admin", spy: onChangeRole, args: ["m2", "admin"] },
      { name: "Make Owner", spy: onChangeRole, args: ["m2", "owner"] },
      { name: "Remove", spy: onRemoveMember, args: ["m2"] },
    ],
    typeahead: ["r", "Remove"],
  };
});

describe("MosaicMemberList — two roles with one label", () => {
  it("keeps them two items", async () => {
    const user = userEvent.setup();
    const onChangeRole = vi.fn();
    render(list(onChangeRole, vi.fn(), "Owner"));
    await user.click(trigger());
    const [first, second] = screen.getAllByRole("menuitem", { name: "Make Owner" });
    expect(document.activeElement).toBe(first);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(second);
    await user.keyboard("{Enter}");
    expect(onChangeRole).toHaveBeenCalledWith("m2", "owner");
  });
});
