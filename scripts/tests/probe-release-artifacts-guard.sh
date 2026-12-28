#!/usr/bin/env bash
# probe-release-artifacts-guard.sh — three-pole bite-probe for
# scripts/release-artifacts-guard.mjs, run on REAL historical material the
# guard's author did not choose (the guard was written after these commits
# already existed on main).
#
# Per .claude/rules/derive-never-type.md: a sonde bipolaire alone does not
# prove a matcher bites — only mutation on FOREIGN material, with an
# assertion that the mutation actually LANDED before reading the verdict,
# proves it. This probe:
#   1. Clones the real repo history into a scratch worktree (untouched by
#      this branch's own commits).
#   2. For each MUST_BLOCK site, cherry-picks the EXACT hunk from the real
#      historical commit (2016375 / 00ea886 / 13b7e14 / bc79eda — the four
#      component PRs of the train) onto an ancestor base, asserts via grep
#      that the mutated line landed, then runs the guard and asserts it
#      exits 1 AND names the right file.
#   3. For each MUST_PASS site, builds a legitimate diff (either untouched
#      release artifacts, or a release PR carrying the escape-hatch marker)
#      and asserts the guard exits zero.
#   4. For each MUST_REFUSE site, takes one thing the guard reads away from it and
#      asserts it exits 2 and names what it could not read: never 1, which is a
#      violation, and never 0.
#   5. Restores every intermediate branch/clone; leaves the invoking
#      worktree's `git diff` empty.
#
# Usage: bash scripts/tests/probe-release-artifacts-guard.sh
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

# DERIVED, never typed — and the correction is the point.
#
# This line used to read SOURCE_REPO="/root/coding/mosaic-blocks": an absolute
# path hand-typed into the probe that tests the guard AGAINST hand-typed values.
# It resolved on the machine where it was written and nowhere else, so on the CI
# runner the clone below died at setup with "repository does not exist" — before
# the first assertion ever ran. The probe reported nothing, the guard was proven
# nowhere, and the "5/5" that was cited was a LOCAL green.
#
# The lesson is not the path. It is that a green obtained where the author sits
# proves nothing about where the code actually runs.
#
# Resolved via git itself, because REPO_ROOT is not always clonable: on the CI
# runner it is a plain checkout (common dir = its own .git), but locally it is often a
# WORKTREE, whose .git is a file pointing elsewhere — cloning that yields a repo
# with no `main` ref. Asking git for the common dir covers both, and asking is
# exactly the point: the value is resolved, never assumed.
SOURCE_REPO="$(git -C "$REPO_ROOT" rev-parse --path-format=absolute --git-common-dir)"
if [ ! -d "$SOURCE_REPO" ]; then
  echo "probe: cannot resolve a clonable git repository from $REPO_ROOT (got '$SOURCE_REPO')." >&2
  echo "probe: refusing to run — a probe that cannot clone its own material proves NOTHING," >&2
  echo "probe: and a setup failure must never be read as a pass." >&2
  exit 1
fi
SCRATCH="$(mktemp -d)"
CLONE="$SCRATCH/clone"
trap 'rm -rf "$SCRATCH"' EXIT

MUST_BLOCK_PASS=0
MUST_BLOCK_TOTAL=0
MUST_PASS_PASS=0
MUST_PASS_TOTAL=0
MUST_REFUSE_PASS=0
MUST_REFUSE_TOTAL=0
FAILURES=()

log() { echo "[$1] $2"; }

# ---------------------------------------------------------------------------
# 0. Clone the REAL repo (full history) into a scratch dir, install the guard
#    + its shared dependency (this branch's own new files — the only thing
#    that is legitimately "ours" in this probe) into that clone's scripts/.
# ---------------------------------------------------------------------------
# Snapshot the invoking worktree's OWN state before touching anything — the
# restoration proof at the end compares against THIS snapshot, not against
# an assumed-clean tree (this worktree legitimately carries its own
# in-progress, not-yet-committed edits that are none of this probe's business).
PRE_PROBE_DIFF="$(cd "$REPO_ROOT" && git diff --stat)"

git clone --quiet "$SOURCE_REPO" "$CLONE"

# `git clone` copies LOCAL branches only. A CI runner checking out a
# pull_request has NO local `main` — just the remote-tracking `origin/main` —
# so the clone above would land with no base to diff against at all. Pull every
# ref explicitly, and the clone carries the same history wherever it runs.
# --update-head-ok: the clone has the source's checked-out branch checked out
# too, and without it git refuses the WHOLE fetch ("refusing to fetch into
# branch ... checked out"), origin/main included. Never silenced: a fetch that
# fails leaves the probe unable to judge, which is exit 2, never 1 and never 0.
if ! git -C "$CLONE" fetch --quiet --update-head-ok "$SOURCE_REPO" '+refs/heads/*:refs/heads/*' '+refs/remotes/origin/*:refs/remotes/origin/*'; then
  echo "probe: cannot fetch the refs of $SOURCE_REPO into the clone (git's error above) — could not judge, exit 2." >&2
  exit 2
