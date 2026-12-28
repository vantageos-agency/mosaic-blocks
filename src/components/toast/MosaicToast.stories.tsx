import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";

import { MosaicToast } from "./MosaicToast.js";
import { MosaicToastProvider } from "./MosaicToastProvider.js";

const meta = {
  title: "Components/MosaicToast",
  component: MosaicToastProvider,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof MosaicToastProvider>;

export default meta;
type Story = StoryObj<typeof meta>;

/** What takes a click in and around the stack: the toast, another child, the page beneath. */
function PointerEventsDemo() {
  const [open, setOpen] = useState(true);
  const [dismissals, setDismissals] = useState(0);
  const [childClicks, setChildClicks] = useState(0);
  const [pageClicks, setPageClicks] = useState(0);

  return (
    <div className="min-h-screen p-4 pt-64">
      {/* Small enough to lie wholly under the provider's own padding, in its corner. */}
      <button
        type="button"
        aria-label="Page button"
        className="fixed top-0 right-0 size-3 bg-foreground"
        onClick={() => setPageClicks((n) => n + 1)}
      />
      <MosaicToastProvider position="top-right">
        {open && (
          <MosaicToast
            variant="info"
            title="Changes saved"
            dismissAriaLabel="Dismiss notification"
            onDismiss={() => {
              setOpen(false);
              setDismissals((n) => n + 1);
            }}
          />
        )}
        <div>
          <button type="button" onClick={() => setChildClicks((n) => n + 1)}>
            Plain child action
          </button>
        </div>
      </MosaicToastProvider>
      <p data-testid="dismissals">{dismissals}</p>
      <p data-testid="child-clicks">{childClicks}</p>
      <p data-testid="page-clicks">{pageClicks}</p>
    </div>
  );
}

export const PointerEvents: Story = {
  args: { children: null },
  render: () => <PointerEventsDemo />,
};
