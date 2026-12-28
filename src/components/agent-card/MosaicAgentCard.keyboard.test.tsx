import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { describeActionMenuKeyboard } from "../../__tests__/helpers/action-menu-keyboard.js";
import { MosaicAgentCard } from "./MosaicAgentCard.js";

const agent = { id: "agent-1", name: "StrategyBot", isActive: true, isEditable: true };

const labels = {
  activeBadgeLabel: "Active",
  agentActionsAriaLabel: "Agent actions",
  deactivateLabel: "Deactivate",
  activateLabel: "Activate",
  editLabel: "Edit",
  deleteLabel: "Delete",
  pauseLabel: "Pause",
  startLabel: "Start",
  createdLabel: (d: string) => `Created ${d}`,
};

const trigger = () => screen.getByRole("button", { name: "Agent actions" });

describeActionMenuKeyboard("MosaicAgentCard", () => {
  const onToggleStatus = vi.fn();
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  return {
    element: (
      <MosaicAgentCard
        agent={agent}
        onToggleStatus={onToggleStatus}
        onEdit={onEdit}
        onDelete={onDelete}
        {...labels}
      />
    ),
    trigger,
    items: [
      { name: "Deactivate", spy: onToggleStatus, args: ["agent-1"] },
      { name: "Edit", spy: onEdit, args: ["agent-1"] },
      { name: "Delete", spy: onDelete, args: ["agent-1"] },
    ],
    typeahead: ["e", "Edit"],
  };
});

describe("MosaicAgentCard — a disabled item", () => {
  it("is passed over by the keyboard while the card is loading", async () => {
    const user = userEvent.setup();
    render(
      <MosaicAgentCard
        agent={agent}
        isLoading
        onToggleStatus={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        {...labels}
      />,
    );
    await user.click(trigger());
    const edit = screen.getByRole("menuitem", { name: "Edit" });
    const remove = screen.getByRole("menuitem", { name: "Delete" });
    expect(document.activeElement).toBe(edit);
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(remove);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(edit);
    await user.keyboard("{End}{Home}");
    expect(document.activeElement).toBe(edit);
    expect(screen.getByRole("menuitem", { name: "Deactivate" })).toHaveProperty("disabled", true);
  });
});