fi

# The probe COMMITS inside this scratch clone, so it needs an identity. A CI
# runner has none configured — the author's box does, which is exactly why this
# only ever failed on the runner. Same class as the two fixes above: the probe
# carries what it needs instead of borrowing it from wherever it happens to run.
git -C "$CLONE" config user.name "mosaic-blocks probe"
git -C "$CLONE" config user.email "probe@vantageos.invalid"
cp "$REPO_ROOT/scripts/release-artifacts-guard.mjs" "$CLONE/scripts/release-artifacts-guard.mjs"
# The guard imports its count-claim detection from docs-counts-shared.mjs — the
# two are ONE tool, not separable. When this branch extends the shared module's
# API (a new export the guard now imports), the clone's older copy would fail at
# import time. The shared module is part of OUR tool, never the "foreign
# material" under test (that is the historical README/package.json lines below),
# so it is installed from this worktree exactly like the guard itself.
cp "$REPO_ROOT/scripts/docs-counts-shared.mjs" "$CLONE/scripts/docs-counts-shared.mjs"
# docs-counts-shared imports the shared token reader (and, to parse, `typescript`: the clone borrows this worktree's node_modules).
cp "$REPO_ROOT/scripts/source-tokens-shared.mjs" "$CLONE/scripts/source-tokens-shared.mjs"
ln -sfn "$REPO_ROOT/node_modules" "$CLONE/node_modules"

run_guard() {
  local base_ref="$1"
  # Re-install the guard script every time: it is NEVER part of any probe
  # commit (it is our own tool, not the "foreign material" under test) and a
  # `git checkout` between cases can otherwise remove it from the worktree.
  #
  # This copy is UNTRACKED inside the clone, and that is what broke the moment
  # this very PR merged: main now TRACKS scripts/release-artifacts-guard.mjs, so
  # checking out main over an untracked copy of it aborts ("would be overwritten
  # by checkout"). The probe passed on the PR only because main did not carry the
  # file yet — it was green against a world that was about to stop existing.
  #
  # `git clean -fdq` before every switch: the clone's tree is disposable, and the
  # tool under test is re-installed here on every call anyway.
  #
  # `git checkout -- scripts/release-artifacts-guard.mjs || rm -f ...`
  # immediately before every switch (every call site, not just this
  # function): the file is TRACKED at most, but not ALL, commits the clone
  # checks out (older BLOCK_CASES parents predate the file entirely). This
  # `cp` therefore leaves either a locally-modified TRACKED file (`checkout
  # --` discards it) or a stray UNTRACKED one at old commits where the path
  # is not "known to git" (`checkout --` itself fails with a pathspec error
  # there — caught by `||`, then `rm -f` removes it directly). Without both
  # branches, any PR that itself edits release-artifacts-guard.mjs (the
  # guard's own author testing a real change to it, e.g. this file's
  # registry.json extension) makes every subsequent `git checkout <ref>` in
  # this probe abort with "local changes would be overwritten" — before the
  # guard is ever invoked even once past the first case.
  cp "$REPO_ROOT/scripts/release-artifacts-guard.mjs" "$CLONE/scripts/release-artifacts-guard.mjs"
  # Re-install the shared module too (same rationale as the guard: it is our
  # tool, re-copied every switch so a `git checkout` between cases cannot leave
  # the clone with a stale copy the guard's imports no longer resolve against).
  cp "$REPO_ROOT/scripts/docs-counts-shared.mjs" "$CLONE/scripts/docs-counts-shared.mjs"
  # docs-counts-shared imports the shared token reader (and, to parse, `typescript`: the clone borrows this worktree's node_modules).
  cp "$REPO_ROOT/scripts/source-tokens-shared.mjs" "$CLONE/scripts/source-tokens-shared.mjs"
  ln -sfn "$REPO_ROOT/node_modules" "$CLONE/node_modules"
  cp "$REPO_ROOT/scripts/docs-counts.mjs" "$CLONE/scripts/docs-counts.mjs"
  (cd "$CLONE" && RELEASE_ARTIFACTS_BASE_REF="$base_ref" node scripts/release-artifacts-guard.mjs)
}

