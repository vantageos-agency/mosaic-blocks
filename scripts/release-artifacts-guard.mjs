#!/usr/bin/env node
/**
 * release-artifacts-guard.mjs — PR-side half of the release-artifacts split.
 *
 * Why this exists (mosaic-blocks train TOCTOU, 2026-07-13): 5 concurrent PRs
 * each hand-typed `package.json`'s `version` field AND a README/catalog count
 * line. Every merge moves `main`; every other open PR then has to rebase,
 * its SHA changes, its reviewer verdict expires, and it re-gates — for a
 * value a machine already knows how to compute. That is the signature of an
 * entry typed by hand: the only place two branches fight is where a human
 * copied a value a tool could read (`.claude/rules/derive-never-type.md`).
 *
 * The fix is a SPLIT, not a stronger check:
 *   - a component PR's diff never hand-types the version or a count claim
 *     (THIS script; `pnpm gate:local` runs it against origin/main...HEAD)
 *   - a count claim is accepted only when it equals `docs-counts.mjs`'s derivation
 *     of the PR's own component entries (src/index.ts + every package.json exports entry) (`--check --json`, writes nothing); the version
 *     is never typed in a PR
 *
 * registry.json is the exception to "carries nothing": with GitHub Actions off,
 * no job derives it after the merge, so the delivering PR commits it — and this
 * guard accepts that ONLY when the file is byte-identical to the deriver's own
 * output (`registry-json-derive.mjs --stdout`). A hand edit is still refused.
 *
 * r/<item>.json (the shadcn-installable items) follows the same whole-file
 * pattern: they embed the package version in their pinned registryDependencies
 * URLs, so they are DERIVED too. A change to one is allowed ONLY when the file
 * is byte-identical to the generator's output (`check-registry-items-drift.mjs`
 * `checkDrift`, which calls the generator's own buildItem/serializeItem — never
 * a second implementation). A hand edit differs and is refused, naming the file.
 *
 * This script does NOT reimplement the count-claim anchors — that would be
 * exactly the "two sources of truth" defect scripts/docs-counts-shared.mjs's
 * own header comment warns about. It imports the SAME shared module the
 * producer (`docs-counts.mjs`) already consumes.
 *
 * Escape hatch, WRITTEN and visible (never a silent exclusion list): a real
 * release PR carries the literal marker
 *   // allow-release-artifacts: <reason>
 * in the HEAD commit's message body. Absence of the marker is the default;
 * presence is the exception, and it is grepped for, never assumed.
 *
 * Fail-closed by construction: any git command this script cannot run is a
 * LOUD process failure — never a silent `return`/`exit 0`. No diff at all
 * for a file (the PR never touches it) is fine; failing to RUN the diff, or
 * failing to read a file the diff says changed, is an error.
 *
 * Exit codes: 0 clean, 1 violation, 2 could not judge ("REFUSING TO JUDGE: <what it
 * could not read>"). CI fails on both 1 and 2.
 *
 * Usage: node scripts/release-artifacts-guard.mjs
 *   Compares origin/main...HEAD (or BASE_REF...HEAD if BASE_REF is set).
 */

import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

/**
 * Exit 2: the guard could not read something it needs, so it says nothing about the
 * diff. Exit 1 stays a violation, exit 0 a clean diff.
 * @param {unknown} err
 * @returns {never}
 */
function refuseToJudge(err) {
  console.error(
    `release-artifacts-guard: REFUSING TO JUDGE: ${err instanceof Error ? err.message : err}`,
  );
  process.exit(2);
}

// Not a static import: when that one fails, node exits 1, which means a violation here.
const { isCountShaped, mosaicCountPatterns, totalExportsPatterns } = await import(
  "./docs-counts-shared.mjs"
).catch(refuseToJudge);

const BASE_REF = process.env.RELEASE_ARTIFACTS_BASE_REF ?? "origin/main";
// ANCHORED at the start of its own line, deliberately.
//
// The first revision of this regex was `/\/\/\s*allow-release-artifacts:.../m`
// — unanchored — and it disabled the guard on the very commit that INTRODUCED
// it, because that commit's message *explains* the escape hatch and therefore
// quotes the marker mid-sentence. A prose mention is not a declaration.
//
// Same remedy the fleet already applies to `friction_observed:`: a guard that
// pattern-matches free prose is either too lax or too zealous, and either way
// it gets torn out. The marker only counts where a human deliberately put it:
// at the start of a line, on its own.
const MARKER_RE = /^\s*\/\/\s*allow-release-artifacts:\s*(\S.+)$/m;

