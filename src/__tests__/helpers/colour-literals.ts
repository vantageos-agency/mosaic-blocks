/**
 * Colour-literal scanner shared by the theme tests of the blocks that follow the
 * light/dark theme. One copy, so widening the domain happens once.
 *
 * WHAT IT REPORTS. A colour written as a value instead of read from a theme token.
 * Such a colour paints the same in both themes.
 *
 * THE DOMAIN, DERIVED (never recalled). CSS Color Module 4 `<color>` grammar,
 * https://www.w3.org/TR/css-color-4/#color-syntax:
 *   - colour functions: rgb, rgba, hsl, hsla, hwb, lab, lch, oklab, oklch, color,
 *     plus color-mix (CSS Color 5, https://www.w3.org/TR/css-color-5/#color-mix).
 *     A color-mix counts as a literal even when its operands are tokens: it
 *     computes a colour no theme token names.
 *   - hex colours: 3, 4, 6 or 8 hex digits.
 *   - `<named-color>`: read at run time from the `NamedColor` union of `csstype`,
 *     the package that types `React.CSSProperties`. It is resolved through
 *     `@types/react`, a declared devDependency, so no keyword list is typed here.
 *   - Tailwind palette utilities: a colour-bearing utility whose value is a family
 *     of `tailwindcss/colors` (read from the installed package) with a shade, or
 *     `black` / `white`, with or without an opacity modifier. These are fixed
 *     colours outside the theme.
 *
 * THE MODIFIER GRAMMAR, READ FROM THE INSTALLED TAILWIND (tailwindcss 4.3.1,
 * `node_modules/tailwindcss/dist/lib.js`, minified, all on line 10):
 *   - lib.js:10:5151 — a candidate is split at every top-level `/` (brackets,
 *     parentheses, braces and quotes nest; `\` escapes). A second `/` rejects the
 *     candidate; so does a modifier the parser returns null for.
 *   - lib.js:10:6697 (the modifier parser) — exactly three forms:
 *       `[value]`  arbitrary, the value non-blank;
 *       `(--var)`  arbitrary `var(--var)`, the content starting with `--`;
 *       named      the whole modifier matching the named-character class
 *                  (lib.js:10:3455), anything else is null.
 *   - lib.js:10:20064 (colour + modifier) — an arbitrary modifier is applied as
 *     is; a named one is resolved against the `--opacity-*` theme keys, else
 *     accepted as a bare number when the bare-opacity test (lib.js:10:17703) holds:
 *     a non-negative number, a multiple of the step, written canonically.
 * The named-character class, the step and the bare-opacity test are read at load
 * time from that file (`deriveModifierGrammar`), which refuses to judge when it
 * cannot find their shapes. The parsing is mirrored here, with one declared
 * approximation: Tailwind's arbitrary-value validity check is reduced to a
 * bracket-balance check.
 * VERDICT for a colour utility: a palette value with no modifier, a bare number,
 * `[value]` or `(--var)` is a literal; a palette value with any other named
 * modifier is `unrecognised` (its `--opacity-*` resolution is not read here); a
 * modifier the grammar rejects is `unrecognised` on any colour utility, token or
 * not — never stripped.
 * NOT literals, by decision: `transparent`, `currentcolor`, `inherit` (they name no
 * colour of their own, so they follow whatever the theme paints), and a theme
 * reference: `var(--…)`, `theme(…)`, `--theme(…)`, the v4 shorthand `bg-(--x)`, or
 * any token utility such as `bg-primary`.
 *
 * WHERE IT LOOKS. Every element of the tree it is given:
 *   (a) the `style` attribute and the SVG colour presentation attributes (fill,
 *       stroke, stop-color, flood-color, lighting-color, color), scanned for every
 *       literal form above;
 *   (b) each class token: the utility after its variants, either `<utility>-[value]`
 *       (`_` read as a space) or an arbitrary property `[prop:value]`.
 * The colour-bearing utility prefixes are read at run time from
 * `COLOR_BEARING_PREFIXES` in scripts/theme-tokens-declared-guard.mjs, which
 * itself refuses to judge when the installed Tailwind registers a prefix it lacks.
 *
 * FAIL LOUD ON THE UNKNOWN. A bracket value in a colour-bearing utility (or in an
 * arbitrary colour property) that is neither a literal, nor a theme reference, nor
 * a plain dimension (length, number, percentage, `calc()`, `inset`, `none`…) is
 * returned in `unrecognised`, so the test that expects `[]` fails naming it.
 *
 * DECLARED LIMITS. A style set by React on a jsdom node is serialised by jsdom,
 * which may rewrite or drop a value it cannot parse; the blocks whose colours live
 * in `style` (BlurredOrb, FallingPattern) are therefore scanned on server-rendered
 * markup, which keeps the value exactly as written. In a style attribute, only
 * literals are reported: the unrecognised check covers class bracket values.
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import tailwindColors from "tailwindcss/colors";

export interface ColourScan {
  /** Class tokens, or literals in a style/presentation attribute, in document order. */
  literals: string[];
  /** Colour-utility bracket values that are neither a literal nor a theme reference. */
  unrecognised: string[];
}

