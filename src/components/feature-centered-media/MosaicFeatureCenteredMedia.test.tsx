/**
 * MosaicFeatureCenteredMedia — RED-first tests (T3-A Batch A)
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MosaicFeatureCenteredMedia } from "./MosaicFeatureCenteredMedia.js";

afterEach(() => cleanup());

describe("MosaicFeatureCenteredMedia", () => {
  it("renders without crashing", () => {
    render(<MosaicFeatureCenteredMedia title="Feature title" body="Feature body" />);
  });

  it("renders the title", () => {
    render(<MosaicFeatureCenteredMedia title="Our features" body="Description here" />);
    expect(screen.getByText("Our features")).toBeDefined();
  });

  it("renders the body", () => {
    render(<MosaicFeatureCenteredMedia title="Our features" body="Description here" />);
    expect(screen.getByText("Description here")).toBeDefined();
  });

  it("renders media slot when provided", () => {
    render(
      <MosaicFeatureCenteredMedia
        title="Our features"
        body="Description here"
        media={<img src="/test.png" alt="feature media" />}
      />,
    );
    expect(screen.getByAltText("feature media")).toBeDefined();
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

describe("MosaicFeatureCenteredMedia — theme tokens (no literal OKLCH)", () => {
  it("paints every element with theme tokens, never a literal OKLCH colour", () => {
    const { container } = render(
      <MosaicFeatureCenteredMedia
        title="Our features"
        body="Description here"
        features={[{ id: "f1", title: "Fast", description: "Deploy in seconds." }]}
        media={<img src="/test.png" alt="feature media" />}
      />,
    );
    expect(oklchClassTokens(container)).toEqual([]);
    expect(screen.getByText("Our features").getAttribute("class")).toMatch(
      /(?:^|\s)text-foreground(?:\s|$)/,
    );
    expect(screen.getByText("Description here").getAttribute("class")).toMatch(
      /(?:^|\s)text-muted-foreground(?:\s|$)/,
    );
  });
});