const GUARDED_COUNT_FILES = ["README.md", "docs/components-catalog.md"];
const GUARDED_VERSION_FILES = ["package.json", "src/version.ts"];
// `registry.json`'s item list is DERIVED from the component entries (src/index.ts + every package.json exports entry) by
// `scripts/registry-json-derive.mjs` (mirrors the docs-counts split above —
// see that script's header for the full "why"). A PR may carry a change to it
// ONLY when the committed file is byte-identical to what that deriver produces
// from this PR's own src/ (GitHub Actions is off: nothing derives it after the
// merge, so the delivering PR carries it). A hand edit differs from the
// derivation and is refused.
const GUARDED_WHOLE_FILES = ["registry.json"];
// r/<item>.json: derived by scripts/build-registry-items.mjs (see the header).
const R_ITEM_RE = /^r\/[^/]+\.json$/;

/**
 * Run a git command, exit-code-checked. NEVER swallow a non-zero exit —
 * that would be exactly the silent-repair-on-failure this guard exists to
 * ban. Throws with the exact command + stderr on failure.
 * @param {string[]} args
 * @returns {string}
 */
function git(args) {
  try {
    return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" });
  } catch (err) {
    const stderr = err && typeof err === "object" && "stderr" in err ? String(err.stderr) : "";
    throw new Error(
      `\`git ${args.join(" ")}\` failed — cannot verify this PR's diff. stderr: ${stderr || err.message}`,
    );
  }
}

/**
 * @returns {string} the commit message (subject + body) the marker may live in.
 *
 * NOT plain `HEAD`. On `pull_request`, actions/checkout leaves HEAD on the
 * SYNTHETIC merge commit (`Merge <sha> into <sha>`) — a message no human wrote
 * and that can therefore never carry `// allow-release-artifacts:`. Reading it
 * made this guard's own documented escape hatch a door that cannot be opened,
 * on the only path where anyone needs it: a real release PR was refused while
 * carrying the marker, because CI never looked at the commit the marker was in.
 *
 * So CI passes the PR's real head SHA (RELEASE_GUARD_HEAD_REF). If the ref is
 * set but unreadable we REFUSE (exit 2) rather than fall back to HEAD — falling back
 * would silently read the synthetic message again and re-open the same hole.
 */
function headCommitMessage() {
  const ref = process.env.RELEASE_GUARD_HEAD_REF?.trim();
  return git(["log", "-1", "--pretty=%B", ref && ref.length > 0 ? ref : "HEAD"]);
}

/**
 * @returns {string[]} paths changed in BASE_REF...HEAD
 */