# ---------------------------------------------------------------------------
# MUST_BLOCK — replay the real version/count line from 4 real historical
# commits, each on a fresh branch off that commit's OWN parent, so the "PR
# diff" is byte-for-byte the real hunk from the real train.
# ---------------------------------------------------------------------------
# format: commit sha : file : grep-anchor-that-must-land
# (README/catalog count hunks are NOT replayed from history: a count equal to the
# derivation is now allowed, so their MUST_BLOCK is the off-by-one case below, built
# on the current tree.)
BLOCK_CASES=(
  "00ea886:package.json:0.5.16-alpha"
  "bc79eda:src/version.ts:0.5.18-alpha"
)

for case in "${BLOCK_CASES[@]}"; do
  IFS=':' read -r sha file anchor <<< "$case"
  MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
  parent="$(cd "$CLONE" && git rev-parse "${sha}^")"
  branch="probe-block-${sha}"
  (cd "$CLONE" && git checkout -- scripts/release-artifacts-guard.mjs 2>/dev/null || rm -f scripts/release-artifacts-guard.mjs; git checkout -- scripts/docs-counts-shared.mjs 2>/dev/null || rm -f scripts/docs-counts-shared.mjs; git checkout -- scripts/docs-counts.mjs 2>/dev/null || rm -f scripts/docs-counts.mjs; git clean -fdq && git checkout --quiet -b "$branch" "$parent")
  # Apply ONLY this file's hunk from the real historical commit — this is
  # foreign material: the exact bytes a real component PR shipped.
  (cd "$CLONE" && git diff "${parent}" "${sha}" -- "$file" | git apply -)

  # Assert the mutation LANDED before trusting any verdict.
  if ! grep -qF -- "$anchor" "$CLONE/$file"; then
    FAILURES+=("MUST_BLOCK $sha:$file — mutation did NOT land (anchor \"$anchor\" absent) — probe invalid")
  else
    (cd "$CLONE" && git add -- "$file" && git commit --quiet -m "probe: replay $sha's $file hunk")
    set +e
    output="$(run_guard "$parent" 2>&1)"
    status=$?
    set -e
    if [ "$status" -eq 1 ] && echo "$output" | grep -qF "$file"; then
      MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
      log MUST_BLOCK "PASS — $sha:$file — guard exited $status, named $file"
    else
      FAILURES+=("MUST_BLOCK $sha:$file — guard exited $status (expected 1) or did not name $file — output: $output")
      log MUST_BLOCK "FAIL — $sha:$file — exit=$status output=$output"
    fi
  fi

  (cd "$CLONE" && git checkout -- scripts/release-artifacts-guard.mjs 2>/dev/null || rm -f scripts/release-artifacts-guard.mjs; git checkout -- scripts/docs-counts-shared.mjs 2>/dev/null || rm -f scripts/docs-counts-shared.mjs; git checkout -- scripts/docs-counts.mjs 2>/dev/null || rm -f scripts/docs-counts.mjs; git clean -fdq && git checkout --quiet "$parent" && git branch -D --quiet "$branch")
done

# ---------------------------------------------------------------------------
# MUST_PASS #1 — a legitimate component PR that touches NEITHER version NOR
# a count line (add a harmless new file only).
# ---------------------------------------------------------------------------
MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 1))
# RESOLVED, not assumed. A local `main` branch is not a given: a CI runner
# checking out a pull_request lands on a DETACHED head and carries `origin/main`
# only. Assuming `main` here is the same disease as the hand-typed absolute path
# two blocks up — a value that happens to exist where the author sits.
base=""
for candidate in main origin/main; do
  if (cd "$CLONE" && git rev-parse --verify --quiet "$candidate" >/dev/null); then
    base="$(cd "$CLONE" && git rev-parse "$candidate")"
    break
  fi
done
if [ -z "$base" ]; then
  echo "probe: no base commit resolvable (tried: main, origin/main) in the clone." >&2
  echo "probe: refusing to run — a probe with no base has nothing to diff against," >&2
  echo "probe: and a setup failure must never be read as a pass (could not judge, exit 2)." >&2
  exit 2
fi
(cd "$CLONE" && git checkout -- scripts/release-artifacts-guard.mjs 2>/dev/null || rm -f scripts/release-artifacts-guard.mjs; git checkout -- scripts/docs-counts-shared.mjs 2>/dev/null || rm -f scripts/docs-counts-shared.mjs; git checkout -- scripts/docs-counts.mjs 2>/dev/null || rm -f scripts/docs-counts.mjs; git clean -fdq && git checkout --quiet -b probe-pass-clean "$base")
echo "// probe: harmless new file, no release artifact touched" > "$CLONE/src/probe-harmless.ts"
(cd "$CLONE" && git add -- src/probe-harmless.ts && git commit --quiet -m "feat(probe): harmless component-only change")
if ! grep -qF "probe: harmless" "$CLONE/src/probe-harmless.ts"; then
  FAILURES+=("MUST_PASS clean-diff — mutation did NOT land — probe invalid")
