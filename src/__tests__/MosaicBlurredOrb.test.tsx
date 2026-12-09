/**
 * MosaicBlurredOrb — RED-first tests
 * Contract: renders without crash; accepts color/size/position props
 */

import { render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MosaicBlurredOrb } from "../components/blurred-orb/MosaicBlurredOrb.js";

describe("MosaicBlurredOrb", () => {
  it("renders without crashing", () => {
    const { unmount } = render(<MosaicBlurredOrb />);
    unmount();
  });

  it("renders a decorative element", () => {
    const { container } = render(<MosaicBlurredOrb />);
    expect(container.firstChild).toBeTruthy();
  });

  it("accepts colors, size, and position props", () => {
    const { container } = render(
      <MosaicBlurredOrb
        colors={["oklch(0.7 0.2 250)", "oklch(0.6 0.15 300)"]}
        size={400}
        position={{ top: "10%", left: "20%" }}
      />,
    );
    expect(container.firstChild).toBeTruthy();
  });
});

/** Every literal `oklch(...)` colour in a server-rendered tree (style strings included). */
function oklchLiterals(markup: string): string[] {
  return markup.match(/oklch\([^)]*\)/g) ?? [];
}

describe("MosaicBlurredOrb — theme tokens (decorative default kept on purpose)", () => {
  it("default render: only the two documented decorative gradient stops remain", () => {
    const markup = renderToStaticMarkup(<MosaicBlurredOrb />);
    // Positive control: the gradient is really rendered into the markup.
    expect(markup).toContain("radial-gradient(");
    // Kept on purpose, reason written beside the default in MosaicBlurredOrb.tsx:
    // a chromatic decorative glow has no wired theme token carrying its intent.
    expect(oklchLiterals(markup)).toEqual(["oklch(0.7 0.15 250)", "oklch(0.65 0.18 290)"]);
  });

  it("a host-supplied token colour replaces the default literals entirely", () => {
    const markup = renderToStaticMarkup(
      <MosaicBlurredOrb colors={["var(--primary)", "var(--accent)"]} />,
    );
    expect(markup).toContain("var(--primary)");
    expect(oklchLiterals(markup)).toEqual([]);
  });
});
