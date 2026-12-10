import type { Meta, StoryObj } from "@storybook/react";
import * as React from "react";

import {
  MosaicReorderableList,
  type ReorderableItem,
  type ReorderableListLabels,
} from "./MosaicReorderableList.js";

// Host-supplied words: the library ships none of its own.
const labels: ReorderableListLabels = {
  list: "Tasks",
  listRoleDescription: "sortable list",
  itemRoleDescription: "sortable item",
  instructions: "Press Space to pick up an item, arrows to move it, Space to drop it.",
  message: (m) => `${m.label}: ${m.type}, position ${m.position} of ${m.total}`,
};

const TARGET = 450;
const rows: ReorderableItem[] = Array.from({ length: 1000 }, (_, i) => ({
  id: `r${i}`,
  label: i === TARGET ? "Zulu target" : `Task ${i}`,
}));

/**
 * A controlled host: applies each drop and prints the last order it received in
 * `[data-testid="last-reorder"]` (count, first id, last id, index of `r0`), so a
 * real-browser test can read what `onReorder` was called with.
 */
function ReorderableStory({ count, windowed }: { count: number; windowed: boolean }) {
  const initial = React.useMemo(() => rows.slice(0, count), [count]);
  const byId = React.useMemo(() => new Map(initial.map((row) => [row.id, row])), [initial]);
  const [items, setItems] = React.useState(initial);
  const [last, setLast] = React.useState<string[] | null>(null);
  return (
    <div>
      <MosaicReorderableList
        items={items}
        onReorder={(ids) => {
          setLast(ids);
          setItems(ids.flatMap((id) => byId.get(id) ?? []));
        }}
        labels={labels}
        getTypeaheadLabel={(item) => item.label}
        virtualize={windowed ? { threshold: 100, rowHeight: 32, viewportHeight: 320 } : undefined}
        className="rounded-md border border-border bg-background"
        itemClassName="flex items-center border-b border-border px-3 text-sm text-foreground aria-selected:bg-muted"
      />
      <output data-testid="last-reorder">
        {last
          ? JSON.stringify({
              n: last.length,
              first: last[0],
              last: last[last.length - 1],
              r0: last.indexOf("r0"),
            })
          : "none"}
      </output>
    </div>
  );
}

const meta = {
  title: "Components/MosaicReorderableList",
  component: ReorderableStory,
  parameters: { layout: "padded" },
  tags: ["autodocs"],
} satisfies Meta<typeof ReorderableStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 1000 rows, windowed, with keyboard typeahead: type "z" to reach "Zulu target" (row 451). */
export const VirtualizedWithTypeahead: Story = {
  args: { count: 1000, windowed: true },
};

/** Five rows, every row mounted, with keyboard typeahead. */
export const FewRows: Story = {
  args: { count: 5, windowed: false },
};