else
  set +e
  output="$(run_guard "$base" 2>&1)"
  status=$?
  set -e
  if [ "$status" -eq 0 ]; then
    MUST_PASS_PASS=$((MUST_PASS_PASS + 1))
    log MUST_PASS "PASS — clean component diff — guard exited 0"
  else
    FAILURES+=("MUST_PASS clean-diff — guard exited $status (expected 0) — output: $output")
    log MUST_PASS "FAIL — clean component diff — exit=$status output=$output"
  fi
fi
(cd "$CLONE" && git checkout -- scripts/release-artifacts-guard.mjs 2>/dev/null || rm -f scripts/release-artifacts-guard.mjs; git checkout -- scripts/docs-counts-shared.mjs 2>/dev/null || rm -f scripts/docs-counts-shared.mjs; git checkout -- scripts/docs-counts.mjs 2>/dev/null || rm -f scripts/docs-counts.mjs; git clean -fdq && git checkout --quiet "$base" && git branch -D --quiet probe-pass-clean)

# ---------------------------------------------------------------------------
# MUST_PASS #2 — a genuine release PR: touches version, BUT carries the
# written escape-hatch marker on HEAD's commit message.
# ---------------------------------------------------------------------------
MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 1))
(cd "$CLONE" && git checkout -- scripts/release-artifacts-guard.mjs 2>/dev/null || rm -f scripts/release-artifacts-guard.mjs; git checkout -- scripts/docs-counts-shared.mjs 2>/dev/null || rm -f scripts/docs-counts-shared.mjs; git checkout -- scripts/docs-counts.mjs 2>/dev/null || rm -f scripts/docs-counts.mjs; git clean -fdq && git checkout --quiet -b probe-pass-release "$base")
sed -i 's/"version": "[^"]*"/"version": "9.9.9-alpha"/' "$CLONE/package.json"
(cd "$CLONE" && git add -- package.json && git commit --quiet -m "$(printf 'chore(release): bump to 9.9.9-alpha\n\n// allow-release-artifacts: probe MUST_PASS release marker case')")
if ! grep -qF '9.9.9-alpha' "$CLONE/package.json"; then
  FAILURES+=("MUST_PASS release-marker — mutation did NOT land — probe invalid")
else
  set +e
  output="$(run_guard "$base" 2>&1)"
  status=$?
  set -e
  if [ "$status" -eq 0 ] && echo "$output" | grep -qF "SKIPPED"; then
    MUST_PASS_PASS=$((MUST_PASS_PASS + 1))
    log MUST_PASS "PASS — release PR with allow-release-artifacts marker — guard exited 0 (SKIPPED)"
  else
    FAILURES+=("MUST_PASS release-marker — guard exited $status or did not report SKIPPED — output: $output")
    log MUST_PASS "FAIL — release-marker case — exit=$status output=$output"
  fi
fi
(cd "$CLONE" && git checkout -- scripts/release-artifacts-guard.mjs 2>/dev/null || rm -f scripts/release-artifacts-guard.mjs; git checkout -- scripts/docs-counts-shared.mjs 2>/dev/null || rm -f scripts/docs-counts-shared.mjs; git checkout -- scripts/docs-counts.mjs 2>/dev/null || rm -f scripts/docs-counts.mjs; git clean -fdq && git checkout --quiet "$base" && git branch -D --quiet probe-pass-release)

# ---------------------------------------------------------------------------
# MUST_BLOCK #5 — the marker MENTIONED IN PROSE must NOT disable the guard.
#
# Not hypothetical: the very commit that introduced this guard *explains* the
# escape hatch, therefore quotes the marker mid-sentence — and the first,
# unanchored regex read that explanation as a declaration and waved through a
# version regression (0.5.18-alpha -> 0.0.2-alpha) in the guard's own PR.
#
# A prose mention is not a declaration. The marker only counts at the start of
# its own line. Without this case, a guard that scans free prose passes every
# probe and protects nothing.
# ---------------------------------------------------------------------------
MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
(cd "$CLONE" && git checkout -- scripts/release-artifacts-guard.mjs 2>/dev/null || rm -f scripts/release-artifacts-guard.mjs; git checkout -- scripts/docs-counts-shared.mjs 2>/dev/null || rm -f scripts/docs-counts-shared.mjs; git checkout -- scripts/docs-counts.mjs 2>/dev/null || rm -f scripts/docs-counts.mjs; git clean -fdq && git checkout --quiet -b probe-block-prose "$base")
sed -i 's/"version": "[^"]*"/"version": "9.9.9-alpha"/' "$CLONE/package.json"
(cd "$CLONE" && git add -- package.json && git commit --quiet -m "$(printf 'feat(x): a component PR whose message merely DESCRIBES the escape hatch\n\nThe escape hatch is a written // allow-release-artifacts: <reason> line in the\nHEAD commit — quoting it here, in prose, must not disable anything.')")
if ! grep -qF '9.9.9-alpha' "$CLONE/package.json"; then
  FAILURES+=("MUST_BLOCK prose-marker — mutation did NOT land — probe invalid")
