import { screen } from "@testing-library/react";
import { vi } from "vitest";

import { describeActionMenuKeyboard } from "../../__tests__/helpers/action-menu-keyboard.js";
import { MosaicMemoryCard, type MosaicMemoryData } from "./MosaicMemoryCard.js";

const memory: MosaicMemoryData = {
  id: "mem-1",
  title: "Client prefers async updates",
  content: "Written status reports.",
  scope: "workspace",
  source: "manual",
  tags: ["client"],
  createdAt: 0,
  usageCount: 1,
};

describeActionMenuKeyboard("MosaicMemoryCard", () => {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  return {
    element: (
      <MosaicMemoryCard
        memory={memory}
        onEdit={onEdit}
        onDelete={onDelete}
        editLabel="Edit"
        deleteLabel="Delete"
        moreActionsLabel="Memory actions"
        formatScope={(scope) => scope}
        formatTimeAgo={() => "5m ago"}
        formatUsageCount={(count) => `${count} uses`}
        formatMoreTags={(count) => `+${count}`}
      />
    ),
    trigger: () => screen.getByRole("button", { name: "Memory actions" }),
    items: [
      { name: "Edit", spy: onEdit, args: [memory] },
      { name: "Delete", spy: onDelete, args: ["mem-1"] },
    ],
    typeahead: ["d", "Delete"],
  };
});
