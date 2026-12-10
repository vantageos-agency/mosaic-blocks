import type { Meta, StoryObj } from "@storybook/react";

import { MosaicVirtualList, type MosaicVirtualListProps } from "./MosaicVirtualList.js";

interface Entry {
  id: string;
  title: string;
}

const entries: Entry[] = Array.from({ length: 5000 }, (_, i) => ({
  id: `entry-${i}`,
  title: `Memory ${i + 1}`,
}));

function VirtualListStory(props: Omit<MosaicVirtualListProps<Entry>, "getKey" | "renderItem">) {
  return (
    <MosaicVirtualList
      {...props}
      getKey={(entry) => entry.id}
      renderItem={(entry) => <span className="px-3 text-sm text-foreground">{entry.title}</span>}
    />
  );
}

const meta = {
  title: "Components/MosaicVirtualList",
  component: VirtualListStory,
  parameters: { layout: "padded" },
  tags: ["autodocs"],
} satisfies Meta<typeof VirtualListStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FiveThousandRows: Story = {
  args: {
    items: entries,
    rowHeight: 36,
    height: 360,
    "aria-label": "Memories",
    className: "rounded-md border border-border bg-background",
    itemClassName: "flex items-center border-b border-border",
  },
};

export const FewRows: Story = {
  args: {
    items: entries.slice(0, 5),
    rowHeight: 36,
    height: 360,
    "aria-label": "Memories",
    className: "rounded-md border border-border bg-background",
    itemClassName: "flex items-center border-b border-border",
  },
};
