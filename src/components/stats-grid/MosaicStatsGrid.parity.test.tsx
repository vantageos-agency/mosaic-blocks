/**
 * MosaicStatsGrid — card variant and corner accent (task k171ghv4fvzxxt46yqp7h1j0th8m1xmh, D1).
 */

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MosaicStatsGrid } from "./MosaicStatsGrid.js";

const stats = [
  { value: "12", label: "Keys out", accent: "var(--color-chart-1)" },
  { value: "4", label: "Overdue", accent: true as const },
  { value: "99%", label: "Returned" },
];

describe("MosaicStatsGrid variant='cards'", () => {
  it("renders one rounded tile per stat", () => {
    const { container } = render(<MosaicStatsGrid variant="cards" stats={stats} />);
    const cards = container.querySelectorAll('[data-slot="stats-grid-card"]');
    expect(cards).toHaveLength(3);
    for (const card of cards) {
      expect(card.className).toContain("rounded-xl");
      expect(card.className).toContain("bg-card");
    }
  });

  it("renders a corner accent coloured by the item's accent value", () => {
    const { container } = render(<MosaicStatsGrid variant="cards" stats={stats} />);
    const cards = container.querySelectorAll<HTMLElement>('[data-slot="stats-grid-card"]');
    const accent = cards[0]?.querySelector<HTMLElement>('[data-slot="stats-grid-accent"]');
    expect(accent).not.toBeNull();
    expect(accent?.getAttribute("aria-hidden")).toBe("true");
    expect(accent?.style.getPropertyValue("--mosaic-stats-grid-item-accent")).toBe(
      "var(--color-chart-1)",
    );
  });

  it("an accent of true resolves to the theme token, never a literal colour", () => {
    const { container } = render(<MosaicStatsGrid variant="cards" stats={stats} />);
    const cards = container.querySelectorAll<HTMLElement>('[data-slot="stats-grid-card"]');
    const accent = cards[1]?.querySelector<HTMLElement>('[data-slot="stats-grid-accent"]');
    expect(accent?.style.getPropertyValue("--mosaic-stats-grid-item-accent")).toBe(
      "var(--mosaic-stats-grid-accent, var(--color-primary))",
    );
  });

  it("an item without accent renders no corner", () => {
    const { container } = render(<MosaicStatsGrid variant="cards" stats={stats} />);
    const cards = container.querySelectorAll<HTMLElement>('[data-slot="stats-grid-card"]');
    expect(cards[2]?.querySelector('[data-slot="stats-grid-accent"]')).toBeNull();
  });

  it("the default grid variant renders no card and no accent", () => {
    const { container } = render(<MosaicStatsGrid stats={stats} />);
    expect(container.querySelector('[data-slot="stats-grid-card"]')).toBeNull();
    expect(container.querySelector('[data-slot="stats-grid-accent"]')).toBeNull();
  });
});
