import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";

import { MosaicSignaturePad } from "./MosaicSignaturePad.js";

const meta = {
  title: "Components/MosaicSignaturePad",
  component: MosaicSignaturePad,
  parameters: { layout: "padded" },
  tags: ["autodocs"],
} satisfies Meta<typeof MosaicSignaturePad>;

export default meta;
type Story = StoryObj<typeof meta>;

const baseArgs = {
  onChange: () => {},
  ariaLabel: "Signature area",
  clearLabel: "Clear",
  emptyMessage: "A signature is required",
};

export const Default: Story = { args: baseArgs };

/** The host keeps the signature and gives it back to a pad that is mounted again. */
function RemountDemo() {
  const [signature, setSignature] = useState<string | null>(null);
  const [mount, setMount] = useState(1);
  return (
    <div className="max-w-xl space-y-2">
      <MosaicSignaturePad
        key={mount}
        {...baseArgs}
        initialDataUrl={signature}
        onChange={setSignature}
      />
      <button type="button" onClick={() => setMount(mount + 1)}>
        Mount again
      </button>
      <p data-testid="mount">{mount}</p>
    </div>
  );
}

export const MountedAgain: Story = { args: baseArgs, render: () => <RemountDemo /> };
