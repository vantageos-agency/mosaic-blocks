#!/usr/bin/env node
/**
 * check-sandbox-lockfile.mjs — sandbox/pnpm-lock.yaml must equal what pnpm resolves
 * from the CURRENT manifests, the root package.json included.
 *
 * Why this exists: the sandbox depends on the library through `file:..`. pnpm records
 * that directory package's dependencies and peers inside sandbox/pnpm-lock.yaml, but
 * `pnpm install --frozen-lockfile` in sandbox/ only compares the sandbox's OWN
 * specifiers. A change to the ROOT manifest therefore leaves the sandbox lockfile a
 * stale snapshot that a frozen install still accepts, and the sandbox builds against
 * dependency versions the library no longer declares.
 *
 * The instrument is pnpm itself, never a list of manifest fields kept here: the
 * manifests and the committed lockfile are copied to a scratch directory, pnpm
 * re-resolves with `install --lockfile-only` (an existing lockfile keeps every
 * resolution that still satisfies its specifier, so an unchanged manifest gives a
 * byte-identical file), and the result is compared byte for byte with the committed one.
 *
 * Usage:
 *   node scripts/check-sandbox-lockfile.mjs            check; exit 0 equal, 1 drift, 2 cannot judge
 *   node scripts/check-sandbox-lockfile.mjs --write    regenerate sandbox/pnpm-lock.yaml in place
 *   SANDBOX_LOCK_ROOT=<dir>                            check another tree (probe fixtures)
 *
 * Exit 2 (cannot judge) whenever pnpm cannot re-resolve or an input is missing: a check
 * that could not run never reads as a pass.
 */
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = resolve(process.env.SANDBOX_LOCK_ROOT ?? REPO_ROOT);
const SANDBOX = join(ROOT, "sandbox");
const LOCKFILE = "pnpm-lock.yaml";
// Files pnpm reads at the library root when it resolves the `file:..` dependency or
// looks for configuration. Copied when present; package.json is required.
const ROOT_FILES = ["package.json", "pnpm-workspace.yaml", ".npmrc"];
const DEP_FIELDS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];

function cannotJudge(message) {
  console.error(`check-sandbox-lockfile: CANNOT JUDGE — ${message}`);
  process.exit(2);
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    cannotJudge(`cannot read ${path}: ${err.message}`);
  }
}

// The scratch copy reproduces the layout <root>/package.json + <root>/sandbox/*. That is
// faithful only when every local dependency of the sandbox is `file:..` (the root). Any
// other local specifier would resolve outside the copy, so it is refused by name.
function assertOnlyRootLocalDeps(sandboxManifest) {
  for (const field of DEP_FIELDS) {
    for (const [name, spec] of Object.entries(sandboxManifest[field] ?? {})) {
      if (/^(file|link|portal|workspace):/.test(spec) && spec !== "file:..") {
        cannotJudge(
          `sandbox/package.json ${field}.${name} = "${spec}": only "file:.." is reproduced in the scratch copy`,
        );
      }
    }
  }
}

// pnpm is the one recorded in the root `packageManager` field. Under `pnpm run` the
// running pnpm is reused; otherwise npx fetches that exact version.
function pnpmCommand(rootManifest) {
  const execPath = process.env.npm_execpath;
  if (execPath && /pnpm/.test(execPath)) return [process.execPath, [execPath]];
  const pm = rootManifest.packageManager;
  if (typeof pm !== "string" || !pm.startsWith("pnpm@")) {
    cannotJudge(
      `root package.json packageManager is ${JSON.stringify(pm)}, expected "pnpm@<version>"`,
    );
  }
  return ["npx", ["-y", pm]];
}

