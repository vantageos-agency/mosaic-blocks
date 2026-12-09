/**
 * MosaicTestimonialsGrid — RED-first tests (T3-A Batch A)
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MosaicTestimonialsGrid } from "./MosaicTestimonialsGrid.js";

afterEach(() => cleanup());

describe("MosaicTestimonialsGrid", () => {
  const testimonials = [
    {
      id: "t1",
      quote: "This product changed everything.",
      author: "Alice Martin",
      role: "CTO",
    },
    {
      id: "t2",
      quote: "We ship twice as fast now.",
      author: "Bob Chen",
      role: "Lead Dev",
    },
  ];

  it("renders without crashing", () => {
    render(<MosaicTestimonialsGrid testimonials={testimonials} />);
  });

  it("renders all quotes", () => {
    render(<MosaicTestimonialsGrid testimonials={testimonials} />);
    expect(screen.getByText("This product changed everything.")).toBeDefined();
    expect(screen.getByText("We ship twice as fast now.")).toBeDefined();
  });

  it("renders all author names", () => {
    render(<MosaicTestimonialsGrid testimonials={testimonials} />);
    expect(screen.getByText("Alice Martin")).toBeDefined();
    expect(screen.getByText("Bob Chen")).toBeDefined();
  });

  it("renders all roles", () => {
    render(<MosaicTestimonialsGrid testimonials={testimonials} />);
    expect(screen.getByText("CTO")).toBeDefined();
    expect(screen.getByText("Lead Dev")).toBeDefined();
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

describe("MosaicTestimonialsGrid — theme tokens (no literal OKLCH)", () => {
  it("paints every element with theme tokens, never a literal OKLCH colour (initials avatar + featured + rest)", () => {
    const { container } = render(
      <MosaicTestimonialsGrid
        heading="What our customers say"
        testimonials={[
          { id: "t1", quote: "Q1", author: "Alice Martin", role: "CTO", logo: "/l.svg" },
          { id: "t2", quote: "Q2", author: "Bob Chen", role: "Lead Dev", avatar: "/b.jpg" },
          { id: "t3", quote: "Q3", author: "Cleo Diaz", role: "PM" },
        ]}
      />,
    );
    expect(oklchClassTokens(container)).toEqual([]);
    const card = container.querySelector("article")?.getAttribute("class") ?? "";
    expect(card).toMatch(/(?:^|\s)bg-card(?:\s|$)/);
    expect(card).toMatch(/(?:^|\s)border-border(?:\s|$)/);
  });
});