const COLOUR_FUNCTIONS = [
  "rgb",
  "rgba",
  "hsl",
  "hsla",
  "hwb",
  "lab",
  "lch",
  "oklab",
  "oklch",
  "color",
  "color-mix",
];

const PRESENTATION_ATTRIBUTES = [
  "style",
  "fill",
  "stroke",
  "stop-color",
  "flood-color",
  "lighting-color",
  "color",
];

/** Tailwind type hints that declare a bracket value is not a colour. */
const NON_COLOUR_HINTS = new Set([
  "length",
  "size",
  // allow-undeclared-theme-token: a Tailwind type-hint name, not a utility
  "bg-size",
  "position",
  "image",
  "url",
  "number",
  "integer",
  "percentage",
  "line-width",
  "angle",
  "family-name",
  "absolute-size",
  "relative-size",
]);

/** Words a non-literal, non-reference colour-utility value may carry. */
const NEUTRAL_WORDS = new Set([
  "inset",
  "none",
  "auto",
  "transparent",
  "currentcolor",
  "inherit",
  "initial",
  "unset",
]);

const DIMENSION_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[a-z]+|%)?$/i;

function fail(message: string): never {
  throw new Error(`colour-literals: ${message}`);
}

// `__dirname`, not `import.meta.url`: under vitest's jsdom environment the module
// URL is not a file URL.
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");

function deriveNamedColours(): Set<string> {
  const fromHere = createRequire(path.join(REPO_ROOT, "package.json"));
  let csstypeTypes: string;
  try {
    const typesReact = fromHere.resolve("@types/react/package.json");
    csstypeTypes = createRequire(typesReact).resolve("csstype/index.d.ts");
  } catch (err) {
    return fail(`cannot resolve csstype through @types/react, refusing to guess: ${err}`);
  }
  const union = readFileSync(csstypeTypes, "utf8").match(/type NamedColor =([^;]*);/);
  if (!union?.[1]) return fail(`no \`type NamedColor\` union in ${csstypeTypes}`);
  const names = new Set(Array.from(union[1].matchAll(/"([a-z]+)"/g), (m) => m[1] ?? ""));
  // Positive control: both ends of the alphabet and the CSS Color 4 addition.
  for (const known of ["aliceblue", "rebeccapurple", "yellowgreen"]) {
    if (!names.has(known)) fail(`NamedColor read from ${csstypeTypes} lacks "${known}"`);
  }
  return names;
}

