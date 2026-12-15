import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";

import { MosaicCombobox } from "./MosaicCombobox.js";

const ITEMS = [
  { value: "alpha", label: "Alpha" },
  { value: "alpine", label: "Alpine" },
  { value: "beta", label: "Beta" },
];

function ComboboxDemo({ hostFiltered }: { hostFiltered: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <div className="w-64 space-y-2">
      <MosaicCombobox
        items={hostFiltered ? ITEMS.filter((item) => item.value !== "beta") : ITEMS}
        hostFiltered={hostFiltered}
        placeholder="Search…"
        emptyMessage="No results found."
        onValueChange={setSelected}
      />
      <p className="text-sm text-muted-foreground" data-testid="selected">
        Selected: {selected ?? "none"}
      </p>
    </div>
  );
}

const meta = {
  title: "Components/MosaicCombobox",
  component: MosaicCombobox,
  parameters: { layout: "centered" },
  tags: ["autodocs"],
} satisfies Meta<typeof MosaicCombobox>;

export default meta;
type Story = StoryObj<typeof meta>;

const baseArgs = {
  items: ITEMS,
  placeholder: "Search…",
  emptyMessage: "No results found.",
};

export const Default: Story = {
  args: baseArgs,
  render: () => <ComboboxDemo hostFiltered={false} />,
};

export const HostFiltered: Story = {
  args: baseArgs,
  render: () => <ComboboxDemo hostFiltered />,
};
