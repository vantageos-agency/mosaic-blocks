import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { describeActionMenuKeyboard } from "../../__tests__/helpers/action-menu-keyboard.js";
import { MosaicDeviceProvider } from "../device-provider/MosaicDeviceProvider.js";
import { MosaicModuleLibrary } from "./MosaicModuleLibrary.js";

const labels = {
  nameFieldLabel: "Name",
  descriptionFieldLabel: "Description",
  namePlaceholder: "Module name",
  descriptionPlaceholder: "Describe this module",
  cancelLabel: "Cancel",
  saveChangesLabel: "Save Changes",
  createItemLabel: "Create",
  itemActionsAriaLabel: "Item actions",
  editItemLabel: "Edit",
  deleteItemLabel: "Delete",
  closeEditorAriaLabel: "Close dialog",
  editModalTitle: (name: string) => `Edit ${name}`,
  title: "Module Library",
  createLabel: "New Module",
  searchPlaceholder: "Search modules",
  emptyMessage: "No modules found.",
  tagListAddPlaceholder: "Add item",
};

const items = [{ id: "fw-2", name: "Lean Startup", isCustom: true }];

function library(onDeleteItem: (id: string) => void) {
  return (
    <MosaicDeviceProvider>
      <MosaicModuleLibrary
        items={items}
        onCreateItem={() => {}}
        onUpdateItem={() => {}}
        onDeleteItem={onDeleteItem}
        {...labels}
      />
    </MosaicDeviceProvider>
  );
}

const trigger = () => screen.getByRole("button", { name: "Item actions" });

describeActionMenuKeyboard("MosaicModuleLibrary", () => {
  const onDeleteItem = vi.fn();
  return {
    element: library(onDeleteItem),
    trigger,
    items: [{ name: "Edit" }, { name: "Delete", spy: onDeleteItem, args: ["fw-2"] }],
    typeahead: ["d", "Delete"],
  };
});

describe("MosaicModuleLibrary — Edit from the keyboard", () => {
  it("opens the editor and closes the menu", async () => {
    const user = userEvent.setup();
    render(library(() => {}));
    await user.click(trigger());
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByText("Edit Lean Startup")).toBeTruthy();
  });
});