else
  set +e
  output="$(run_guard "$base" 2>&1)"
  status=$?
  set -e
  if [ "$status" -eq 1 ] && echo "$output" | grep -qF "package.json"; then
    MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
    log MUST_BLOCK "PASS — marker quoted in PROSE does not disable the guard — still blocked"
  else
    FAILURES+=("MUST_BLOCK prose-marker — guard exited $status (expected 1) — output: $output")
    log MUST_BLOCK "FAIL — prose-quoted marker DISABLED the guard — exit=$status output=$output"
  fi
fi
(cd "$CLONE" && git checkout -- scripts/release-artifacts-guard.mjs 2>/dev/null || rm -f scripts/release-artifacts-guard.mjs; git checkout -- scripts/docs-counts-shared.mjs 2>/dev/null || rm -f scripts/docs-counts-shared.mjs; git checkout -- scripts/docs-counts.mjs 2>/dev/null || rm -f scripts/docs-counts.mjs; git clean -fdq && git checkout --quiet "$base" && git branch -D --quiet probe-block-prose)

# ---------------------------------------------------------------------------
# registry.json — a PR may carry it ONLY when it is byte-identical to the
# deriver's output from that PR's own src/ (Actions is off: the delivering PR
# derives it). Two cases on a REAL component addition:
#   MUST_PASS  — a new exported component + registry.json produced by
#                `registry-json-derive.mjs` itself (a derived change).
#   MUST_BLOCK — the same commit, then registry.json hand-edited afterwards.
# Both assert the mutation LANDED before reading any verdict. The deriver is OUR
# tool (installed in the clone like the guard), never the material under test.
# ---------------------------------------------------------------------------
reg_tools_install() {
  cp "$REPO_ROOT/scripts/release-artifacts-guard.mjs" "$CLONE/scripts/release-artifacts-guard.mjs"
  cp "$REPO_ROOT/scripts/docs-counts-shared.mjs" "$CLONE/scripts/docs-counts-shared.mjs"
  # docs-counts-shared imports the shared token reader (and, to parse, `typescript`: the clone borrows this worktree's node_modules).
  cp "$REPO_ROOT/scripts/source-tokens-shared.mjs" "$CLONE/scripts/source-tokens-shared.mjs"
  ln -sfn "$REPO_ROOT/node_modules" "$CLONE/node_modules"
  cp "$REPO_ROOT/scripts/registry-json-derive.mjs" "$CLONE/scripts/registry-json-derive.mjs"
  # registry-json-derive.mjs imports scripts/non-shipped.mjs: install its import closure too.
  cp "$REPO_ROOT/scripts/non-shipped.mjs" "$CLONE/scripts/non-shipped.mjs"
  cp "$REPO_ROOT/scripts/docs-counts.mjs" "$CLONE/scripts/docs-counts.mjs"
}
reg_tools_reset() {
  (cd "$CLONE" && for f in release-artifacts-guard docs-counts-shared source-tokens-shared registry-json-derive non-shipped docs-counts; do
    git checkout -- "scripts/$f.mjs" 2>/dev/null || rm -f "scripts/$f.mjs"
  done; git clean -fdq)
}

reg_tools_reset
(cd "$CLONE" && git checkout --quiet -b probe-registry-derived "$base")
reg_tools_install
mkdir -p "$CLONE/src/components/probe-widget"
printf '%s\n' '/** MosaicProbeWidget — probe-only component. */' 'export function MosaicProbeWidget() {' '  return null;' '}' > "$CLONE/src/components/probe-widget/MosaicProbeWidget.tsx"
printf '\nexport { MosaicProbeWidget } from "./components/probe-widget/MosaicProbeWidget.js";\n' >> "$CLONE/src/index.ts"
(cd "$CLONE" && node scripts/registry-json-derive.mjs >/dev/null && node scripts/docs-counts.mjs >/dev/null)

# --- MUST_PASS: derived registry.json change -------------------------------
MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 1))
if ! grep -q '"mosaic-probe-widget"' "$CLONE/registry.json" || (cd "$CLONE" && git diff --quiet -- README.md docs/components-catalog.md); then
  FAILURES+=("MUST_PASS registry-derived — mutation did NOT land (deriver did not add mosaic-probe-widget) — probe invalid")