function deriveColourPrefixes(): string[] {
  const guard = path.join(REPO_ROOT, "scripts", "theme-tokens-declared-guard.mjs");
  const list = readFileSync(guard, "utf8").match(/const COLOR_BEARING_PREFIXES = \[([^\]]*)\]/);
  if (!list?.[1]) return fail(`no COLOR_BEARING_PREFIXES array in ${guard}`);
  const prefixes = Array.from(list[1].matchAll(/"([a-z-]+)"/g), (m) => m[1] ?? "");
  for (const known of ["bg", "text", "border", "shadow", "fill", "stroke", "from"]) {
    if (!prefixes.includes(known)) fail(`COLOR_BEARING_PREFIXES in ${guard} lacks "${known}"`);
  }
  // Longest first, so "ring-offset" is tried before "ring".
  return prefixes.sort((a, b) => b.length - a.length);
}

function derivePaletteFamilies(): Set<string> {
  const families = new Set(Object.keys(tailwindColors));
  for (const known of ["red", "slate", "black", "white"]) {
    if (!families.has(known)) fail(`tailwindcss/colors lacks the "${known}" family`);
  }
  for (const notAColour of ["inherit", "current", "transparent"]) families.delete(notAColour);
  return families;
}

interface ModifierGrammar {
  /** The class a named modifier must match as a whole. */
  namedModifier: RegExp;
  /** The step a bare opacity number must be a multiple of. */
  opacityStep: number;
}

/** Captures of `re` in `source`; refuses unless exactly one match. */
function only(source: string, re: RegExp, what: string, file: string): string[] {
  const found = Array.from(source.matchAll(re));
  if (found.length !== 1) fail(`${found.length} matches for ${what} in ${file}, refusing to guess`);
  return found[0]?.slice(1) ?? [];
}

function deriveModifierGrammar(): ModifierGrammar {
  const fromHere = createRequire(path.join(REPO_ROOT, "package.json"));
  let lib: string;
  try {
    lib = fromHere.resolve("tailwindcss");
  } catch (err) {
    return fail(`cannot resolve tailwindcss, refusing to guess the modifier grammar: ${err}`);
  }
  const src = readFileSync(lib, "utf8");
  // The modifier parser: `[value]`, then `(--var)`, then named, else null.
  const [parser = "", namedVar = ""] = only(
    src,
    /function (\w+)\(e\)\{if\(e\[0\]==="\["&&e\[e\.length-1\]==="\]"\)\{let i=\w+\(e\.slice\(1,-1\)\);return!\w+\(i\)\|\|i\.length===0\|\|i\.trim\(\)\.length===0\?null:\{kind:"arbitrary",value:i\}\}return e\[0\]==="\("&&e\[e\.length-1\]==="\)"\?\(e=e\.slice\(1,-1\),e\[0\]!=="-"\|\|e\[1\]!=="-"\|\|!\w+\(e\)\?null:\(e=`var\(\$\{e\}\)`,\{kind:"arbitrary",value:\w+\(e\)\}\)\):(\w+)\.test\(e\)\?\{kind:"named",value:e\}:null\}/g,
    "the three-form modifier parser",
    lib,
  );
  // The candidate split: a second top-level `/` or a null modifier rejects it.
  only(
    src,
    new RegExp(
      `let\\[\\w+,(\\w+)=null,(\\w+)\\]=\\w+\\(\\w+,"/"\\);if\\(\\2\\)return;let \\w+=\\1===null\\?null:${parser}\\(\\1\\);`,
      "g",
    ),
    "the candidate split at `/`",
    lib,
  );
  const [namedSource = ""] = only(
    src,
    new RegExp(`[,;\\s]${namedVar}=/(\\^\\[[^\\]]+\\]\\+\\$)/[,;]`, "g"),
    "the named-modifier class",
    lib,
  );
  // Colour + named modifier: `--opacity-*` theme key, else the bare-opacity test.
  const [bareTest = ""] = only(
    src,
    /\.resolve\(\w+\.value,\["--opacity"\]\);return \w+\?\w+\(\w+,\w+\):(\w+)\(\w+\.value\)\?\w+\(\w+,`\$\{\w+\.value\}%`\):null\}/g,
    "the colour opacity resolution",
    lib,
  );
  const [stepTest = "", step = ""] = only(
    src,
    new RegExp(`function ${bareTest}\\(e\\)\\{return (\\w+)\\(e,([\\d.]+)\\)\\}`, "g"),
    "the bare-opacity test",
    lib,
  );
  only(
    src,
    new RegExp(
      `function ${stepTest}\\(e,i\\)\\{let r=Number\\(e\\);return r>=0&&r%i===0&&String\\(r\\)===String\\(e\\)\\}`,
      "g",
    ),
    "the step test (non-negative, a multiple of the step, canonical)",
    lib,
  );
  const grammar = { namedModifier: new RegExp(namedSource), opacityStep: Number(step) };
  // Positive control: the forms every theme test relies on.
  if (!grammar.namedModifier.test("50") || grammar.namedModifier.test("5$"))
    fail(`named-modifier class ${namedSource} read from ${lib} does not behave as expected`);
  if (!(grammar.opacityStep > 0)) fail(`opacity step "${step}" read from ${lib} is not positive`);
  return grammar;
}

