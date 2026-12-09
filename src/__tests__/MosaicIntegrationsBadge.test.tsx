/**
 * MosaicIntegrationsBadge — RED-first tests
 * Contract: renders without crash; shows label; wraps in link when href provided
 */

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MosaicIntegrationsBadge } from "../components/integrations-badge/MosaicIntegrationsBadge.js";

describe("MosaicIntegrationsBadge", () => {
  it("renders without crashing", () => {
    const { unmount } = render(<MosaicIntegrationsBadge label="Stripe" />);
    unmount();
  });

  it("renders the label", () => {
    render(<MosaicIntegrationsBadge label="GitHub" />);
    expect(screen.getByText("GitHub")).toBeTruthy();
  });

  it("renders as anchor when href is provided", () => {
    render(<MosaicIntegrationsBadge label="Notion" href="https://notion.so" />);
    const link = screen.getByRole("link");
    expect(link).toBeTruthy();
    expect(link.getAttribute("href")).toBe("https://notion.so");
  });

  it("accepts logo slot", () => {
    const { container } = render(
      <MosaicIntegrationsBadge label="Slack" logo={<svg aria-label="Slack logo" />} />,
    );
    expect(container.firstChild).toBeTruthy();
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

/**
 * The only literal OKLCH colour allowed to remain, each with its reason written
 * beside it in MosaicIntegrationsBadge.tsx: the drop-shadow tint (black in both
 * themes; no shadow token is wired as a Tailwind utility in src/styles.css).
 */
const DOCUMENTED_KEPT_LITERALS = ["shadow-[0_1px_3px_oklch(0_0_0_/_0.06)]"];

describe("MosaicIntegrationsBadge — theme tokens (no literal OKLCH)", () => {
  it("as a span: only the documented shadow literal remains", () => {
    const { container } = render(
      <MosaicIntegrationsBadge label="Slack" logo={<svg aria-label="Slack logo" />} />,
    );
    expect(oklchClassTokens(container)).toEqual(DOCUMENTED_KEPT_LITERALS);
  });

  it("as a link (hover + focus states): only the documented shadow literal remains", () => {
    const { container } = render(
      <MosaicIntegrationsBadge label="Notion" href="https://notion.so" />,
    );
    expect(oklchClassTokens(container)).toEqual(DOCUMENTED_KEPT_LITERALS);
    const link = screen.getByRole("link").getAttribute("class") ?? "";
    expect(link).toMatch(/(?:^|\s)focus-visible:outline-ring(?:\s|$)/);
  });
});
