import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";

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
  { id: "accountant", name: "Accountant" },
  { id: "support", name: "Support desk" },
  { id: "long", name: "AnExtremelyLongRoleNameWithoutASingleSpaceThatMustStillFit" },
];

function Demo(props: MosaicAgentRolePickerProps) {
  const [value, setValue] = useState(props.value);
  return (
    <div className="p-3">
      <MosaicAgentRolePicker {...props} value={value} onValueChange={setValue} />
      <output data-testid="picked">{value}</output>
    </div>
  );
}

const meta = {
  title: "Components/MosaicAgentRolePicker",
  component: MosaicAgentRolePicker,
  parameters: { layout: "fullscreen" },
  tags: ["autodocs"],
  render: (args) => <Demo {...args} />,
} satisfies Meta<typeof MosaicAgentRolePicker>;

export default meta;
type Story = StoryObj<typeof meta>;

const args: MosaicAgentRolePickerProps = { roles, value: null, onValueChange: () => {}, labels };

export const Default: Story = { args };

export const Unresolved: Story = { args: { ...args, currentRole: { status: "unresolved" } } };

export const Empty: Story = { args: { ...args, roles: [] } };

export const LoadRefused: Story = {
  args: { ...args, roles: [], loadRefusal: "Refused: role-not-admin" },
};