else
  # Only the PR's own files are committed; the tools under test stay untracked/modified.
  (cd "$CLONE" && git add -- src/components/probe-widget src/index.ts registry.json README.md docs/components-catalog.md && git commit --quiet -m "feat(probe): new component with its derived registry.json + counts")
  derived_sha="$(cd "$CLONE" && git rev-parse HEAD)"
  set +e
  output="$(cd "$CLONE" && RELEASE_ARTIFACTS_BASE_REF="$base" node scripts/release-artifacts-guard.mjs 2>&1)"
  status=$?
  set -e
  if [ "$status" -eq 0 ]; then
    MUST_PASS_PASS=$((MUST_PASS_PASS + 1))
    log MUST_PASS "PASS — registry.json + README/catalog counts equal to their derivation — guard exited 0"
  else
    FAILURES+=("MUST_PASS registry-derived — guard exited $status (expected 0) — output: $output")
    log MUST_PASS "FAIL — derived registry.json refused — exit=$status output=$output"
  fi

  # --- MUST_BLOCK: the same registry.json, hand-edited ---------------------
  MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
  node -e '
    const fs = require("fs");
    const r = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const it = r.items.find((x) => x.name === "mosaic-probe-widget");
    it.files[0].path = "src/components/probe-widget/HandTyped.tsx";
    fs.writeFileSync(process.argv[1], JSON.stringify(r, null, 2) + "\n");
  ' "$CLONE/registry.json"
  if ! grep -q 'HandTyped.tsx' "$CLONE/registry.json"; then
    FAILURES+=("MUST_BLOCK registry-hand-edit — mutation did NOT land — probe invalid")
  else
    (cd "$CLONE" && git add -- registry.json && git commit --quiet -m "probe: hand-edit registry.json")
    set +e
    output="$(cd "$CLONE" && RELEASE_ARTIFACTS_BASE_REF="$base" node scripts/release-artifacts-guard.mjs 2>&1)"
    status=$?
    set -e
    if [ "$status" -eq 1 ] && echo "$output" | grep -qF "registry.json"; then
      MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
      log MUST_BLOCK "PASS — hand-edited registry.json refused — guard exited $status, named registry.json"
    else
      FAILURES+=("MUST_BLOCK registry-hand-edit — guard exited $status (expected 1) or did not name registry.json — output: $output")
      log MUST_BLOCK "FAIL — hand-edited registry.json — exit=$status output=$output"
    fi
  fi
  # --- counts: the SAME commit also carries the README/catalog counts written by
  # `docs-counts.mjs` (MUST_PASS above already covers them: the guard exited 0 with
  # README.md + docs/components-catalog.md changed). Now one count hand-typed off by
  # one, per file, on top of that derived commit.
  for countfile in README.md docs/components-catalog.md; do
    MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
    (cd "$CLONE" && git reset -q --hard "$derived_sha")
    reg_tools_install
    set +e
    landed="$(cd "$CLONE" && node --input-type=module -e '
      import { readFileSync, writeFileSync } from "node:fs";
      import { mosaicCountPatterns, extractVersionTableRowStatusByLine } from "./scripts/docs-counts-shared.mjs";
      const f = process.argv[1];
      const src = readFileSync(f, "utf8");
      const hist = f === "README.md" ? extractVersionTableRowStatusByLine(src) : new Map();
      let done = null;
      for (const re of mosaicCountPatterns()) {
        re.lastIndex = 0;
        for (const m of src.matchAll(re)) {
          const line = src.slice(0, m.index).split("\n").length;
          if (hist.get(line) === "Historical") continue;
          const at = m.index + m[0].indexOf(m[1]);
          done = src.slice(0, at) + String(Number(m[1]) + 1) + src.slice(at + m[1].length);
          break;
        }
        if (done) break;
      }
      if (!done) { console.error("no live count anchor found"); process.exit(3); }
      writeFileSync(f, done);
      console.log("landed");
    ' "$countfile" 2>&1)"
    set -e
    drift_json="$(cd "$CLONE" && node scripts/docs-counts.mjs --check --json 2>/dev/null || true)"
    if [ "$landed" != "landed" ] || ! echo "$drift_json" | grep -q "\"file\":\"[^\"]*$countfile\""; then
      FAILURES+=("MUST_BLOCK count-off-by-one $countfile — mutation did NOT land (deriver sees no drift in it) — probe invalid: $landed")
    else
      (cd "$CLONE" && git add -- "$countfile" && git commit --quiet -m "probe: hand-type one count off by one in $countfile")
      set +e
      output="$(cd "$CLONE" && RELEASE_ARTIFACTS_BASE_REF="$base" node scripts/release-artifacts-guard.mjs 2>&1)"
      status=$?
      set -e
      if [ "$status" -eq 1 ] && echo "$output" | grep -qF "$countfile" && echo "$output" | grep -qF "hand-typed count"; then
        MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
        log MUST_BLOCK "PASS — off-by-one count in $countfile refused — guard exited $status, named it"
      else
        FAILURES+=("MUST_BLOCK count-off-by-one $countfile — guard exited $status or did not name it — output: $output")
        log MUST_BLOCK "FAIL — off-by-one count in $countfile — exit=$status output=$output"
      fi
    fi
  done
