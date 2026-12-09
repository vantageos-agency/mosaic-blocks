/**
 * MosaicFallingPattern — RED-first tests
 * Contract: renders without crash; accepts density/color props; aria-hidden
 */

import { render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MosaicFallingPattern } from "../components/falling-pattern/MosaicFallingPattern.js";

describe("MosaicFallingPattern", () => {
  it("renders without crashing", () => {
    const { unmount } = render(<MosaicFallingPattern />);
    unmount();
  });

  it("renders a decorative SVG/div", () => {
    const { container } = render(<MosaicFallingPattern />);
    expect(container.firstChild).toBeTruthy();
  });

  it("accepts density and color props", () => {
    const { container } = render(<MosaicFallingPattern density={20} color="oklch(0.7 0.1 250)" />);
    expect(container.firstChild).toBeTruthy();
  });

  it("is aria-hidden (purely decorative)", () => {
    const { container } = render(<MosaicFallingPattern />);
    const el = container.firstChild as Element;
    expect(el.getAttribute("aria-hidden")).toBe("true");
  });
});

/** Every literal `oklch(...)` colour in a server-rendered tree (style strings included). */
function oklchLiterals(markup: string): string[] {
  return markup.match(/oklch\([^)]*\)/g) ?? [];
}

describe("MosaicFallingPattern — theme tokens (no literal OKLCH by default)", () => {
  it("default render: dots and falling dots use the border token, no literal OKLCH colour", () => {
    const markup = renderToStaticMarkup(<MosaicFallingPattern density={4} />);
    // Positive control: the grid dot and the falling dots are really rendered.
    expect(markup).toContain("<circle");
    expect(markup).toContain("mosaic-falling-dot");
    expect(oklchLiterals(markup)).toEqual([]);
    expect(markup).toContain("var(--border)");
  });

  it("a host-supplied colour still reaches the grid dot and the falling dots", () => {
    const markup = renderToStaticMarkup(<MosaicFallingPattern density={2} color="var(--ring)" />);
    // 1 grid dot + 2 falling dots (density=2 columns).
    expect(markup.match(/var\(--ring\)/g)?.length).toBe(3);
  });
});
