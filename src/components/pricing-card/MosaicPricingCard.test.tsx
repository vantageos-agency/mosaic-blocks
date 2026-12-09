/**
 * MosaicPricingCard — RED-first tests (T3-A Batch A)
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MosaicPricingCard } from "./MosaicPricingCard.js";

afterEach(() => cleanup());

describe("MosaicPricingCard", () => {
  const features = ["Feature one", "Feature two", "Feature three"];

  it("renders without crashing", () => {
    render(
      <MosaicPricingCard
        tier="Pro"
        price="$19/mo"
        features={features}
        cta={{ label: "Get started", href: "#" }}
      />,
    );
  });

  it("renders the tier name", () => {
    render(
      <MosaicPricingCard
        tier="Enterprise"
        price="$99/mo"
        features={features}
        cta={{ label: "Contact us", href: "#" }}
      />,
    );
    expect(screen.getByText("Enterprise")).toBeDefined();
  });

  it("renders the price", () => {
    render(
      <MosaicPricingCard
        tier="Pro"
        price="$49/mo"
        features={features}
        cta={{ label: "Start", href: "#" }}
      />,
    );
    expect(screen.getByText("$49/mo")).toBeDefined();
  });

  it("renders all features", () => {
    render(
      <MosaicPricingCard
        tier="Pro"
        price="$19/mo"
        features={features}
        cta={{ label: "Start", href: "#" }}
      />,
    );
    expect(screen.getByText("Feature one")).toBeDefined();
    expect(screen.getByText("Feature two")).toBeDefined();
    expect(screen.getByText("Feature three")).toBeDefined();
  });

  it("renders highlighted state when prop is true", () => {
    const { container } = render(
      <MosaicPricingCard
        tier="Pro"
        price="$19/mo"
        features={features}
        cta={{ label: "Start", href: "#" }}
        highlighted
      />,
    );
    expect(container.firstChild).toBeDefined();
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

describe("MosaicPricingCard — theme tokens (no literal OKLCH)", () => {
  for (const highlighted of [false, true]) {
    it(`highlighted=${highlighted}: paints every element with theme tokens, never a literal OKLCH colour`, () => {
      const { container } = render(
        <MosaicPricingCard
          tier="Pro"
          price="$19/mo"
          features={["Feature one"]}
          cta={{ label: "Start", href: "#" }}
          highlighted={highlighted}
        />,
      );
      expect(oklchClassTokens(container)).toEqual([]);
    });
  }

  it("the included-feature check mark uses the success token", () => {
    const { container } = render(
      <MosaicPricingCard
        tier="Pro"
        price="$19/mo"
        features={["Feature one"]}
        cta={{ label: "Start", href: "#" }}
      />,
    );
    expect(container.querySelector("li svg")?.getAttribute("class")).toMatch(
      /(?:^|\s)text-success-700(?:\s|$)/,
    );
  });
});
