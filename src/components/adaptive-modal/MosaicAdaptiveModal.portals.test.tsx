/**
 * Popups inside an open MosaicAdaptiveModal mount INSIDE the modal's <dialog>.
 *
 * MosaicAdaptiveModal opens a native <dialog> with showModal(): it enters the
 * browser top layer and the rest of the document becomes inert. A popup portalled
 * to document.body sits under the top layer, in the inert part of the page, and
 * cannot be clicked (measured in a consumer: Playwright "option not visible" on
 * every select inside a dialog). jsdom implements neither the top layer nor
 * inertness, so these tests assert the cause, not the symptom: WHERE the popup is
 * mounted. A popup outside the dialog element is the defect.
 *
 * One case per popup kind found by
 *   grep -rln "Portal" src --include=*.tsx | grep -v test | grep -v stories
 * plus the HeroUI popups of ./registre (ChoixColonnes Popover, PanneauRegistreShell Drawer).
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { describe, expect, it, vi } from "vitest";

import { MosaicAgentBuilderModal } from "../agent-builder-modal/MosaicAgentBuilderModal.js";
import {
  MosaicAlertDialog,
  MosaicAlertDialogAction,
  MosaicAlertDialogCancel,
  MosaicAlertDialogContent,
  MosaicAlertDialogDescription,
  MosaicAlertDialogFooter,
  MosaicAlertDialogHeader,
  MosaicAlertDialogTitle,
  MosaicAlertDialogTrigger,
} from "../alert-dialog/MosaicAlertDialog.js";
import { MosaicCombobox } from "../combobox/MosaicCombobox.js";
import { MosaicDeleteConfirmationDialog } from "../delete-confirmation-dialog/MosaicDeleteConfirmationDialog.js";
import { MosaicDeviceProvider } from "../device-provider/MosaicDeviceProvider.js";
import { MosaicDrawer } from "../drawer/MosaicDrawer.js";
import { MosaicDropdownMenu } from "../dropdown-menu/MosaicDropdownMenu.js";
import { MosaicEditMemoryDialog } from "../edit-memory-dialog/MosaicEditMemoryDialog.js";
import { MosaicModelSelector } from "../model-selector/MosaicModelSelector.js";
import { ChoixColonnes } from "../registre/ChoixColonnes.js";
import { PanneauRegistreShell } from "../registre/PanneauRegistreShell.js";
import { MosaicSelect } from "../select/MosaicSelect.js";
import { MosaicToolToggleList } from "../tool-toggle-list/MosaicToolToggleList.js";
import { MosaicTooltip } from "../tooltip/MosaicTooltip.js";
import { MosaicAdaptiveModal } from "./MosaicAdaptiveModal.js";

type User = ReturnType<typeof userEvent.setup>;

function InModal({
  children,
  title = "Reservation",
}: { children: React.ReactNode; title?: string }) {
  return (
    <MosaicAdaptiveModal isOpen onClose={() => {}} title={title} closeAriaLabel="Close dialog">
      {children}
    </MosaicAdaptiveModal>
  );
}

function renderInModal(children: React.ReactNode) {
  render(
    <MosaicDeviceProvider>
      <InModal>{children}</InModal>
    </MosaicDeviceProvider>,
  );
  const dialog = document.querySelector<HTMLDialogElement>('dialog[data-slot="adaptive-modal"]');
  if (!dialog) throw new Error("the modal's <dialog> did not render");
  return dialog;
}

/** Waits until `find()` returns an element, then asserts it is inside `dialog`. */
async function expectMountedInside(dialog: HTMLElement, find: () => Element | null) {
  let popup: Element | null = null;
  await waitFor(() => {
    popup = find();
    expect(popup).not.toBeNull();
  });
  // A popup portalled to document.body is outside the top-layer dialog: unreachable.
  expect(dialog.contains(popup)).toBe(true);
}

async function openSelect(user: User, trigger: HTMLElement, popupSlot: string) {
  await user.click(trigger);
  await waitFor(() => {
    const popup = document.querySelector(`[data-slot="${popupSlot}"]`);
    expect(popup?.contains(document.activeElement)).toBe(true);
  });
}

const FRUITS = [
  { value: "apple", label: "Apple" },
  { value: "banana", label: "Banana" },
];

