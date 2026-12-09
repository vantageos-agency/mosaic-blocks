/**
 * MosaicStatsGrid — RED-first tests (T3-A Batch A)
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MosaicStatsGrid } from "./MosaicStatsGrid.js";

afterEach(() => cleanup());

describe("MosaicStatsGrid", () => {
  const stats = [
    { label: "Users", value: "10K+" },
    { label: "Uptime", value: "99.9%" },
    { label: "Countries", value: "50+" },
  ];

  it("renders without crashing", () => {
    render(<MosaicStatsGrid stats={stats} />);
  });

  it("renders all stat values", () => {
    render(<MosaicStatsGrid stats={stats} />);
    expect(screen.getByText("10K+")).toBeDefined();
    expect(screen.getByText("99.9%")).toBeDefined();
    expect(screen.getByText("50+")).toBeDefined();
  });

  it("renders all stat labels", () => {
    render(<MosaicStatsGrid stats={stats} />);
    expect(screen.getByText("Users")).toBeDefined();
    expect(screen.getByText("Uptime")).toBeDefined();
    expect(screen.getByText("Countries")).toBeDefined();
  });
});

/** Every class token carrying a literal OKLCH colour, across the whole rendered tree. */
function oklchClassTokens(root: ParentNode): string[] {
  const elements = Array.from(root.querySelectorAll("[class]"));
  // Positive control: the scan saw real elements, so an empty result is a measurement.
  expect(elements.length).toBeGreaterThan(0);
  // getAttribute, not .className: an <svg> className is an SVGAnimatedString.
  return elements.flatMap((el) =>
    (el.getAttribute("class") ?? "").split(/\s+/).filter((token) => token.includes("oklch(")),
  );
}

describe("MosaicStatsGrid — theme tokens (no literal OKLCH)", () => {
  it("paints every element with theme tokens, never a literal OKLCH colour", () => {
    const { container } = render(
      <MosaicStatsGrid
        stats={[{ label: "Users", value: "10K+" }]}
        heading="By the numbers"
        subtext="Sub"
      />,
    );
    expect(oklchClassTokens(container)).toEqual([]);
    expect(screen.getByText("10K+").getAttribute("class")).toMatch(
      /(?:^|\s)text-foreground(?:\s|$)/,
    );
  });
});