// Returns null on success, else the failure (the caller decides when to exit).
function runPnpmLockfileOnly(cmd, cwd) {
  const [bin, prefix] = cmd;
  // --no-frozen-lockfile is explicit: under CI=true pnpm defaults to a frozen install, which
  // accepts the stale lockfile (the very defect this check exists for) instead of re-resolving.
  const args = ["install", "--lockfile-only", "--no-frozen-lockfile", "--ignore-scripts"];
  const res = spawnSync(bin, [...prefix, ...args], { cwd, encoding: "utf8" });
  if (res.error || res.status !== 0) {
    process.stderr.write(res.stdout ?? "");
    process.stderr.write(res.stderr ?? "");
    return `pnpm install --lockfile-only failed in ${cwd} (${res.error?.message ?? `exit ${res.status}`})`;
  }
  return null;
}

function firstDifference(a, b) {
  const la = a.split("\n");
  const lb = b.split("\n");
  for (let i = 0; i < Math.max(la.length, lb.length); i++) {
    if (la[i] !== lb[i]) {
      return `line ${i + 1}:\n  committed:   ${JSON.stringify(la[i] ?? "<end of file>")}\n  re-resolved: ${JSON.stringify(lb[i] ?? "<end of file>")}`;
    }
  }
  return "files differ only in trailing bytes";
}

const write = process.argv.includes("--write");
const unknown = process.argv.slice(2).filter((a) => a !== "--write");
if (unknown.length > 0) cannotJudge(`unknown argument(s): ${unknown.join(" ")}`);

if (!existsSync(join(ROOT, "package.json"))) cannotJudge(`no package.json at ${ROOT}`);
if (!existsSync(join(SANDBOX, "package.json"))) cannotJudge(`no sandbox/package.json at ${ROOT}`);
const rootManifest = readJson(join(ROOT, "package.json"));
assertOnlyRootLocalDeps(readJson(join(SANDBOX, "package.json")));
const pnpm = pnpmCommand(rootManifest);

if (write) {
  const failure = runPnpmLockfileOnly(pnpm, SANDBOX);
  if (failure) cannotJudge(failure);
  console.log(
    "check-sandbox-lockfile: sandbox/pnpm-lock.yaml regenerated from the current manifests",
  );
  process.exit(0);
}

const committedPath = join(SANDBOX, LOCKFILE);
if (!existsSync(committedPath)) cannotJudge(`no sandbox/${LOCKFILE} at ${ROOT}`);

// Returns the verdict instead of exiting: process.exit() inside try would skip finally
// and leave the scratch directory behind.
function compareInScratch() {
  const scratch = mkdtempSync(join(tmpdir(), "sandbox-lock-"));
  try {
    for (const name of ROOT_FILES) {
      if (existsSync(join(ROOT, name))) copyFileSync(join(ROOT, name), join(scratch, name));
    }
    const scratchSandbox = join(scratch, "sandbox");
    mkdirSync(scratchSandbox);
    // Every top-level FILE of sandbox/ (manifest, lockfile, workspace settings, .npmrc);
    // directories (src/, node_modules/, .next/) play no part in resolution.
    for (const name of readdirSync(SANDBOX)) {
      const from = join(SANDBOX, name);
      if (statSync(from).isFile()) copyFileSync(from, join(scratchSandbox, name));
    }
    const failure = runPnpmLockfileOnly(pnpm, scratchSandbox);
    if (failure) return { failure };
    return {
      committed: readFileSync(committedPath, "utf8"),
      reResolved: readFileSync(join(scratchSandbox, LOCKFILE), "utf8"),
    };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const { failure, committed, reResolved } = compareInScratch();
if (failure) cannotJudge(failure);
if (committed === reResolved) {
  console.log(
    "check-sandbox-lockfile: OK — sandbox/pnpm-lock.yaml equals pnpm's resolution of the current manifests",
  );
  process.exit(0);
}
console.error(
  "check-sandbox-lockfile: DRIFT — sandbox/pnpm-lock.yaml differs from what pnpm resolves from the current manifests (root package.json included).",
);
console.error(`First difference at ${firstDifference(committed, reResolved)}`);
console.error(
  "Fix: run `pnpm sandbox:lock` and commit sandbox/pnpm-lock.yaml with the manifest change.",
);
process.exit(1);