describe("MosaicAdaptiveModal — portal-rendered popups mount inside the open dialog", () => {
  it("MosaicSelect: the option list mounts inside the dialog and an option click sets the value", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const dialog = renderInModal(
      <MosaicSelect items={FRUITS} placeholder="Pick a fruit" onValueChange={onValueChange} />,
    );

    const trigger = screen.getByRole("combobox");
    await openSelect(user, trigger, "select-popup");
    await expectMountedInside(dialog, () => document.querySelector('[data-slot="select-popup"]'));

    await user.click(screen.getByRole("option", { name: "Banana" }));
    await waitFor(() => expect(onValueChange).toHaveBeenCalled());
    expect(onValueChange.mock.calls[0]?.[0]).toBe("banana");
    await waitFor(() => expect(trigger.textContent).toContain("Banana"));
  });

  it("MosaicToolToggleList: the approval-level select mounts inside the dialog", async () => {
    const user = userEvent.setup();
    const dialog = renderInModal(
      <MosaicToolToggleList
        sections={[{ id: "s", title: "Tools", toolIds: ["web_search"] }]}
        tools={[
          {
            id: "web_search",
            name: "web_search",
            description: "Search the web",
            enabled: true,
            approvalLevelId: "never",
          },
        ]}
        approvalLevels={[
          { id: "never", label: "Never ask" },
          { id: "always", label: "Ask every call" },
        ]}
        onToggleTool={() => {}}
        onChangeApproval={() => {}}
        toggleAriaLabel={(name) => `Toggle ${name}`}
        approvalSelectAriaLabel={(name) => `Approval level for ${name}`}
      />,
    );

    await openSelect(
      user,
      screen.getByRole("combobox", { name: "Approval level for web_search" }),
      "tool-toggle-list-approval-popup",
    );
    await expectMountedInside(dialog, () =>
      document.querySelector('[data-slot="tool-toggle-list-approval-popup"]'),
    );
  });

  it("MosaicCombobox: the listbox mounts inside the dialog", async () => {
    const user = userEvent.setup();
    const dialog = renderInModal(
      <MosaicCombobox items={FRUITS} placeholder="Search fruits" emptyMessage="No results." />,
    );

    await user.click(screen.getByPlaceholderText("Search fruits"));
    await user.keyboard("a");
    await expectMountedInside(dialog, () => screen.queryByRole("listbox"));
  });

  it("MosaicModelSelector: the listbox mounts inside the dialog", async () => {
    const user = userEvent.setup();
    const dialog = renderInModal(
      <MosaicModelSelector
        models={[
          { value: "m1", label: "Model One" },
          { value: "m2", label: "Model Two" },
        ]}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );

    await user.click(screen.getByPlaceholderText("Select a model"));
    await user.keyboard("M");
    await expectMountedInside(dialog, () => screen.queryByRole("listbox"));
  });

  it("MosaicDropdownMenu: the menu mounts inside the dialog", async () => {
    const user = userEvent.setup();
    const dialog = renderInModal(
      <MosaicDropdownMenu
        trigger={<button type="button">Open menu</button>}
        items={[
          { id: "edit", label: "Edit" },
          { id: "delete", label: "Delete" },
        ]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    await expectMountedInside(dialog, () => screen.queryByRole("menu"));
  });

  it("MosaicTooltip: the tooltip mounts inside the dialog", async () => {
    const user = userEvent.setup();
    const dialog = renderInModal(
      <MosaicTooltip content="Tooltip text" delay={0}>
        <button type="button">Hover me</button>
      </MosaicTooltip>,
    );

    await user.hover(screen.getByRole("button", { name: "Hover me" }));
    await expectMountedInside(dialog, () =>
      document.querySelector('[data-slot="tooltip-content"]'),
    );
  });

  it("MosaicAlertDialog: the alert dialog opened from the modal mounts inside it", async () => {
    const user = userEvent.setup();
    const dialog = renderInModal(
      <MosaicAlertDialog>
        <MosaicAlertDialogTrigger>Delete reservation</MosaicAlertDialogTrigger>
        <MosaicAlertDialogContent>
          <MosaicAlertDialogHeader>
            <MosaicAlertDialogTitle>Delete reservation?</MosaicAlertDialogTitle>
            <MosaicAlertDialogDescription>This cannot be undone.</MosaicAlertDialogDescription>
          </MosaicAlertDialogHeader>
          <MosaicAlertDialogFooter>
            <MosaicAlertDialogCancel>Cancel</MosaicAlertDialogCancel>
            <MosaicAlertDialogAction>Delete</MosaicAlertDialogAction>
          </MosaicAlertDialogFooter>
        </MosaicAlertDialogContent>
      </MosaicAlertDialog>,
    );

    await user.click(screen.getByRole("button", { name: "Delete reservation" }));
    await expectMountedInside(dialog, () =>
      document.querySelector('[data-slot="alert-dialog-content"]'),
    );
  });

  it("MosaicDeleteConfirmationDialog: mounts inside the dialog", async () => {
    const dialog = renderInModal(
      <MosaicDeleteConfirmationDialog
        open
        onOpenChange={() => {}}
        onConfirm={() => {}}
        title="Delete key?"
        description="This cannot be undone."
        cancelLabel="Cancel"
        confirmLabel="Delete key"
      />,
    );

    await expectMountedInside(dialog, () => screen.queryByText("Delete key?"));
  });

  it("MosaicDrawer: mounts inside the dialog", async () => {
    const dialog = renderInModal(
      <MosaicDrawer open onOpenChange={() => {}} title="Key detail" closeAriaLabel="Close drawer">
        <p>Drawer body</p>
      </MosaicDrawer>,
    );

    await expectMountedInside(dialog, () => screen.queryByText("Drawer body"));
  });

  it("MosaicAgentBuilderModal: mounts inside the dialog", async () => {
    const dialog = renderInModal(
      <MosaicAgentBuilderModal
        open
        onOpenChange={() => {}}
        title="Configure agent"
        description="Set the fields."
        closeAriaLabel="Close"
        confirmLabel="Create"
        confirmingLabel="Creating"
        cancelLabel="Cancel"
        onConfirm={() => {}}
        onCancel={() => {}}
        canConfirm
        isConfirming={false}
      >
        <p>Builder body</p>
      </MosaicAgentBuilderModal>,
    );

    await expectMountedInside(dialog, () => screen.queryByText("Builder body"));
  });

  it("MosaicEditMemoryDialog: mounts inside the dialog", async () => {
    const dialog = renderInModal(
      <MosaicEditMemoryDialog
        open
        onOpenChange={() => {}}
        title="Edit memory"
        description="Correct a stale entry."
        closeAriaLabel="Close"
        content="Content"
        onContentChange={() => {}}
        contentLabel="Content"
        types={[{ value: "fact", label: "Fact" }]}
        type="fact"
        onTypeChange={() => {}}
        typeLabel="Type"
        tags={[]}
        onAddTag={() => {}}
        onRemoveTag={() => {}}
        tagsLabel="Tags"
        tagInputPlaceholder="Add a tag"
        removeTagAriaLabel={(tag) => `Remove ${tag}`}
        canSave
        isSaving={false}
        onSave={() => {}}
        onCancel={() => {}}
        saveLabel="Save"
        savingLabel="Saving"
        cancelLabel="Cancel"
      />,
    );

    await expectMountedInside(dialog, () => screen.queryByText("Correct a stale entry."));
  });

  it("ChoixColonnes (HeroUI Popover, ./registre): the popover mounts inside the dialog", async () => {
    const dialog = renderInModal(
      <ChoixColonnes
        colonnes={[{ champ: "a", lettre: "A", libelle: "First" }]}
        visibilite={{}}
        onBasculer={() => {}}
        labels={{ columnsButton: () => "Columns", columnsGroupAriaLabel: "Visible columns" }}
        ouvertParDefaut
      />,
    );

    await expectMountedInside(dialog, () =>
      screen.queryByRole("group", { name: "Visible columns" }),
    );
  });

  it("PanneauRegistreShell (HeroUI Drawer, ./registre): the drawer mounts inside the dialog", async () => {
    const dialog = renderInModal(
      <PanneauRegistreShell
        open
        onOpenChange={() => {}}
        ariaLabel="Row detail"
        labels={{
          resizeHandle: "Resize",
          close: "Close panel",
          previousRow: "Previous",
          nextRow: "Next",
        }}
        contexte="Row context"
        onPrev={() => {}}
        onNext={() => {}}
        prevDisabled={false}
        nextDisabled={false}
      >
        <input aria-label="panel-field" />
      </PanneauRegistreShell>,
    );

    await expectMountedInside(dialog, () => screen.queryByLabelText("panel-field"));
  });

  it("a popup in a modal nested in another modal mounts inside the INNER dialog", async () => {
    const user = userEvent.setup();
    render(
      <MosaicDeviceProvider>
        <InModal title="Outer">
          <InModal title="Inner">
            <MosaicSelect items={FRUITS} placeholder="Pick a fruit" />
          </InModal>
        </InModal>
      </MosaicDeviceProvider>,
    );
    const dialogs = document.querySelectorAll<HTMLDialogElement>(
      'dialog[data-slot="adaptive-modal"]',
    );
    expect(dialogs).toHaveLength(2);
    const inner = dialogs[1] as HTMLDialogElement;
    expect(dialogs[0]?.contains(inner)).toBe(true);

    await openSelect(user, screen.getByRole("combobox"), "select-popup");
    await expectMountedInside(inner, () => document.querySelector('[data-slot="select-popup"]'));
  });

  it("outside any modal a popup keeps its default container (document.body, no dialog ancestor)", async () => {
    const user = userEvent.setup();
    render(<MosaicSelect items={FRUITS} placeholder="Pick a fruit" />);

    await openSelect(user, screen.getByRole("combobox"), "select-popup");
    const popup = document.querySelector('[data-slot="select-popup"]');
    expect(popup?.closest("dialog")).toBeNull();
    expect(document.body.contains(popup)).toBe(true);
  });
});
