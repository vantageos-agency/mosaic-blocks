import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";

import { MosaicAgentRoleEditor } from "./MosaicAgentRoleEditor.js";
import type { MosaicAgentRoleEditorProps } from "./MosaicAgentRoleEditor.js";
import type { MosaicAgentRole } from "./agent-role-draft.js";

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
  nameEmptyMessage: "Give the role a name",
  domainsHeading: "Domains",
  readLabel: "Read",
  writeLabel: "Write",
  unknownLabel: "No longer available",
  removeUnknownDomainLabel: "Remove",
  removeUnknownDomainAriaLabel: (domain) => `Remove domain ${domain}`,
  addedToolsHeading: "Added tools",
  removedToolsHeading: "Removed tools",
  removalWinsMessage: (names) => `Removal wins for: ${names.join(", ")}`,
  saveLabel: "Save",
  savingLabel: "Saving",
  cancelLabel: "Cancel",
  deleteTitle: (name) => `Delete ${name}?`,
  deleteDescription: (name) =>
    `Agents bound to ${name} keep the binding and will read the role as deleted.`,
  deleteConfirmLabel: "Delete for good",
};

const roles: MosaicAgentRole[] = [
  {
    id: "accountant",
    name: "Accountant",
    domains: [{ domain: "billing", read: true, write: true }],
    add: [],
    remove: [],
  },
  {
    id: "long",
    name: "AnExtremelyLongRoleNameWithoutASingleSpaceThatMustStillFit",
    domains: [{ domain: "archive_that_the_host_no_longer_lists", read: true, write: false }],
    add: ["a_tool_that_the_host_no_longer_lists_at_all"],
    remove: ["send_invoice"],
  },
];

const refused = async () => {
  throw new Error("role-not-admin");
};

function Demo({
  refuseWrites = false,
  loadRefusal,
}: Partial<{
  refuseWrites: boolean;
  loadRefusal: string;
}>) {
  const [stored, setStored] = useState(roles);
  const [payload, setPayload] = useState("");
  return (
    <div className="p-3">
      <MosaicAgentRoleEditor
        roles={loadRefusal === undefined ? stored : []}
        loadRefusal={loadRefusal}
        domains={[
          { id: "billing", label: "Billing", description: "Invoices and payments" },
          { id: "support", label: "Support" },
        ]}
        tools={[
          { name: "send_invoice", label: "Send invoice", domainId: "billing", mode: "write" },
          { name: "read_ticket", label: "Read ticket", domainId: "support", mode: "read" },
        ]}
        onCreate={
          refuseWrites
            ? refused
            : async (input) => {
                setPayload(JSON.stringify(input));
                setStored((all) => [...all, { id: input.name, ...input }]);
              }
        }
        onUpdate={
          refuseWrites
            ? refused
            : async (roleId, input) => {
                setPayload(JSON.stringify(input));
                setStored((all) =>
                  all.map((role) => (role.id === roleId ? { id: roleId, ...input } : role)),
                );
              }
        }
        onDelete={
          refuseWrites
            ? refused
            : async (roleId) => setStored((all) => all.filter((role) => role.id !== roleId))
        }
        describeRefusal={(error) => `Refused: ${(error as Error).message}`}
        labels={labels}
      />
      <output data-testid="payload" className="block break-all text-xs text-muted-foreground">
        {payload}
      </output>
    </div>
  );
}

const meta = {
  title: "Components/MosaicAgentRoleEditor",
  component: MosaicAgentRoleEditor,
  parameters: { layout: "fullscreen" },
  tags: ["autodocs"],
} satisfies Meta<typeof MosaicAgentRoleEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

// The demo owns the data; these args only satisfy the component's required props.
const args: MosaicAgentRoleEditorProps = {
  roles,
  domains: [],
  tools: [],
  onCreate: refused,
  onUpdate: refused,
  onDelete: refused,
  describeRefusal: String,
  labels,
};

export const Default: Story = { args, render: () => <Demo /> };

export const WriteRefused: Story = { args, render: () => <Demo refuseWrites /> };

export const LoadRefused: Story = {
  args,
  render: () => <Demo loadRefusal="Refused: role-not-admin" />,
};
