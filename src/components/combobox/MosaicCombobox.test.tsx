/**
 * MosaicCombobox — RED-first TDD
 *
 * Run 1: RED (no impl yet)
 * Run 2: GREEN (after MosaicCombobox.tsx exists)
 *
 * Built on @base-ui/react/combobox (native in @base-ui/react@1.5.0).
 */

import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { MosaicCombobox } from "./MosaicCombobox.js";

const ITEMS = [
  { value: "react", label: "React" },
  { value: "vue", label: "Vue" },
  { value: "svelte", label: "Svelte" },
  { value: "angular", label: "Angular" },
];

/**
 * Asserts that `label` is the ONE active option: the only option carrying
 * `data-highlighted` (base-ui's highlight marker, which the styling keys on), and the
 * option the input points at through `aria-activedescendant` (focus stays in the input).
 */
function expectActiveOption(input: HTMLElement, label: string): void {
  const highlighted = screen
    .getAllByRole("option")
    .filter((option) => option.hasAttribute("data-highlighted"));
  expect(highlighted.map((option) => option.textContent)).toEqual([label]);
  expect(highlighted[0].id).not.toBe("");
  expect(input.getAttribute("aria-activedescendant")).toBe(highlighted[0].id);
}

describe("MosaicCombobox", () => {
  it("renders an input with role=combobox", () => {
    render(
      <MosaicCombobox
        items={ITEMS}
        placeholder="Search frameworks…"
        emptyMessage="No results found."
      />,
    );
    expect(screen.getByRole("combobox")).toBeTruthy();
  });

  it("sets data-slot='combobox' on the wrapper", () => {
    const { container } = render(
      <MosaicCombobox items={ITEMS} placeholder="Search…" emptyMessage="No results found." />,
    );
    const wrapper = container.querySelector("[data-slot='combobox']");
    expect(wrapper).toBeTruthy();
  });

  it("shows placeholder text in input", () => {
    render(
      <MosaicCombobox
        items={ITEMS}
        placeholder="Search frameworks…"
        emptyMessage="No results found."
      />,
    );
    const input = screen.getByRole("combobox");
    expect(input.getAttribute("placeholder")).toBe("Search frameworks…");
  });

  it("opens dropdown on input focus + type", async () => {
    const user = userEvent.setup();
    render(<MosaicCombobox items={ITEMS} placeholder="Search…" emptyMessage="No results found." />);
    const input = screen.getByRole("combobox");
    await user.click(input);
    await user.type(input, "Re");
    await waitFor(() => {
      expect(screen.getByText("React")).toBeTruthy();
    });
  });

  it("filters items by input value", async () => {
    const user = userEvent.setup();
    render(<MosaicCombobox items={ITEMS} placeholder="Search…" emptyMessage="No results found." />);
    await user.click(screen.getByRole("combobox"));
    await user.type(screen.getByRole("combobox"), "vue");
    await waitFor(() => {
      expect(screen.getByText("Vue")).toBeTruthy();
      expect(screen.queryByText("React")).toBeFalsy();
    });
  });

  it("closes popup on Escape key", async () => {
    const user = userEvent.setup();
    render(<MosaicCombobox items={ITEMS} placeholder="Search…" emptyMessage="No results found." />);
    const input = screen.getByRole("combobox");
    await user.click(input);
    await user.type(input, "r");
    await waitFor(() => expect(screen.getByText("React")).toBeTruthy());
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByText("React")).toBeFalsy();
    });
  });

  it("calls onValueChange when item is selected", async () => {
    const user = userEvent.setup();
    const handler = vi.fn();
    render(
      <MosaicCombobox
        items={ITEMS}
        placeholder="Search…"
        onValueChange={handler}
        emptyMessage="No results found."
      />,
    );
    const input = screen.getByRole("combobox");
    await user.click(input);
    await user.type(input, "React");
    await waitFor(() => expect(screen.getByText("React")).toBeTruthy());
    await user.click(screen.getByText("React"));
    // base-ui calls onValueChange(value, eventDetails) — assert first argument
    expect(handler).toHaveBeenCalled();
    expect(handler.mock.calls[0][0]).toBe("react");
  });

  it("navigates items with ArrowDown / ArrowUp keys", async () => {
    const user = userEvent.setup();
    render(<MosaicCombobox items={ITEMS} placeholder="Search…" emptyMessage="No results found." />);
    const input = screen.getByRole("combobox");
    await user.click(input);
    await user.type(input, "a");
    // "a" keeps React and Angular, in item order.
    await waitFor(() => {
      expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["React", "Angular"]);
    });
    // The component sets autoHighlight, so the first match is active before any arrow key.
    await waitFor(() => expectActiveOption(input, "React"));
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expectActiveOption(input, "Angular"));
    await user.keyboard("{ArrowUp}");
    await waitFor(() => expectActiveOption(input, "React"));
  });

  it("shows all items when input is empty and popup is open", async () => {
    const user = userEvent.setup();
    render(<MosaicCombobox items={ITEMS} placeholder="Search…" emptyMessage="No results found." />);
    const input = screen.getByRole("combobox");
    await user.click(input);
    // Trigger open via ArrowDown which should open and show items
    await user.keyboard("{ArrowDown}");
    await waitFor(() => {
      const opts = screen.queryAllByRole("option");
      expect(opts.length).toBeGreaterThan(0);
    });
  });

  // ── Regression: empty block is mutually exclusive with matched items ──────

  it("shows matched items only — never the empty block — when the query matches", async () => {
    const user = userEvent.setup();
    render(<MosaicCombobox items={ITEMS} placeholder="Search…" emptyMessage="No results found." />);
    const input = screen.getByRole("combobox");
    await user.click(input);
    await user.type(input, "vue");
    await waitFor(() => {
      expect(screen.getByText("Vue")).toBeTruthy();
      expect(screen.queryByText("No results found.")).toBeFalsy();
    });
  });

  it("shows the empty block only — never any item — when the query matches nothing", async () => {
    const user = userEvent.setup();
    render(<MosaicCombobox items={ITEMS} placeholder="Search…" emptyMessage="No results found." />);
    const input = screen.getByRole("combobox");
    await user.click(input);
    await user.type(input, "zzz-nonexistent");
    await waitFor(() => {
      expect(screen.getByText("No results found.")).toBeTruthy();
      expect(screen.queryAllByRole("option").length).toBe(0);
    });
  });

  // ── Placement props: constrained, exposed via public API ──────────────────

  it("accepts side/align/collisionPadding and threads them to the Positioner (data-side reflects the requested side)", async () => {
    const user = userEvent.setup();
    render(
      <MosaicCombobox
        items={ITEMS}
        placeholder="Search…"
        emptyMessage="No results found."
        side="right"
        align="start"
        collisionPadding={16}
      />,
    );
    const input = screen.getByRole("combobox");
    await user.click(input);
    await user.type(input, "a");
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
          <MosaicCombobox
            items={ITEMS}
            placeholder="Search…"
            emptyMessage="No results found."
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
        await user.type(input, "a");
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
      await user.type(input, "a");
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
      <MosaicCombobox items={ITEMS} placeholder="Search…" emptyMessage="No results found." />,
    );
    const withDefaultPadding = await readAvailableHeight();
    baseline.unmount();

    const with16 = render(
      <MosaicCombobox
        items={ITEMS}
        placeholder="Search…"
        emptyMessage="No results found."
        collisionPadding={16}
      />,
    );
    const withPadding16 = await readAvailableHeight();
    with16.unmount();

    render(
      <MosaicCombobox
        items={ITEMS}
        placeholder="Search…"
        emptyMessage="No results found."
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
        <MosaicCombobox
          items={ITEMS}
          placeholder="Search…"
          emptyMessage="No results found."
          collisionBoundary={{ x: 0, y: 0, width: 300, height: 200 }}
        />,
      );
      const input = screen.getByRole("combobox");
      await user.click(input);
      await user.type(input, "a");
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
  // ── Host-filtered mode: the host searches a server as the user types ─────

  describe("host-filtered mode", () => {
    it("calls onInputValueChange with the typed text first, then the reason", async () => {
      const user = userEvent.setup();
      const onInputValueChange = vi.fn();
      render(
        <MosaicCombobox
          items={ITEMS}
          placeholder="Search…"
          emptyMessage="No results found."
          onInputValueChange={onInputValueChange}
        />,
      );
      const input = screen.getByRole("combobox");
      await user.click(input);
      await user.type(input, "Re");
      expect(onInputValueChange).toHaveBeenLastCalledWith("Re", "input");
      // The host receives the text and the reason alone, never base-ui's event details.
      for (const call of onInputValueChange.mock.calls) expect(call).toHaveLength(2);
    });

    it("shows every host item, including those not containing the typed text", async () => {
      const user = userEvent.setup();
      render(
        <MosaicCombobox
          items={ITEMS}
          hostFiltered
          placeholder="Search…"
          emptyMessage="No results found."
        />,
      );
      const input = screen.getByRole("combobox");
      await user.click(input);
      await user.type(input, "zzz");
      await waitFor(() => {
        expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
          "React",
          "Vue",
          "Svelte",
          "Angular",
        ]);
      });
      expect(screen.queryByText("No results found.")).toBeFalsy();
    });

    it("renders the host-supplied statusMessage inside the open popup, in place of the empty message", async () => {
      const user = userEvent.setup();
      render(
        <MosaicCombobox
          items={[]}
          hostFiltered
          placeholder="Search…"
          emptyMessage="No results found."
          statusMessage="Searching the directory…"
        />,
      );
      const input = screen.getByRole("combobox");
      await user.click(input);
      await user.type(input, "a");
      await waitFor(() => {
        const status = screen.getByText("Searching the directory…");
        expect(status.closest("[data-slot='combobox-status']")).toBeTruthy();
        // Inside the open popup: under the Positioner (which carries data-side).
        expect(status.closest("[data-side]")).toBeTruthy();
      });
      // The popup is open and settled: the point where the empty message WOULD have mounted
      // had the status not replaced it. Only now is its absence meaningful.
      await waitFor(() => expect(input.getAttribute("aria-expanded")).toBe("true"));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));
      });
      expect(screen.getByText("Searching the directory…")).toBeTruthy();
      expect(screen.queryByText("No results found.")).toBeFalsy();
    });

    it("selects with ArrowDown + Enter in host-filtered mode", async () => {
      const user = userEvent.setup();
      const onValueChange = vi.fn();
      render(
        <MosaicCombobox
          items={ITEMS}
          hostFiltered
          placeholder="Search…"
          emptyMessage="No results found."
          onValueChange={onValueChange}
        />,
      );
      const input = screen.getByRole("combobox");
      await user.click(input);
      // Same drive as "navigates items with ArrowDown / ArrowUp keys": ONE keystroke, then
      // wait for the autoHighlight. "z" matches no label, so only host-filtered mode can
      // list the four items. Several keystrokes before the arrow key are a different
      // drive from the one this suite proves, and are not what this case measures.
      await user.type(input, "z");
      await waitFor(() => {
        expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
          "React",
          "Vue",
          "Svelte",
          "Angular",
        ]);
      });
      // autoHighlight puts the first host item active; ArrowDown moves to the second.
      await waitFor(() => expectActiveOption(input, "React"));
      await user.keyboard("{ArrowDown}");
      await waitFor(() => expectActiveOption(input, "Vue"));
      await user.keyboard("{Enter}");
      expect(onValueChange).toHaveBeenCalled();
      expect(onValueChange.mock.calls[0][0]).toBe("vue");
    });
  });

  describe("selected label in the input", () => {
    it("shows the picked item's label, not its raw value, after a click pick", async () => {
      const user = userEvent.setup();
      const items = [
        { value: "copro:C001", label: "Residence Les Tilleuls" },
        { value: "copro:C002", label: "Residence Les Acacias" },
      ];
      render(<MosaicCombobox items={items} placeholder="Search…" emptyMessage="No results." />);
      const input = screen.getByRole("combobox") as HTMLInputElement;
      await user.click(input);
      await user.click(await screen.findByRole("option", { name: "Residence Les Acacias" }));
      await waitFor(() => expect(input.value).toBe("Residence Les Acacias"));
    });

    it("shows the label of a controlled initial value present in items", () => {
      const items = [
        { value: "copro:C001", label: "Residence Les Tilleuls" },
        { value: "copro:C002", label: "Residence Les Acacias" },
      ];
      render(
        <MosaicCombobox
          items={items}
          value="copro:C002"
          placeholder="Search…"
          emptyMessage="No results."
        />,
      );
      expect((screen.getByRole("combobox") as HTMLInputElement).value).toBe(
        "Residence Les Acacias",
      );
    });

    it("keeps the picked label in host-filtered mode when the host replaces items with a list not containing it", async () => {
      const user = userEvent.setup();
      const first = [
        { value: "copro:C001", label: "Residence Les Tilleuls" },
        { value: "copro:C002", label: "Residence Les Acacias" },
      ];
      const second = [{ value: "copro:C009", label: "Residence Les Pins" }];
      const props = { hostFiltered: true, placeholder: "Search…", emptyMessage: "No results." };
      const { rerender } = render(<MosaicCombobox items={first} {...props} />);
      const input = screen.getByRole("combobox") as HTMLInputElement;
      await user.click(input);
      await user.click(await screen.findByRole("option", { name: "Residence Les Tilleuls" }));
      await waitFor(() => expect(input.value).toBe("Residence Les Tilleuls"));
      rerender(<MosaicCombobox items={second} selectedLabel="Residence Les Tilleuls" {...props} />);
      await waitFor(() => expect(input.value).toBe("Residence Les Tilleuls"));
    });

    it("shows selectedLabel for a controlled value that is not among items", () => {
      render(
        <MosaicCombobox
          items={[{ value: "copro:C009", label: "Residence Les Pins" }]}
          value="copro:C001"
          selectedLabel="Residence Les Tilleuls"
          placeholder="Search…"
          emptyMessage="No results."
        />,
      );
      expect((screen.getByRole("combobox") as HTMLInputElement).value).toBe(
        "Residence Les Tilleuls",
      );
    });

    it("falls back to the raw value when nothing matches and no selectedLabel is given", () => {
      render(
        <MosaicCombobox
          items={[{ value: "copro:C009", label: "Residence Les Pins" }]}
          value="copro:C001"
          placeholder="Search…"
          emptyMessage="No results."
        />,
      );
      expect((screen.getByRole("combobox") as HTMLInputElement).value).toBe("copro:C001");
    });

    it("shows the matching item's label over a different selectedLabel when the value is among items", () => {
      render(
        <MosaicCombobox
          items={[
            { value: "copro:C001", label: "Residence Les Tilleuls" },
            { value: "copro:C002", label: "Residence Les Acacias" },
          ]}
          value="copro:C001"
          selectedLabel="Stale host label"
          placeholder="Search…"
          emptyMessage="No results."
        />,
      );
      expect((screen.getByRole("combobox") as HTMLInputElement).value).toBe(
        "Residence Les Tilleuls",
      );
    });

    it("keeps the picked label after a rerender with new items and no selectedLabel", async () => {
      const user = userEvent.setup();
      const first = [
        { value: "copro:C001", label: "Residence Les Tilleuls" },
        { value: "copro:C002", label: "Residence Les Acacias" },
      ];
      const second = [{ value: "copro:C009", label: "Residence Les Pins" }];
      const props = { hostFiltered: true, placeholder: "Search…", emptyMessage: "No results." };
      const { rerender } = render(<MosaicCombobox items={first} {...props} />);
      const input = screen.getByRole("combobox") as HTMLInputElement;
      await user.click(input);
      await user.click(await screen.findByRole("option", { name: "Residence Les Acacias" }));
      await waitFor(() => expect(input.value).toBe("Residence Les Acacias"));
      rerender(<MosaicCombobox items={second} {...props} />);
      await waitFor(() => expect(input.value).toBe("Residence Les Acacias"));
    });
  });

  // ── several keystrokes with an unchanged list, then ArrowDown ──

  describe("multi-keystroke keyboard navigation", () => {
    const AL_ITEMS = [
      { value: "alpha", label: "Alpha" },
      { value: "alpine", label: "Alpine" },
    ];

    it.each([
      ["default mode", false],
      ["host-filtered mode", true],
    ] as const)(
      "%s: type 'al', ArrowDown, Enter selects the second item",
      async (_mode, hostFiltered) => {
        const user = userEvent.setup();
        const onValueChange = vi.fn();
        render(
          <MosaicCombobox
            items={AL_ITEMS}
            hostFiltered={hostFiltered}
            placeholder="Search…"
            emptyMessage="No results found."
            onValueChange={onValueChange}
          />,
        );
        const input = screen.getByRole("combobox");
        await user.click(input);
        await user.type(input, "al");
        // "a" and "al" both match Alpha and Alpine: the list is identical across the keystrokes.
        await waitFor(() => {
          expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
            "Alpha",
            "Alpine",
          ]);
        });
        await waitFor(() => expectActiveOption(input, "Alpha"));
        await user.keyboard("{ArrowDown}");
        await waitFor(() => expectActiveOption(input, "Alpine"));
        await user.keyboard("{Enter}");
        expect(onValueChange).toHaveBeenCalled();
        expect(onValueChange.mock.calls[0][0]).toBe("alpine");
      },
    );
  });

  describe("free-text mode", () => {
    it("keeps typed text that matches no item when the popup closes with Escape", async () => {
      const user = userEvent.setup();
      render(<MosaicCombobox freeText items={ITEMS} placeholder="Search…" emptyMessage="None." />);
      const input = screen.getByRole("combobox") as HTMLInputElement;
      await user.click(input);
      await user.type(input, "Jean Martin");
      await user.keyboard("{Escape}");
      await waitFor(() => expect(input.getAttribute("aria-expanded")).toBe("false"));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));
      });
      expect(input.value).toBe("Jean Martin");
    });

    it("keeps typed text that matches no item when the input loses focus", async () => {
      const user = userEvent.setup();
      render(
        <>
          <MosaicCombobox freeText items={ITEMS} placeholder="Search…" emptyMessage="None." />
          <button type="button">elsewhere</button>
        </>,
      );
      const input = screen.getByRole("combobox") as HTMLInputElement;
      await user.click(input);
      await user.type(input, "Jean Martin");
      await user.tab();
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "elsewhere", hidden: true }),
      );
      await waitFor(() => expect(input.getAttribute("aria-expanded")).toBe("false"));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));
      });
      expect(input.value).toBe("Jean Martin");
    });

    it("without freeText, typed text that matches no item is dropped when the popup closes", async () => {
      const user = userEvent.setup();
      render(<MosaicCombobox items={ITEMS} placeholder="Search…" emptyMessage="None." />);
      const input = screen.getByRole("combobox") as HTMLInputElement;
      await user.click(input);
      await user.type(input, "Jean Martin");
      await user.keyboard("{Escape}");
      await waitFor(() => expect(input.value).toBe(""));
    });

    it("renders a prefilled inputValue with no selected value", () => {
      render(
        <MosaicCombobox
          freeText
          items={ITEMS}
          inputValue="Jean Martin"
          placeholder="Search…"
          emptyMessage="None."
        />,
      );
      expect((screen.getByRole("combobox") as HTMLInputElement).value).toBe("Jean Martin");
    });

    it("keeps a prefilled inputValue after the popup opens and closes without typing", async () => {
      const user = userEvent.setup();
      render(
        <MosaicCombobox
          freeText
          items={ITEMS}
          inputValue="Jean Martin"
          placeholder="Search…"
          emptyMessage="None."
        />,
      );
      const input = screen.getByRole("combobox") as HTMLInputElement;
      await user.click(input);
      await user.keyboard("{Escape}");
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));
      });
      expect(input.value).toBe("Jean Martin");
    });

    it("picking an item sets the input to its label and reports its value", async () => {
      const user = userEvent.setup();
      const onValueChange = vi.fn();
      render(
        <MosaicCombobox
          freeText
          items={ITEMS}
          onValueChange={onValueChange}
          placeholder="Search…"
          emptyMessage="None."
        />,
      );
      const input = screen.getByRole("combobox") as HTMLInputElement;
      await user.click(input);
      await user.type(input, "Vu");
      await user.click(await screen.findByRole("option", { name: "Vue" }));
      expect(onValueChange).toHaveBeenCalledWith("vue");
      await waitFor(() => expect(input.value).toBe("Vue"));
    });
  });

  describe("onInputValueChange reason", () => {
    it("reports 'input' for each keystroke", async () => {
      const user = userEvent.setup();
      const onInputValueChange = vi.fn();
      render(
        <MosaicCombobox
          items={ITEMS}
          onInputValueChange={onInputValueChange}
          placeholder="Search…"
          emptyMessage="None."
        />,
      );
      const input = screen.getByRole("combobox");
      await user.click(input);
      await user.type(input, "Re");
      expect(onInputValueChange.mock.calls).toEqual([
        ["R", "input"],
        ["Re", "input"],
      ]);
    });

    it("reports 'pick' for the rewrite that follows a pick", async () => {
      const user = userEvent.setup();
      const onInputValueChange = vi.fn();
      render(
        <MosaicCombobox
          items={ITEMS}
          onInputValueChange={onInputValueChange}
          placeholder="Search…"
          emptyMessage="None."
        />,
      );
      const input = screen.getByRole("combobox");
      await user.click(input);
      await user.type(input, "Vu");
      await user.click(await screen.findByRole("option", { name: "Vue" }));
      await waitFor(() => expect(onInputValueChange).toHaveBeenLastCalledWith("Vue", "pick"));
    });

    it("reports 'clear' when closing the popup empties text that matched no item", async () => {
      const user = userEvent.setup();
      const onInputValueChange = vi.fn();
      render(
        <MosaicCombobox
          items={ITEMS}
          onInputValueChange={onInputValueChange}
          placeholder="Search…"
          emptyMessage="None."
        />,
      );
      const input = screen.getByRole("combobox");
      await user.click(input);
      await user.type(input, "zz");
      await user.keyboard("{Escape}");
      await waitFor(() => expect(onInputValueChange).toHaveBeenLastCalledWith("", "clear"));
    });

    it("reports 'revert' when closing the popup restores the selected label", async () => {
      const user = userEvent.setup();
      const onInputValueChange = vi.fn();
      render(
        <MosaicCombobox
          items={ITEMS}
          value="react"
          onInputValueChange={onInputValueChange}
          placeholder="Search…"
          emptyMessage="None."
        />,
      );
      const input = screen.getByRole("combobox");
      await user.click(input);
      await user.type(input, "zz");
      onInputValueChange.mockClear();
      await user.keyboard("{Escape}");
      await waitFor(() => expect(onInputValueChange).toHaveBeenLastCalledWith("React", "revert"));
    });

    it("keeps working with a handler that reads only the text", async () => {
      const user = userEvent.setup();
      const seen: string[] = [];
      render(
        <MosaicCombobox
          items={ITEMS}
          onInputValueChange={(text) => seen.push(text)}
          placeholder="Search…"
          emptyMessage="None."
        />,
      );
      const input = screen.getByRole("combobox");
      await user.click(input);
      await user.type(input, "Re");
      expect(seen).toEqual(["R", "Re"]);
    });
  });
});
