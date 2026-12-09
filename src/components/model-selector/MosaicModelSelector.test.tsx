/**
 * MosaicModelSelector — RED-first TDD
 *
 * Ported from any-debate-ai components/agent-composer/ModelSelector.tsx.
 * Built on @base-ui/react/combobox (native useFilter, keyboard nav, disabled items).
 *
 * Run 1: RED (no impl yet)
 * Run 2: GREEN (after MosaicModelSelector.tsx exists)
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { MosaicModelSelector } from "./MosaicModelSelector.js";

const MODELS = [
  { value: "gpt-5", label: "GPT-5", description: "Flagship reasoning model", meta: "128k tokens" },
  { value: "claude-opus", label: "Claude Opus", description: "Best for long-form writing" },
  { value: "legacy-model", label: "Legacy Model", disabled: true, description: "Deprecated" },
];

describe("MosaicModelSelector", () => {
  it("sets data-slot='model-selector' on the root", () => {
    const { container } = render(
      <MosaicModelSelector
        models={MODELS}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    expect(container.querySelector("[data-slot='model-selector']")).toBeTruthy();
  });

  it("renders trigger showing the placeholder when no value is selected", () => {
    render(
      <MosaicModelSelector
        models={MODELS}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    const input = screen.getByRole("combobox");
    expect(input.getAttribute("placeholder")).toBe("Select a model");
  });

  it("renders trigger showing the selected model label", () => {
    render(
      <MosaicModelSelector
        models={MODELS}
        value="claude-opus"
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    expect(screen.getByText("Claude Opus")).toBeTruthy();
  });

  it("opens popup and lists models on trigger click", async () => {
    const user = userEvent.setup();
    render(
      <MosaicModelSelector
        models={MODELS}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    await user.click(screen.getByRole("combobox"));
    await waitFor(() => {
      expect(screen.getByText("GPT-5")).toBeTruthy();
    });
  });

  it("filters models by typed input", async () => {
    const user = userEvent.setup();
    render(
      <MosaicModelSelector
        models={MODELS}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    const input = screen.getByRole("combobox");
    await user.click(input);
    await user.type(input, "Claude");
    await waitFor(() => {
      expect(screen.getByText("Claude Opus")).toBeTruthy();
      expect(screen.queryByText("GPT-5")).toBeFalsy();
    });
  });

  it("shows the host-provided empty message when no model matches", async () => {
    const user = userEvent.setup();
    render(
      <MosaicModelSelector
        models={MODELS}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    const input = screen.getByRole("combobox");
    await user.click(input);
    await user.type(input, "zzz-nonexistent");
    await waitFor(() => {
      expect(screen.getByText("No models found.")).toBeTruthy();
    });
  });

  it("navigates items with ArrowDown then selects with Enter", async () => {
    const user = userEvent.setup();
    const handler = vi.fn();
    render(
      <MosaicModelSelector
        models={MODELS}
        onValueChange={handler}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    const input = screen.getByRole("combobox");
    await user.click(input);
    await waitFor(() => {
      expect(screen.getAllByRole("option").length).toBeGreaterThan(0);
    });
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");
    expect(handler).toHaveBeenCalled();
    expect(handler.mock.calls[0][0]).toBe("gpt-5");
  });

  it("closes popup on Escape", async () => {
    const user = userEvent.setup();
    render(
      <MosaicModelSelector
        models={MODELS}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    const input = screen.getByRole("combobox");
    await user.click(input);
    await waitFor(() => expect(screen.getByText("GPT-5")).toBeTruthy());
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByText("GPT-5")).toBeFalsy();
    });
  });

  it("marks a disabled model with aria-disabled and never fires onValueChange for it", async () => {
    const user = userEvent.setup();
    const handler = vi.fn();
    render(
      <MosaicModelSelector
        models={MODELS}
        onValueChange={handler}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    const input = screen.getByRole("combobox");
    await user.click(input);
    await waitFor(() => expect(screen.getByText("Legacy Model")).toBeTruthy());
    const disabledOption = screen.getByText("Legacy Model").closest("[role='option']");
    expect(disabledOption).toBeTruthy();
    expect(disabledOption?.getAttribute("aria-disabled")).toBe("true");
    await user.click(screen.getByText("Legacy Model"));
    expect(handler).not.toHaveBeenCalled();
  });

  it("is controlled by the host: value + onValueChange drive selection", async () => {
    const user = userEvent.setup();
    const handler = vi.fn();
    const { rerender } = render(
      <MosaicModelSelector
        models={MODELS}
        value="gpt-5"
        onValueChange={handler}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    expect(screen.getByText("GPT-5")).toBeTruthy();
    const input = screen.getByRole("combobox");
    await user.click(input);
    await waitFor(() => expect(screen.getByText("Claude Opus")).toBeTruthy());
    await user.click(screen.getByText("Claude Opus"));
    expect(handler).toHaveBeenCalled();
    expect(handler.mock.calls[0][0]).toBe("claude-opus");
    // Component stays showing "gpt-5" until host re-renders with new value — proves control lives in the host.
    rerender(
      <MosaicModelSelector
        models={MODELS}
        value="claude-opus"
        onValueChange={handler}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    expect(screen.getByText("Claude Opus")).toBeTruthy();
  });

  // ── Regression: empty block is mutually exclusive with matched items ──────

  it("shows matched models only — never the empty block — when the query matches", async () => {
    const user = userEvent.setup();
    render(
      <MosaicModelSelector
        models={MODELS}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    const input = screen.getByRole("combobox");
    await user.click(input);
    await user.type(input, "Claude");
    await waitFor(() => {
      expect(screen.getByText("Claude Opus")).toBeTruthy();
      expect(screen.queryByText("No models found.")).toBeFalsy();
    });
  });

  it("shows the empty block only — never any model — when the query matches nothing", async () => {
    const user = userEvent.setup();
    render(
      <MosaicModelSelector
        models={MODELS}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    const input = screen.getByRole("combobox");
    await user.click(input);
    await user.type(input, "zzz-nonexistent");
    await waitFor(() => {
      expect(screen.getByText("No models found.")).toBeTruthy();
      expect(screen.queryAllByRole("option").length).toBe(0);
    });
  });

  // ── Placement props: constrained, exposed via public API ──────────────────

  it("accepts side/align/collisionPadding and threads them to the Positioner (data-side reflects the requested side)", async () => {
    const user = userEvent.setup();
    render(
      <MosaicModelSelector
        models={MODELS}
        placeholder="Select a model"
        emptyMessage="No models found."
        side="right"
        align="start"
        collisionPadding={16}
      />,
    );
    const input = screen.getByRole("combobox");
    await user.click(input);
    await waitFor(() => {
      // Combobox.Portal renders into document.body, outside the render container.
      const positioner = document.body.querySelector("[data-side]");
      expect(positioner).toBeTruthy();
      // jsdom has no real layout, so floating-ui may flip within the requested
      // axis; asserting the horizontal axis (left/right, never top/bottom)
      // proves the `side="right"` prop reached the Positioner without
      // depending on flip resolution, which is a floating-ui implementation
      // detail under jsdom's zero-size measurements.
      expect(["left", "right"]).toContain(positioner?.getAttribute("data-side"));
    });
  });

  it.each(["start", "end"] as const)(
    "threads align to the Positioner (data-align equals the requested '%s' exactly)",
    async (align) => {
      // floating-ui swaps start <-> end only when the requested alignment
      // overflows its boundary. jsdom's default 0x0 viewport makes every
      // alignment overflow, so the test gives it a 1024x768 viewport and puts
      // the anchor (the Combobox.Input) in the middle of it: both edges have
      // room, no flip can occur, and data-align must be the requested value.
      const html = document.documentElement;
      Object.defineProperty(html, "clientWidth", { configurable: true, get: () => 1024 });
      Object.defineProperty(html, "clientHeight", { configurable: true, get: () => 768 });
      try {
        const user = userEvent.setup();
        render(
          <MosaicModelSelector
            models={MODELS}
            placeholder="Select a model"
            emptyMessage="No models found."
            align={align}
          />,
        );
        const input = screen.getByRole("combobox");
        vi.spyOn(input, "getBoundingClientRect").mockReturnValue({
          x: 362,
          y: 300,
          width: 300,
          height: 36,
          top: 300,
          left: 362,
          right: 662,
          bottom: 336,
          toJSON() {
            return {};
          },
        });
        await user.click(input);
        await waitFor(() => {
          const positioner = document.body.querySelector("[data-side]");
          expect(positioner).toBeTruthy();
          expect(positioner?.getAttribute("data-align")).toBe(align);
        });
      } finally {
        Reflect.deleteProperty(html, "clientWidth");
        Reflect.deleteProperty(html, "clientHeight");
      }
    },
  );

  it("threads collisionPadding to the Positioner (--available-height shrinks by the extra padding on both edges)", async () => {
    const user = userEvent.setup();
    const readAvailableHeight = async (): Promise<number> => {
      const input = screen.getByRole("combobox");
      await user.click(input);
      let value = Number.NaN;
      await waitFor(() => {
        const positioner = document.body.querySelector<HTMLElement>("[data-side]");
        expect(positioner).toBeTruthy();
        value = Number.parseFloat(positioner?.style.getPropertyValue("--available-height") ?? "");
        expect(Number.isFinite(value)).toBe(true);
      });
      return value;
    };

    const baseline = render(
      <MosaicModelSelector
        models={MODELS}
        placeholder="Select a model"
        emptyMessage="No models found."
      />,
    );
    const withDefaultPadding = await readAvailableHeight();
    baseline.unmount();

    const with16 = render(
      <MosaicModelSelector
        models={MODELS}
        placeholder="Select a model"
        emptyMessage="No models found."
        collisionPadding={16}
      />,
    );
    const withPadding16 = await readAvailableHeight();
    with16.unmount();

    render(
      <MosaicModelSelector
        models={MODELS}
        placeholder="Select a model"
        emptyMessage="No models found."
        collisionPadding={32}
      />,
    );
    const withPadding32 = await readAvailableHeight();

    // Base UI's default collisionPadding is 5px; the size() middleware subtracts
    // the top and bottom padding from the available height, so a padding p
    // removes 2 x (p - 5) more than the default does. Two different values
    // prove the requested value is the one applied, not a fixed one.
    const BASE_UI_DEFAULT_COLLISION_PADDING = 5;
    const extraShrink = (padding: number): number =>
      2 * (padding - BASE_UI_DEFAULT_COLLISION_PADDING);
    expect(withDefaultPadding - withPadding16).toBe(extraShrink(16));
    expect(withDefaultPadding - withPadding32).toBe(extraShrink(32));
  });

  it("threads collisionBoundary to the Positioner (--available-* never exceed the boundary rect)", async () => {
    // jsdom reports a 0x0 layout viewport, and floating-ui intersects every
    // boundary with it, which hides any in-viewport boundary. Giving jsdom a
    // 1024x768 viewport makes the boundary the only constraint left to read.
    const html = document.documentElement;
    Object.defineProperty(html, "clientWidth", { configurable: true, get: () => 1024 });
    Object.defineProperty(html, "clientHeight", { configurable: true, get: () => 768 });
    try {
      const user = userEvent.setup();
      render(
        <MosaicModelSelector
          models={MODELS}
          placeholder="Select a model"
          emptyMessage="No models found."
          collisionBoundary={{ x: 0, y: 0, width: 300, height: 200 }}
        />,
      );
      const input = screen.getByRole("combobox");
      await user.click(input);
      await waitFor(() => {
        const positioner = document.body.querySelector<HTMLElement>("[data-side]");
        expect(positioner).toBeTruthy();
        // Without the boundary the popup is sized against the 1024x768 viewport.
        const availableWidth = Number.parseFloat(
          positioner?.style.getPropertyValue("--available-width") ?? "",
        );
        const availableHeight = Number.parseFloat(
          positioner?.style.getPropertyValue("--available-height") ?? "",
        );
        expect(availableWidth).toBeGreaterThan(0);
        expect(availableWidth).toBeLessThanOrEqual(300);
        expect(availableHeight).toBeGreaterThan(0);
        expect(availableHeight).toBeLessThanOrEqual(200);
      });
    } finally {
      Reflect.deleteProperty(html, "clientWidth");
      Reflect.deleteProperty(html, "clientHeight");
    }
  });
});