const NAMED_COLOURS = deriveNamedColours();
const COLOUR_PREFIXES = deriveColourPrefixes();
const PALETTE_FAMILIES = derivePaletteFamilies();
const MODIFIER_GRAMMAR = deriveModifierGrammar();

/** Index of the bracket closing the one opened at `open`, or -1. */
function closingIndex(text: string, open: number): number {
  const pairs: Record<string, string> = { "(": ")", "[": "]" };
  const stack: string[] = [];
  for (let i = open; i < text.length; i++) {
    const ch = text.charAt(i);
    const closer = pairs[ch];
    if (closer) stack.push(closer);
    else if (ch === stack[stack.length - 1]) {
      stack.pop();
      if (stack.length === 0) return i;
    }
  }
  return -1;
}

/** Replaces every `name(…)` call whose name matches with `replacement`. */
function replaceCalls(text: string, names: RegExp, replacement: (call: string) => string): string {
  let out = "";
  let rest = text;
  for (let m = names.exec(rest); m !== null; m = names.exec(rest)) {
    const open = m.index + m[0].length - 1;
    const close = closingIndex(rest, open);
    if (close === -1) fail(`unbalanced parenthesis in "${text}"`);
    out += rest.slice(0, m.index) + replacement(rest.slice(m.index, close + 1));
    rest = rest.slice(close + 1);
  }
  return out + rest;
}

