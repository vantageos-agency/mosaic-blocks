/**
 * MosaicButton — a consumer className wins over a conflicting base class without
 * `!` (task k171ghv4fvzxxt46yqp7h1j0th8m1xmh, D5).
 */

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MosaicButton } from "./Button.js";

function classesOf(el: HTMLElement): string[] {
  return el.className.split(/\s+/).filter(Boolean);
}

describe("MosaicButton className merge", () => {
  it("drops the base classes the consumer className overrides", () => {
    render(<MosaicButton className="rounded-full bg-primary px-6">Save</MosaicButton>);
    const classes = classesOf(screen.getByRole("button"));
    expect(classes).toContain("rounded-full");
    expect(classes).toContain("bg-primary");
    expect(classes).toContain("px-6");
    expect(classes).not.toContain("rounded-md");
    expect(classes).not.toContain("bg-foreground");
    expect(classes).not.toContain("px-4");
  });

  it("keeps the base classes the consumer className does not touch", () => {
    render(<MosaicButton className="rounded-full">Save</MosaicButton>);
    const classes = classesOf(screen.getByRole("button"));
    expect(classes).toContain("inline-flex");
    expect(classes).toContain("h-9");
    expect(classes).toContain("bg-foreground");
  });
});
