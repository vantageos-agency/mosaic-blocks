/**
 * styles.css wires the ui-sdk cascade layer (D1) and nothing that resets the host.
 *
 * `@ui-sdk/core/layer.css` is the small layer the SDK behaviours need (a hidden part
 * stays hidden). `@ui-sdk/core/web.css` is a full default look whose global rules
 * (`a { color; text-decoration }`, `color-scheme`, `[data-slot] { box-sizing }`) would
 * restyle every host: it is NOT part of this package's stylesheet. Every colour comes
 * from mosaic-tokens, never from a ui-sdk default.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const css = readFileSync(resolve(root, "src", "styles.css"), "utf8");
const imports = [...css.matchAll(/@import\s+["']([^"']+)["']/g)].map((m) => m[1]);

describe("src/styles.css — ui-sdk layer (D1)", () => {
  it("imports @ui-sdk/core/layer.css, before the mosaic-tokens imports", () => {
    const layer = imports.indexOf("@ui-sdk/core/layer.css");
    expect(layer).toBeGreaterThanOrEqual(0);
    expect(layer).toBeLessThan(imports.indexOf("@vantageos/mosaic-tokens/css"));
  });

  it("the imported layer.css resolves inside the installed @ui-sdk/core", () => {
    expect(existsSync(resolve(root, "node_modules/@ui-sdk/core/dist/layer.css"))).toBe(true);
  });

  it("does not import web.css (its global rules restyle the host)", () => {
    expect(imports.some((i) => i.includes("web.css"))).toBe(false);
  });
});