const FUNCTION_CALL_RE = new RegExp(
  `(?<![\\w-])(?:${COLOUR_FUNCTIONS.map((f) => f.replace("-", "\\-")).join("|")})\\(`,
  "i",
);
const REFERENCE_CALL_RE = /(?<![\w-])(?:var|theme|--theme)\(/i;
const URL_CALL_RE = /(?<![\w-])url\(/i;
const MATHS_CALL_RE = /(?<![\w-])(?:calc|min|max|clamp)\(/i;
const HEX_RE = /(?<![\w-])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;
const WORD_RE = /(?<![\w-])[a-z]+(?![\w-])/gi;

/** Every colour literal in a CSS value, in order of appearance. */
export function colourLiteralsIn(value: string): string[] {
  const found: string[] = [];
  // References and URLs first: a variable name or a fragment id is never a colour.
  let rest = replaceCalls(value, REFERENCE_CALL_RE, () => " ");
  rest = replaceCalls(rest, URL_CALL_RE, () => " ");
  rest = replaceCalls(rest, FUNCTION_CALL_RE, (call) => {
    found.push(call);
    return " ";
  });
  for (const m of rest.matchAll(HEX_RE)) found.push(m[0]);
  for (const m of rest.matchAll(WORD_RE)) {
    if (NAMED_COLOURS.has(m[0].toLowerCase())) found.push(m[0]);
  }
  return found;
}

/** True when a colour-utility value holds only references, dimensions and neutral words. */
function isReferenceOrDimension(value: string): boolean {
  const hint = value.match(/^([a-z-]+):/);
  if (hint?.[1] && NON_COLOUR_HINTS.has(hint[1])) return true;
  let rest = hint ? value.slice(hint[0].length) : value;
  rest = replaceCalls(rest, REFERENCE_CALL_RE, () => " ");
  rest = replaceCalls(rest, MATHS_CALL_RE, () => " 0 ");
  rest = replaceCalls(rest, URL_CALL_RE, () => " ");
  return rest
    .split(/[\s,/]+/)
    .filter((atom) => atom !== "")
    .every((atom) => DIMENSION_RE.test(atom) || NEUTRAL_WORDS.has(atom.toLowerCase()));
}

/** The utility of a class token: after its variants, without `!` and a leading `-`. */
function utilityOf(token: string): string {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < token.length; i++) {
    const ch = token.charAt(i);
    if (ch === "[" || ch === "(") depth++;
    else if (ch === "]" || ch === ")") depth--;
    else if (ch === ":" && depth === 0) start = i + 1;
  }
  return token.slice(start).replace(/^!|!$/g, "").replace(/^-/, "");
}

function isColourUtility(root: string): boolean {
  if (COLOUR_PREFIXES.includes(root)) return true;
  return /^(?:border|divide)-(?:t|r|b|l|s|e|x|y|bs|be)$/.test(root);
}

const COLOUR_PROPERTY_RE = /(?:^|-)color$|^(?:background|fill|stroke|outline|border(?:-[a-z]+)?)$/;
const SHADOW_PROPERTY_RE = /^(?:box|text)-shadow$/;

function isColourProperty(property: string): boolean {
  return COLOUR_PROPERTY_RE.test(property) || SHADOW_PROPERTY_RE.test(property);
}

/** The value of a palette utility (no modifier): `<family>-<shade>`, `black`, `white`. */
function isPaletteValue(root: string, value: string): boolean {
  if (!isColourUtility(root)) return false;
  if (value === "black" || value === "white") return true;
  const shade = value.match(/^([a-z]+)-(\d{2,3})$/);
  return Boolean(shade?.[1] && PALETTE_FAMILIES.has(shade[1]));
}

/** Splits at every top-level `separator`, as the installed Tailwind splits a candidate. */
function splitTopLevel(text: string, separator: string): string[] {
  const closers: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
  const stack: string[] = [];
  const parts: string[] = [];
  let start = 0;
  let quote = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (ch === "\\") {
      i++;
    } else if (quote !== "") {
      if (ch === quote) quote = "";
    } else if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (stack.length === 0 && ch === separator) {
      parts.push(text.slice(start, i));
      start = i + 1;
    } else if (closers[ch]) {
      stack.push(closers[ch] ?? "");
    } else if (ch === stack[stack.length - 1]) {
      stack.pop();
    }
  }
  parts.push(text.slice(start));
  return parts;
}

/** A modifier's form in the derived grammar, or `rejected` when Tailwind returns null. */
type ModifierForm = "none" | "bare-number" | "arbitrary" | "variable" | "named" | "rejected";

function modifierForm(parts: string[]): ModifierForm {
  if (parts.length === 1) return "none";
  const raw = parts[1] ?? "";
  if (parts.length > 2) return "rejected";
  const balanced = closingIndex(raw, 0) === raw.length - 1;
  if (raw.startsWith("[") && raw.endsWith("]")) {
    return balanced && raw.slice(1, -1).trim() !== "" ? "arbitrary" : "rejected";
  }
  if (raw.startsWith("(") && raw.endsWith(")")) {
    return balanced && raw.slice(1, -1).startsWith("--") ? "variable" : "rejected";
  }
  if (!MODIFIER_GRAMMAR.namedModifier.test(raw)) return "rejected";
  const n = Number(raw);
  const bare = n >= 0 && n % MODIFIER_GRAMMAR.opacityStep === 0 && String(n) === raw;
  return bare ? "bare-number" : "named";
}

/** The base of a class token (its utility without the modifier). */
type BaseVerdict = { kind: "literal" | "palette" | "unrecognised" | "clean"; colour: boolean };

function classifyBase(utility: string, token: string): BaseVerdict {
  const asValue = (raw: string) => raw.replace(/(?<!\\)_/g, " ");
  // Arbitrary property: [prop:value].
  if (utility.startsWith("[")) {
    const close = closingIndex(utility, 0);
    const inner = utility.slice(1, close === -1 ? undefined : close);
    const colon = inner.indexOf(":");
    if (colon === -1) return { kind: "clean", colour: false };
    const property = inner.slice(0, colon);
    const value = asValue(inner.slice(colon + 1));
    const colour = isColourProperty(property);
    if (colourLiteralsIn(value).length > 0) return { kind: "literal", colour: true };
    if (colour && !isReferenceOrDimension(value)) return { kind: "unrecognised", colour };
    return { kind: "clean", colour };
  }
  const open = utility.indexOf("-[");
  if (open !== -1) {
    const close = closingIndex(utility, open + 1);
    if (close === -1) fail(`unclosed bracket in class token "${token}"`);
    const root = utility.slice(0, open);
    const value = asValue(utility.slice(open + 2, close));
    const colour = isColourUtility(root);
    if (colourLiteralsIn(value).length > 0) return { kind: "literal", colour: true };
    if (colour && !isReferenceOrDimension(value)) return { kind: "unrecognised", colour };
    return { kind: "clean", colour };
  }
  for (const prefix of COLOUR_PREFIXES) {
    if (!utility.startsWith(`${prefix}-`)) continue;
    let value = utility.slice(prefix.length + 1);
    let root = prefix;
    const side = value.match(/^(t|r|b|l|s|e|x|y|bs|be)-(.+)$/);
    if ((prefix === "border" || prefix === "divide") && side?.[1] && side[2]) {
      root = `${prefix}-${side[1]}`;
      value = side[2];
    }
    return { kind: isPaletteValue(root, value) ? "palette" : "clean", colour: true };
  }
  return { kind: "clean", colour: false };
}

type TokenVerdict = "literal" | "unrecognised" | "clean";

function classifyClassToken(token: string): TokenVerdict {
  // Base and modifier are split first, as the installed Tailwind does, so no branch
  // below ever sees (or silently ignores) a `/…` suffix.
  const parts = splitTopLevel(utilityOf(token), "/");
  const modifier = modifierForm(parts);
  const base = classifyBase(parts[0] ?? "", token);
  if (modifier === "rejected") return base.colour ? "unrecognised" : "clean";
  if (base.kind === "palette") return modifier === "named" ? "unrecognised" : "literal";
  return base.kind;
}

function elementsOf(root: ParentNode | string): Element[] {
  let scope: ParentNode;
  if (typeof root === "string") {
    const template = document.createElement("template");
    template.innerHTML = root;
    scope = template.content;
  } else {
    scope = root;
  }
  const selector = ["class", ...PRESENTATION_ATTRIBUTES].map((a) => `[${a}]`).join(",");
  const elements = Array.from(scope.querySelectorAll(selector));
  // Positive control: the scan saw real elements, so an empty result is a measurement.
  if (elements.length === 0) fail("no element with a class or a colour attribute was scanned");
  return elements;
}

/**
 * Scans a rendered tree (a DOM node, or server-rendered markup) for colour literals.
 * A theme test expects `{ literals: [], unrecognised: [] }`, or names the kept
 * literals it allows at the exact site under test.
 */
export function scanColourLiterals(root: ParentNode | string): ColourScan {
  const scan: ColourScan = { literals: [], unrecognised: [] };
  for (const element of elementsOf(root)) {
    for (const attribute of PRESENTATION_ATTRIBUTES) {
      const value = element.getAttribute(attribute);
      if (value) scan.literals.push(...colourLiteralsIn(value));
    }
    // getAttribute, not .className: an <svg> className is an SVGAnimatedString.
    for (const token of (element.getAttribute("class") ?? "").split(/\s+/)) {
      if (token === "") continue;
      const verdict = classifyClassToken(token);
      if (verdict === "literal") scan.literals.push(token);
      else if (verdict === "unrecognised") scan.unrecognised.push(token);
    }
  }
  return scan;
}