function changedFiles() {
  // Ensure the base ref is resolvable — a missing origin/main is a loud
  // error, never a silent "assume no diff".
  git(["rev-parse", "--verify", BASE_REF]);
  const out = git(["diff", "--name-only", `${BASE_REF}...HEAD`]);
  return out
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

/**
 * @param {string} path repo-relative path
 * @returns {string} the unified diff hunk for that single file
 */
function diffFor(path) {
  // The reader below needs git's plain format and the file's own text, whatever the
  // user's configuration or a .gitattributes line in this pull request says.
  return git([
    "diff",
    "--no-color",
    "--no-ext-diff",
    "--no-textconv",
    "--text",
    `${BASE_REF}...HEAD`,
    "--",
    path,
  ]);
}

/**
 * Every added (`+`) line's (1-based) new-file line number + text, parsed out
 * of a unified diff hunk for a SINGLE file. Throws when a diff holds no hunk
 * header this parser can read (another format): its additions would be hidden
 * otherwise. A change of mode or name alone has no hunk.
 * @param {string} diffText
 * @returns {Array<{ line: number, text: string }>}
 */
function addedLines(diffText) {
  if (diffText.trim() === "") return [];
  const lines = diffText.split("\n");
  const additions = [];
  let newLineNo = null;
  const hunkRe = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
  for (const line of lines) {
    const hunkMatch = hunkRe.exec(line);
    if (hunkMatch) {
      newLineNo = Number(hunkMatch[1]);
      continue;
    }
    if (newLineNo === null) continue; // before the first hunk (diff --git / +++ header lines)
    if (line.startsWith("+++") || line.startsWith("---")) continue;
    if (line.startsWith("+")) {
      additions.push({ line: newLineNo, text: line.slice(1) });
      newLineNo += 1;
    } else if (line.startsWith("-")) {
      // removed line — does not consume a new-file line number
    } else {
      newLineNo += 1;
    }
  }
  if (newLineNo === null && !/^(?:new mode|similarity index 100%)/m.test(diffText)) {
    throw new Error(`no readable hunk in this diff: ${diffText.trim().slice(0, 300)}`);
  }
  return additions;
}

/**
 * Byte-compare the on-disk registry.json with the deriver's own output
 * (`registry-json-derive.mjs --stdout`, which writes nothing). A deriver that
 * cannot run is a LOUD failure, never a pass.
 * @returns {{ equal: boolean }}
 */
function registryJsonEqualsDerivation() {
  let derived;
  try {
    derived = execFileSync("node", ["scripts/registry-json-derive.mjs", "--stdout"], {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (err) {
    const stderr = err && typeof err === "object" && "stderr" in err ? String(err.stderr) : "";
    throw new Error(
      `could not derive registry.json (\`node scripts/registry-json-derive.mjs --stdout\` failed). stderr: ${stderr || err.message}`,
    );
  }
  return { equal: readFileSync(resolve(ROOT, "registry.json"), "utf8") === derived };
}

let rItemDrift;
/**
 * The r/*.json problems reported by the generator-backed drift check, loaded
 * lazily (only a PR that touches r/ pays for it, and an older tree without the
 * generator never imports it). A check that cannot run is a LOUD failure.
 * @returns {Promise<{ checked: number, problems: string[] }>}
 */
async function rItemProblems() {
  if (rItemDrift) return rItemDrift;
  try {
    const { checkDrift } = await import("./check-registry-items-drift.mjs");
    rItemDrift = checkDrift({ root: ROOT });
  } catch (err) {
    throw new Error(
      `could not derive r/*.json (scripts/check-registry-items-drift.mjs failed). ${err.message}`,
    );
  }
  return rItemDrift;
}

let derivedCountDrift;
/**
 * The count claims in README/catalog that DIFFER from `scripts/docs-counts.mjs`'s
 * derivation of this PR's component entries (`--check --json`: reads, writes nothing).
 * Cached. A deriver that cannot run is a LOUD failure, never a pass.
 * @returns {Array<{file:string,line:number,found:string,expected:string,snippet:string}>}
 */
function countDrift() {
  if (derivedCountDrift) return derivedCountDrift;
  const r = spawnSync("node", ["scripts/docs-counts.mjs", "--check", "--json"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  let parsed;
  try {
    parsed = JSON.parse(r.stdout);
  } catch {
    throw new Error(
      `could not derive the doc counts (\`node scripts/docs-counts.mjs --check --json\` exit ${r.status}). stderr: ${r.stderr || "(none)"}`,
    );
  }
  if (!Array.isArray(parsed?.drift)) {
    throw new Error("`node scripts/docs-counts.mjs --check --json` printed no `drift` list");
  }
  derivedCountDrift = parsed.drift.map((d) => ({ ...d, file: relative(ROOT, resolve(d.file)) }));
  return derivedCountDrift;
}

/**
 * @param {string} text
 * @returns {boolean} true if any shared count-claim pattern matches
 */
function matchesAnyCountPattern(text) {
  const patterns = [...mosaicCountPatterns(), ...totalExportsPatterns()];
  if (
    patterns.some((re) => {
      re.lastIndex = 0;
      return re.test(text);
    })
  ) {
    return true;
  }
  // Fail-closed on the UNKNOWN wording too: a count-SHAPED added line (a
  // standalone integer adjacent to a plural domain noun) that the anchor
  // patterns above do not recognise — e.g. an unbacktick'd "999 Mosaic
  // components" — is still a count claim a component PR must not hand-type.
  // Without this, the shared blind spot let such a line through on the diff
  // side exactly as it did on the --check side.
  return isCountShaped(text);
}

/**
 * @param {string} text a single added line of package.json's diff
 * @returns {boolean} true if this line sets the top-level "version" field
 */
function matchesPackageJsonVersionField(text) {
  return /^\s*"version"\s*:\s*"[^"]+"\s*,?\s*$/.test(text);
}

async function main() {
  const message = headCommitMessage();
  const markerMatch = MARKER_RE.exec(message);
  if (markerMatch) {
    console.log(
      `release-artifacts-guard: SKIPPED — HEAD commit carries \`// allow-release-artifacts: ${markerMatch[1].trim()}\`. This PR is declared as a release PR.`,
    );
    return;
  }

  const changed = changedFiles();
  const violations = [];

  for (const path of changed) {
    if (GUARDED_WHOLE_FILES.includes(path) && !registryJsonEqualsDerivation().equal) {
      violations.push({
        file: path,
        line: 0,
        reason:
          "registry.json differs from what scripts/registry-json-derive.mjs derives from this PR's component entries (src/index.ts + package.json exports) — it is DERIVED, never hand-typed",
        snippet:
          "(whole-file guard: a change is allowed only when `cmp registry.json <(node scripts/registry-json-derive.mjs --stdout)` is equal; run `pnpm registry:derive`)",
      });
    }

    if (R_ITEM_RE.test(path)) {
      const { checked, problems } = await rItemProblems();
      const file = path.slice("r/".length);
      const hit = problems.find((p) => p.startsWith(`${file}:`) || p.startsWith(`${path}:`));
      if (checked === 0 || hit) {
        violations.push({
          file: path,
          line: 0,
          reason:
            "r/*.json differs from what scripts/build-registry-items.mjs derives from registry.json + sources + package.json version — it is DERIVED, never hand-typed",
          snippet: `(whole-file guard: a change is allowed only when it equals the generator output; run \`pnpm build:registry-items\`) ${hit ?? "nothing was compared"}`,
        });
      }
    }

    if (GUARDED_VERSION_FILES.includes(path)) {
      const diffText = diffFor(path);
      const additions = addedLines(diffText);
      for (const { line, text } of additions) {
        if (path === "package.json" && matchesPackageJsonVersionField(text)) {
          violations.push({
            file: path,
            line,
            reason: "changes package.json's version field",
            snippet: text.trim(),
          });
        } else if (path === "src/version.ts" && /export const version\s*=/.test(text)) {
          violations.push({
            file: path,
            line,
            reason: "changes src/version.ts's exported version",
            snippet: text.trim(),
          });
        }
      }
    }

    if (GUARDED_COUNT_FILES.includes(path)) {
      const diffText = diffFor(path);
      const additions = addedLines(diffText);
      for (const { line, text } of additions) {
        // A count claim is allowed when it EQUALS what docs-counts derives from this
        // PR's component entries; one that differs (a hand-typed number) is refused, naming it.
        if (matchesAnyCountPattern(text)) {
          const drift = countDrift().find((d) => d.file === path && d.line === line);
          if (drift) {
            violations.push({
              file: path,
              line,
              reason: `hand-typed count claim: found ${drift.found}, docs-counts derives ${drift.expected} from the component entries`,
              snippet: text.trim().slice(0, 160),
            });
          }
        }
      }
    }
  }

  if (violations.length > 0) {
    const details = violations
      .map((v) => `  - ${v.file}:${v.line} — ${v.reason}\n      "${v.snippet}"`)
      .join("\n");
    console.error(
      `release-artifacts-guard: BLOCKED — this PR's diff (${BASE_REF}...HEAD) touches release artifacts a component PR must never hand-edit (version is never typed, counts, registry.json and r/*.json only when equal to their derivation):\n${details}\n\nFix: revert the version line; for counts, registry.json and r/ run \`pnpm docs:counts\` / \`pnpm registry:derive\` / \`pnpm build:registry-items\` and commit their output. If this genuinely IS a release PR, add \`// allow-release-artifacts: <reason>\` to the HEAD commit message.`,
    );
    process.exitCode = 1;
    return;
  }

  console.log(
    `release-artifacts-guard: OK — ${BASE_REF}...HEAD touches no release-artifact line (version or count claim).`,
  );
}

await main().catch(refuseToJudge);
