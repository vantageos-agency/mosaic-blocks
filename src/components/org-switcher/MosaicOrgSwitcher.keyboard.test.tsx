import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { describeActionMenuKeyboard } from "../../__tests__/helpers/action-menu-keyboard.js";
import { MosaicOrgSwitcher } from "./MosaicOrgSwitcher.js";

const labels = {
  createOrgLabel: "New organization",
  triggerAriaLabel: "Organizations",
  noOrgSelectedLabel: "Select organization",
};

const trigger = () => document.querySelector("[data-slot='org-switcher'] > button") as HTMLElement;

describeActionMenuKeyboard("MosaicOrgSwitcher", () => {
  const onSelectOrg = vi.fn();
  const onCreateOrg = vi.fn();
  return {
    element: (
      <MosaicOrgSwitcher
        organizations={[
          { id: "org-1", name: "Acme Corp" },
          { id: "org-2", name: "Beta LLC" },
        ]}
        currentOrgId="org-1"
        onSelectOrg={onSelectOrg}
        onCreateOrg={onCreateOrg}
        {...labels}
      />
    ),
    trigger,
    items: [
      { name: "Acme Corp", spy: onSelectOrg, args: ["org-1"] },
      { name: "Beta LLC", spy: onSelectOrg, args: ["org-2"] },
      { name: "New organization", spy: onCreateOrg, args: [] },
    ],
    typeahead: ["b", "Beta LLC"],
  };
});

describe("MosaicOrgSwitcher — two organizations with one name", () => {
  it("keeps them two items, and an id equal to the create key stays apart", async () => {
    const user = userEvent.setup();
    const onSelectOrg = vi.fn();
    const onCreateOrg = vi.fn();
    render(
      <MosaicOrgSwitcher
        organizations={[
          { id: "org-1", name: "Acme" },
          { id: "create-org", name: "Acme" },
        ]}
        onSelectOrg={onSelectOrg}
        onCreateOrg={onCreateOrg}
        {...labels}
      />,
    );
    await user.click(trigger());
    const [first, second] = screen.getAllByRole("menuitem", { name: "Acme" });
    expect(document.activeElement).toBe(first);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(second);
    await user.keyboard("{Enter}");
    expect(onSelectOrg).toHaveBeenCalledWith("create-org");
    expect(onCreateOrg).not.toHaveBeenCalled();
  });
});