fi

# ---------------------------------------------------------------------------
# MUST_REFUSE — the guard loses one thing it reads. Each case starts from the
# derived commit above, which changes registry.json and both count files, and which
# the guard accepts when it has everything.
# ---------------------------------------------------------------------------
NODE_BIN="$(command -v node)"
ENV_BIN="$(command -v env)"
# from_derived <command run in the clone> : the derived commit, our tools, then the command.
from_derived() {
  (cd "$CLONE" && git reset -q --hard "$derived_sha")
  reg_tools_install
  (cd "$CLONE" && eval "$1")
}
# refuse_case <label> <text the refusal must carry> <command run in the clone> [NAME=value ...]
refuse_case() {
  local label="$1" needle="$2" prepare="$3" output status
  shift 3
  MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 1))
  if ! from_derived "$prepare"; then
    FAILURES+=("MUST_REFUSE $label — its preparation failed — probe invalid")
    return 0
  fi
  set +e
  output="$(cd "$CLONE" && "$ENV_BIN" RELEASE_ARTIFACTS_BASE_REF="$base" "$@" "$NODE_BIN" scripts/release-artifacts-guard.mjs 2>&1)"
  status=$?
  set -e
  if [ "$status" -eq 2 ] && grep -qF "REFUSING TO JUDGE: " <<<"$output" && grep -qF -- "$needle" <<<"$output"; then
    MUST_REFUSE_PASS=$((MUST_REFUSE_PASS + 1))
    log MUST_REFUSE "PASS — $label — exited 2, named '$needle'"
  else
    FAILURES+=("MUST_REFUSE $label — exit $status, expected 2 naming '$needle' — output: $output")
    log MUST_REFUSE "FAIL — $label — exit=$status"
  fi
}
# judge_case <BLOCK|PASS> <label> <expected exit> <text the output must carry> <command run in the clone> [NAME=value ...]
judge_case() {
  local pole="MUST_$1" label="$2" want="$3" needle="$4" prepare="$5" output status
  shift 5
  if [ "$pole" = MUST_BLOCK ]; then MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1)); else MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 1)); fi
  if ! from_derived "$prepare"; then
    FAILURES+=("$pole $label — its preparation failed — probe invalid")
    return 0
  fi
  set +e
  output="$(cd "$CLONE" && "$ENV_BIN" RELEASE_ARTIFACTS_BASE_REF="$base" "$@" "$NODE_BIN" scripts/release-artifacts-guard.mjs 2>&1)"
  status=$?
  set -e
  if [ "$status" -eq "$want" ] && grep -qF -- "$needle" <<<"$output"; then
    if [ "$pole" = MUST_BLOCK ]; then MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1)); else MUST_PASS_PASS=$((MUST_PASS_PASS + 1)); fi
    log "$pole" "PASS — $label — exited $status"
  else
    FAILURES+=("$pole $label — exit $status, expected $want naming '$needle' — output: $output")
    log "$pole" "FAIL — $label — exit=$status"
  fi
}
TYPE_A_VERSION='sed -i -E "s/\"version\": \"[^\"]*\"/\"version\": \"9.9.9-alpha\"/" package.json && grep -qF 9.9.9-alpha package.json && git add -- package.json'
TYPE_A_SOURCE_VERSION='sed -i -E "s/(export const version[^\"]*)\"[^\"]*\"/\1\"9.9.9-alpha\"/" src/version.ts && grep -qF 9.9.9-alpha src/version.ts && git add -- src/version.ts'
if [ -z "${derived_sha:-}" ]; then
  FAILURES+=("MUST_REFUSE — no derived commit to start from — probe invalid")
