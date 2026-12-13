/**
 * MosaicSelect — a consumer className wins over a conflicting base class without
 * `!` (task k171ghv4fvzxxt46yqp7h1j0th8m1xmh, D5).
 */

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MosaicSelect } from "./MosaicSelect.js";

describe("MosaicSelect className merge", () => {
  it("drops the trigger base classes the consumer className overrides", () => {
    const { container } = render(
      <MosaicSelect
        items={[{ value: "a", label: "A" }]}
        placeholder="Pick"
        className="w-40 rounded-full h-11"
      />,
    );
    const trigger = container.querySelector('[data-slot="select"]') as HTMLElement;
    const classes = trigger.className.split(/\s+/);
    expect(classes).toContain("w-40");
    expect(classes).toContain("rounded-full");
    expect(classes).toContain("h-11");
    expect(classes).not.toContain("w-full");
    expect(classes).not.toContain("rounded-md");
    expect(classes).not.toContain("h-9");
    expect(classes).toContain("border-border");
  });
});
