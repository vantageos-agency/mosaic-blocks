#!/usr/bin/env node
/**
 * pinned-pnpm.mjs — run the pnpm this repository pins, whatever pnpm the machine has.
 *
 * The version comes from the root package.json `packageManager` field. Two cases need it:
 * a check whose result depends on the pnpm version (the sandbox lockfile), and an install
 * in a directory outside the repository (the consumer fixtures), where nothing tells the
 * machine's pnpm which version to be. pnpm 12, for one, fails an install whose
 * dependencies have a build script nobody approved; pnpm 10 only warns.
 *
 * Usage:
 *   node <repo>/scripts/pinned-pnpm.mjs <pnpm arguments>   run it in the current directory
 *   import { pinnedPnpm } from "./pinned-pnpm.mjs"         get the command
 */
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * @param {unknown} packageManager the `packageManager` field ("pnpm@<version>", with or
 *   without a "+<hash>")
 * @param {NodeJS.ProcessEnv} env the running pnpm sets npm_config_user_agent and npm_execpath
 * @returns {[string, string[]]} the program and its first arguments
 * @throws when the field does not pin an exact pnpm version
 */
export function pinnedPnpm(packageManager, env = process.env) {
  const version = /^pnpm@(\d+\.\d+\.\d+[^+]*)(\+.*)?$/.exec(String(packageManager))?.[1];
  if (!version) {
    throw new Error(
      `root package.json packageManager is ${JSON.stringify(packageManager)}, expected "pnpm@<version>"`,
    );
  }
  const running = /(?:^|\s)pnpm\/(\S+)/.exec(env.npm_config_user_agent ?? "")?.[1];
  const execPath = env.npm_execpath;
  if (execPath && running === version) {
    // pnpm is a script Node runs, or a native program that runs by itself.
    return /\.[cm]?js$/.test(execPath) ? [process.execPath, [execPath]] : [execPath, []];
  }
  return ["npx", ["-y", `pnpm@${version}`]];
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const manifest = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8"));
  const [bin, prefix] = pinnedPnpm(manifest.packageManager);
  const res = spawnSync(bin, [...prefix, ...process.argv.slice(2)], { stdio: "inherit" });
  if (res.error) console.error(`pinned-pnpm: cannot run ${bin}: ${res.error.message}`);
  process.exit(res.status ?? 1);
}