else
  refuse_case "head ref unreadable" "deadbeefdeadbeef" true RELEASE_GUARD_HEAD_REF=deadbeefdeadbeef
  refuse_case "base ref unreadable" "no-such-base" true RELEASE_ARTIFACTS_BASE_REF=no-such-base
  refuse_case "git missing" "git log" true PATH=/nonexistent
  refuse_case "registry.json deriver broken" "registry-json-derive.mjs" \
    'echo "process.exit(7);" > scripts/registry-json-derive.mjs'
  refuse_case "count deriver broken" "docs-counts.mjs" 'echo "process.exit(7);" > scripts/docs-counts.mjs'
  refuse_case "count deriver answers in another shape" "docs-counts.mjs" 'echo "console.log(1);" > scripts/docs-counts.mjs'
  refuse_case "shared count patterns missing" "docs-counts-shared.mjs" 'rm scripts/docs-counts-shared.mjs'
  refuse_case "r/ generator check broken" "check-registry-items-drift.mjs" \
    'mkdir -p r && echo "{}" > r/mosaic-probe-widget.json && git add -- r/mosaic-probe-widget.json && git commit -q -m "probe: r item" && echo "throw new Error(\"probe\");" > scripts/check-registry-items-drift.mjs'
  refuse_case "registry.json deleted" "registry.json" 'git rm -q registry.json && git commit -q -m "probe: no registry"'

  # A typed version is refused however git is told to show the file: colour puts an
  # escape code before every line, an attribute hides the text, a textconv rewrites it.
  # A change of mode beside the attribute once read as "a change of mode alone".
  HIDE='git add -- .gitattributes && git commit -q -m "probe: hidden version"'
  judge_case BLOCK "typed version, color.ui=always" 1 "9.9.9-alpha" \
    "$TYPE_A_VERSION"' && git commit -q -m "probe: typed version"' \
    GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=color.ui GIT_CONFIG_VALUE_0=always
  judge_case BLOCK "typed version, -diff attribute" 1 "9.9.9-alpha" \
    "$TYPE_A_VERSION && echo 'package.json -diff' > .gitattributes && $HIDE"
  judge_case BLOCK "typed version, -diff attribute and a change of mode" 1 "9.9.9-alpha" \
    "$TYPE_A_VERSION && git update-index --chmod=+x package.json && echo 'package.json -diff' > .gitattributes && $HIDE"
  judge_case BLOCK "typed version, binary attribute and a change of mode" 1 "9.9.9-alpha" \
    "$TYPE_A_VERSION && git update-index --chmod=+x package.json && echo 'package.json binary' > .gitattributes && $HIDE"
  judge_case BLOCK "typed src/version.ts, -diff attribute and a change of mode" 1 "9.9.9-alpha" \
    "$TYPE_A_SOURCE_VERSION && git update-index --chmod=+x src/version.ts && echo 'src/version.ts -diff' > .gitattributes && $HIDE"
  judge_case BLOCK "typed version, textconv driver" 1 "9.9.9-alpha" \
    "$TYPE_A_VERSION && echo 'package.json diff=probe' > .gitattributes && $HIDE" \
    GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=diff.probe.textconv "GIT_CONFIG_VALUE_0=echo hidden; true"
  judge_case PASS "change of mode alone" 0 "OK" \
    'git update-index --chmod=+x package.json src/version.ts && git commit -q -m "probe: mode only"'
fi
(cd "$CLONE" && git reset -q --hard)
reg_tools_reset
(cd "$CLONE" && git checkout --quiet "$base" && git branch -D --quiet probe-registry-derived)

# ---------------------------------------------------------------------------
# Restoration proof — the INVOKING worktree (not the scratch clone) must be
# untouched by this probe.
# ---------------------------------------------------------------------------
cd "$REPO_ROOT"
POST_PROBE_DIFF="$(git diff --stat)"

echo ""
echo "==================== PROBE SUMMARY ===================="
echo "MUST_BLOCK: $MUST_BLOCK_PASS/$MUST_BLOCK_TOTAL"
echo "MUST_PASS:  $MUST_PASS_PASS/$MUST_PASS_TOTAL"
echo "MUST_REFUSE: $MUST_REFUSE_PASS/$MUST_REFUSE_TOTAL"
echo "Restoration ($REPO_ROOT diff before vs after probe, must be IDENTICAL — all probe work happened in the scratch clone, never here):"
if [ "$PRE_PROBE_DIFF" != "$POST_PROBE_DIFF" ]; then
  echo "BEFORE:"
  echo "$PRE_PROBE_DIFF"
  echo "AFTER:"
  echo "$POST_PROBE_DIFF"
  FAILURES+=("Restoration check — $REPO_ROOT's diff changed during probe run (before != after)")
else
  echo "unchanged (pre-existing diff, if any, preserved byte-for-byte)."
fi

if [ "${#FAILURES[@]}" -gt 0 ]; then
  echo ""
  echo "FAILURES (${#FAILURES[@]}):"
  for f in "${FAILURES[@]}"; do echo "  - $f"; done
  exit 1
fi

echo ""
echo "ALL CASES PASSED (MUST_BLOCK / MUST_PASS / MUST_REFUSE) — false positives: 0"
