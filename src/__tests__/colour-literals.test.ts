/**
 * The shared colour-literal scanner (src/__tests__/helpers/colour-literals.ts):
 * one MUST_BLOCK case per form of its derived domain, and the MUST_PASS cases a
 * themed block legitimately writes.
 */

import { describe, expect, it } from "vitest";
import { colourLiteralsIn, scanColourLiterals } from "./helpers/colour-literals.js";

function classScan(className: string) {
  return scanColourLiterals(`<div class="${className}"></div>`);
}

describe("scanColourLiterals — every form of a colour literal is reported", () => {
  const literalClasses = [
    "bg-[#1a1]",
    "bg-[#1a1a]",
    "bg-[#1a1a1a]",
    "bg-[#1a1a1a80]",
    "text-[rgb(10_20_30)]",
    "text-[rgba(10,20,30,0.5)]",
    "border-[hsl(200_50%_50%)]",
    "border-[hsla(200,50%,50%,0.5)]",
    "fill-[hwb(200_10%_10%)]",
    "stroke-[lab(50%_40_30)]",
    "ring-[lch(50%_40_30)]",
    "outline-[oklab(0.5_0.1_0.1)]",
    "from-[oklch(0.7_0.15_250)]",
    "via-[color(display-p3_1_0_0)]",
    "to-[color-mix(in_oklab,var(--primary),white)]",
    "bg-[red]",
    "bg-[RebeccaPurple]",
    "hover:bg-[#fff]/50",
    "[&_svg]:fill-[tomato]",
    "shadow-[0_1px_3px_oklch(0_0_0_/_0.06)]",
    "[background-color:#000]",
    "[--glow:oklch(0.7_0.15_250)]",
    "bg-red-500",
    "text-white",
    "border-t-black/10",
  ];
  for (const token of literalClasses) {
    it(`class token ${token}`, () => {
      expect(classScan(token)).toEqual({ literals: [token], unrecognised: [] });
    });
  }

  // A palette value followed by an opacity modifier: one case per modifier form the
  // installed Tailwind parses after `/` (bare number, `[value]`, `(--var)`), on a
  // shaded family, on black/white, and on a bordered side.
  const modifiedPaletteClasses = [
    "bg-red-500/[0.5]",
    "bg-black/[.04]",
    "text-slate-900/(--alpha)",
    "bg-red-500/[50%]",
    "bg-red-500/12.5",
    "text-white/50",
    "bg-white/[0.5]",
    "bg-black/(--alpha)",
    "bg-black/12.5",
    "border-t-red-500/[0.5]",
    "border-x-white/(--alpha)",
    "divide-y-black/[.1]",
    "dark:hover:!bg-zinc-950/[0.5]",
  ];
  for (const token of modifiedPaletteClasses) {
    it(`palette token with a modifier ${token}`, () => {
      expect(classScan(token)).toEqual({ literals: [token], unrecognised: [] });
    });
  }

  it("style and SVG colour attributes, each literal named (style before fill/stroke)", () => {
    const markup =
      '<svg fill="#123456"><circle stroke="hsl(1 2% 3%)" style="background:radial-gradient(circle, oklch(0.7 0.15 250) 0%, navy 100%)"></circle></svg>';
    expect(scanColourLiterals(markup)).toEqual({
      literals: ["#123456", "oklch(0.7 0.15 250)", "navy", "hsl(1 2% 3%)"],
      unrecognised: [],
    });
  });
});

describe("scanColourLiterals — an unrecognised colour-utility value fails loud", () => {
  const unrecognisedClasses = [
    "bg-[Canvas]",
    "text-[tomatoish]",
    "[color:light-dark(var(--a),var(--b))]",
  ];
  for (const token of unrecognisedClasses) {
    it(`class token ${token}`, () => {
      expect(classScan(token)).toEqual({ literals: [], unrecognised: [token] });
    });
  }

  // A modifier the grammar does not parse (empty brackets, a parenthesised value that
  // is not a custom property, a second top-level `/`, a character outside the named
  // set), or a named palette opacity the scanner cannot resolve, is never stripped.
  const unparsedModifierClasses = [
    "bg-red-500/[]",
    "bg-red-500/(alpha)",
    "bg-red-500/50/50",
    "bg-red-500/half",
    "text-white/5$",
    "bg-primary/(alpha)",
    "bg-[var(--primary)]/[]",
  ];
  for (const token of unparsedModifierClasses) {
    it(`colour utility with an unparsed modifier ${token}`, () => {
      expect(classScan(token)).toEqual({ literals: [], unrecognised: [token] });
    });
  }
});

describe("scanColourLiterals — theme references, dimensions and neutral keywords pass", () => {
  const clean = [
    "bg-primary text-primary-foreground border-border ring-ring/50",
    "bg-[var(--primary)] text-[color:var(--foreground)] bg-(--card)",
    "shadow-[0_0_0_1px_var(--ring)] text-[14px] border-[2px] ring-[3px] from-[10%]",
    "bg-transparent border-transparent text-current bg-[transparent] fill-[currentcolor]",
    "scale-[0.98] backdrop-blur-[12px] w-[calc(100%-2rem)] bg-[url(/a.png)] bg-[length:200%]",
    "border-t border-2 text-sm shadow-sm outline-none divide-x",
    "bg-primary/[0.5] bg-primary/50 text-foreground/(--alpha) bg-(--card)/50",
    "bg-[var(--primary)]/[0.5] border-t-border/60 text-sm/6 text-lg/[1.75]",
  ];
  for (const className of clean) {
    it(className, () => {
      expect(classScan(className)).toEqual({ literals: [], unrecognised: [] });
    });
  }

  it("a fragment id or a variable name is never read as a colour", () => {
    expect(colourLiteralsIn("url(#face) var(--red) var(--color-tan)")).toEqual([]);
  });

  it("refuses to report a clean tree it did not see", () => {
    expect(() => scanColourLiterals("<p>text only</p>")).toThrow(/no element/);
  });
});
