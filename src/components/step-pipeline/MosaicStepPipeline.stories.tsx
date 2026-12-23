import type { Meta, StoryObj } from "@storybook/react";

import { MosaicStepPipeline } from "./MosaicStepPipeline.js";

const LABELS = ["Person", "Keys", "Signature", "Confirmation", "Receipt"];

const steps = (count: number) => LABELS.slice(0, count).map((label) => ({ id: label, label }));

const meta = {
  title: "Components/MosaicStepPipeline",
  component: MosaicStepPipeline,
  parameters: { layout: "fullscreen" },
  tags: ["autodocs"],
} satisfies Meta<typeof MosaicStepPipeline>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TwoSteps: Story = { args: { steps: steps(2), currentIndex: 0 } };

export const ThreeSteps: Story = { args: { steps: steps(3), currentIndex: 1 } };

export const FourSteps: Story = { args: { steps: steps(4), currentIndex: 1 } };

export const FiveSteps: Story = { args: { steps: steps(5), currentIndex: 3 } };

export const Vertical: Story = {
  args: { steps: steps(3), currentIndex: 1, orientation: "vertical" },
};

export const Segments: Story = {
  args: { steps: steps(4), currentIndex: 1, variant: "segments", progressAriaLabel: "Progress" },
};
