// scripts/pinned-pnpm.mjs — the repository's own pnpm is run, whatever the machine has.
import { describe, expect, it } from "vitest";
import { pinnedPnpm } from "../pinned-pnpm.mjs";

const running = (version, npm_execpath) => ({
  npm_execpath,
  npm_config_user_agent: `pnpm/${version} npm/? node/v26.13.1 linux x64`,
});

describe("pinnedPnpm", () => {
  it("fetches the pinned version when no pnpm is running", () => {
    expect(pinnedPnpm("pnpm@10.33.0", {})).toEqual(["npx", ["-y", "pnpm@10.33.0"]]);
  });

  it("fetches the pinned version when another one is running", () => {
    expect(pinnedPnpm("pnpm@10.33.0", running("12.31.0", "/usr/local/bin/pnpm"))).toEqual([
      "npx",
      ["-y", "pnpm@10.33.0"],
    ]);
  });

  it("does not take a longer version number for the pinned one", () => {
    expect(pinnedPnpm("pnpm@10.33.0", running("10.33.01", "/x/pnpm.cjs"))[0]).toBe("npx");
  });

  it.each([".cjs", ".mjs", ".js"])("reuses the running pinned pnpm through Node (%s)", (ext) => {
    const path = `/opt/pnpm/bin/pnpm${ext}`;
    expect(pinnedPnpm("pnpm@10.33.0", running("10.33.0", path))).toEqual([
      process.execPath,
      [path],
    ]);
  });

  it("runs the running pinned pnpm by itself when it is a native program", () => {
    expect(pinnedPnpm("pnpm@12.31.0", running("12.31.0", "/usr/local/bin/pnpm"))).toEqual([
      "/usr/local/bin/pnpm",
      [],
    ]);
  });

  it("reads a version followed by its hash", () => {
    expect(pinnedPnpm("pnpm@10.33.0+sha512.abc", {})).toEqual(["npx", ["-y", "pnpm@10.33.0"]]);
  });

  it.each([undefined, "npm@10.0.0", "pnpm", "pnpm@latest"])("refuses %s", (field) => {
    expect(() => pinnedPnpm(field, {})).toThrow(/expected "pnpm@<version>"/);
  });
});
