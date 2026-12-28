#!/usr/bin/env bash
# probe-registry-json-derive.sh — bipolar bite-probe for
# scripts/registry-json-derive.mjs (--check) AND for the registry.json
# whole-file guard wired into scripts/release-artifacts-guard.mjs.
#
# Per .claude/rules/derive-never-type.md: a green obtained on fixtures the
# guard's own author chose proves nothing. Both MUST_BLOCK sites below mutate
# REAL material already merged in this repo (a real component, MosaicChatSidebar,
# and a real diff shape a component PR would actually produce) — never a
# synthetic string invented for this probe — and assert the mutation LANDED
# (grep) before reading any verdict. Fail-closed: any setup step failing is a
# loud non-zero exit, never a silent pass.
#
# Usage: bash scripts/tests/probe-registry-json-derive.sh

set -euo pipefail

# shellcheck source=scripts/tests/lib/probe-exit.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib/probe-exit.sh"

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$REPO_ROOT"

MUST_BLOCK_PASS=0
MUST_BLOCK_TOTAL=0
MUST_PASS_PASS=0
MUST_PASS_TOTAL=0

log() { echo "[$1] $2"; }

probe_step "registry.json snapshot"
PRE_PROBE_DIFF="$(git diff --stat -- registry.json)"

restore_registry() {
  git checkout -- registry.json src/index.ts
}
probe_cleanup() { restore_registry; }

# ---------------------------------------------------------------------------
# MUST_BLOCK 1 — registry-json-derive.mjs --check must go RED, naming the
# component, when a real, currently-exported component's entry is removed
# from registry.json. MosaicChatSidebar is REAL merged production code (not
# a probe fixture) — see src/components/chat-sidebar/MosaicChatSidebar.tsx.
# ---------------------------------------------------------------------------
probe_step "cases"
MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
node -e '
const fs = require("fs");
const r = JSON.parse(fs.readFileSync("registry.json", "utf8"));
const idx = r.items.findIndex((it) => it.name === "mosaic-chat-sidebar");
if (idx === -1) { console.error("probe setup: mosaic-chat-sidebar not found — cannot mutate"); process.exit(1); }
r.items.splice(idx, 1);
fs.writeFileSync("registry.json", JSON.stringify(r, null, 2) + "\n");
'
# Assert the mutation LANDED before reading any verdict.
if grep -q '"mosaic-chat-sidebar"' registry.json; then
  log FAIL "MUST_BLOCK 1: mutation did not land — mosaic-chat-sidebar still present"
  SETUP_FAILURES+=("MUST_BLOCK 1 setup: mutation did not land")
else
  set +e
  OUT="$(node scripts/registry-json-derive.mjs --check 2>&1)"
  CODE=$?
  set -e
  # Exit 1 = a violation (missing item); exit 2 would be a refusal to judge.
  if [ "$CODE" -eq 1 ] && echo "$OUT" | grep -q "mosaic-chat-sidebar"; then
    log PASS "MUST_BLOCK 1: --check exited $CODE, naming mosaic-chat-sidebar"
    MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
  else
    log FAIL "MUST_BLOCK 1: expected exit 1 (violation) naming mosaic-chat-sidebar, got exit=$CODE output=$OUT"
    FAILURES+=("MUST_BLOCK 1: guard did not bite")
  fi
fi
restore_registry

# ---------------------------------------------------------------------------
# MUST_BLOCK 1-DEPS — --check must go RED, naming the item, when an existing
# item's saved `dependencies` differs from what its files import. The domain of
# a dependency drift has exactly two forms (set difference in each direction):
#   missing  — a package the item's files import is absent from the saved list
#   extra    — the saved list names a package no file of the item imports
# One mutation per form, each on a REAL merged item, landing asserted first.
# ---------------------------------------------------------------------------
probe_deps_drift() {
  local form="$1" slug="$2" pkg="$3" js="$4"
  MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
  SLUG="$slug" PKG="$pkg" node -e "$js"
  if ! SLUG="$slug" PKG="$pkg" FORM="$form" node -e '
    const r = JSON.parse(require("fs").readFileSync("registry.json", "utf8"));
    const it = r.items.find((i) => i.name === process.env.SLUG);
    const has = it && it.dependencies.includes(process.env.PKG);
    process.exit((process.env.FORM === "missing" ? !has : has) ? 0 : 1);
  '; then
    log FAIL "MUST_BLOCK 1-DEPS $form: mutation did not land on $slug"
    SETUP_FAILURES+=("MUST_BLOCK 1-DEPS $form setup: mutation did not land")
  else
    set +e
    OUT="$(node scripts/registry-json-derive.mjs --check 2>&1)"
    CODE=$?
    set -e
    if [ "$CODE" -eq 1 ] && echo "$OUT" | grep -q "DEPENDENCIES" && echo "$OUT" | grep -q "$slug"; then
      log PASS "MUST_BLOCK 1-DEPS $form: --check exited $CODE, naming $slug"
      MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
    else
      log FAIL "MUST_BLOCK 1-DEPS $form: expected exit 1 (violation) naming $slug, got exit=$CODE output=$OUT"
      FAILURES+=("MUST_BLOCK 1-DEPS $form: guard did not bite")
    fi
  fi
  restore_registry
}
probe_deps_drift missing mosaic-tool-toggle-list class-variance-authority '
const fs = require("fs");
const r = JSON.parse(fs.readFileSync("registry.json", "utf8"));
const it = r.items.find((i) => i.name === process.env.SLUG);
if (!it) { console.error("probe setup: " + process.env.SLUG + " not found"); process.exit(1); }
it.dependencies = it.dependencies.filter((d) => d !== process.env.PKG);
fs.writeFileSync("registry.json", JSON.stringify(r, null, 2) + "\n");
'
probe_deps_drift extra mosaic-theme-provider next-themes '
const fs = require("fs");
const r = JSON.parse(fs.readFileSync("registry.json", "utf8"));
const it = r.items.find((i) => i.name === process.env.SLUG);
if (!it) { console.error("probe setup: " + process.env.SLUG + " not found"); process.exit(1); }
it.dependencies = [...it.dependencies, process.env.PKG].sort();
fs.writeFileSync("registry.json", JSON.stringify(r, null, 2) + "\n");
'

# ---------------------------------------------------------------------------
# MUST_BLOCK 2 — release-artifacts-guard.mjs must REFUSE a component PR that
# hand-edits registry.json. Built as a real git diff (not a string match):
# a throwaway branch that adds a real line to registry.json, exactly the
# shape a component-PR author's commit would produce.
# ---------------------------------------------------------------------------
MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
probe_step "hand-edit worktree"
BASE_SHA="$(git rev-parse HEAD)"
PROBE_BRANCH="probe-registry-guard-$$"
git branch -f "$PROBE_BRANCH" HEAD >/dev/null
git -c user.name=probe -c user.email=probe@example.com \
  worktree add -q "/tmp/probe-registry-guard-$$" "$PROBE_BRANCH" >/dev/null
PROBE_WT="/tmp/probe-registry-guard-$$"
(
  cd "$PROBE_WT"
  node -e '
    const fs = require("fs");
    const r = JSON.parse(fs.readFileSync("registry.json", "utf8"));
    r.items.push({ name: "mosaic-hand-typed", type: "registry:ui", title: "HandTyped", description: "x", dependencies: [], files: [{ path: "src/components/hand-typed/HandTyped.tsx", type: "registry:ui" }] });
    fs.writeFileSync("registry.json", JSON.stringify(r, null, 2) + "\n");
  '
  grep -q '"mosaic-hand-typed"' registry.json
  git add registry.json
  git -c user.name=probe -c user.email=probe@example.com commit -q -m "test: simulate a component PR hand-editing registry.json"
)
probe_step "cases"
set +e
GUARD_OUT="$(cd "$PROBE_WT" && RELEASE_ARTIFACTS_BASE_REF="$BASE_SHA" node scripts/release-artifacts-guard.mjs 2>&1)"
GUARD_CODE=$?
set -e
git worktree remove -f "$PROBE_WT" >/dev/null
git branch -D "$PROBE_BRANCH" >/dev/null

if [ "$GUARD_CODE" -ne 0 ] && echo "$GUARD_OUT" | grep -q "registry.json"; then
  log PASS "MUST_BLOCK 2: release-artifacts-guard refused the registry.json hand-edit"
  MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
else
  log FAIL "MUST_BLOCK 2: expected guard to refuse, got exit=$GUARD_CODE output=$GUARD_OUT"
  FAILURES+=("MUST_BLOCK 2: release-artifacts-guard did not bite on registry.json")
fi

# ---------------------------------------------------------------------------
# MUST_PASS — a freshly derived registry.json must --check clean, with ZERO
# false positives.
# ---------------------------------------------------------------------------
MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 1))
node scripts/registry-json-derive.mjs >/dev/null
set +e
CHECK_OUT="$(node scripts/registry-json-derive.mjs --check 2>&1)"
CHECK_CODE=$?
set -e
if [ "$CHECK_CODE" -eq 0 ]; then
  log PASS "MUST_PASS: freshly derived registry.json --check is clean"
  MUST_PASS_PASS=$((MUST_PASS_PASS + 1))
else
  log FAIL "MUST_PASS: freshly derived registry.json --check FAILED (false positive): $CHECK_OUT"
  FAILURES+=("MUST_PASS: false positive on freshly derived registry.json")
fi

# ---------------------------------------------------------------------------
# Restoration proof
# ---------------------------------------------------------------------------
POST_PROBE_DIFF="$(git diff --stat -- registry.json)"

# registry.json is derived IN THE DELIVERING PR (GitHub Actions is off: no job
# derives it after the merge), so "committed registry.json == deriver output" is
# required everywhere this probe runs, including on a PR branch.
if [ "$PRE_PROBE_DIFF" != "$POST_PROBE_DIFF" ]; then
  # Two very different faults land here, and naming the wrong one costs hours:
  # either the probe failed to put registry.json back, or the COMMITTED
  # registry.json was never the output of its own deriver, so re-deriving it
  # legitimately changes the tree. Ask the committed file which one it is
  # instead of guessing — the first message this probe ever printed blamed
  # restoration for a drift, and sent two people chasing a rebase that could
  # not have helped.
  if git stash list >/dev/null 2>&1 && ! git diff --quiet -- registry.json; then
    log FAIL "registry.json COMMITTED on this tree is NOT the output of its own deriver — it drifted. Re-running scripts/registry-json-derive.mjs changes it. Fix: run the deriver and commit the result. (This is NOT a restoration failure.)"
    FAILURES+=("drift: committed registry.json != deriver output")
  else
    log FAIL "restoration: registry.json diff changed across the probe run"
    FAILURES+=("restoration: registry.json not restored")
  fi
fi

# ---------------------------------------------------------------------------
# MUST_BLOCK per EXPORT FORM — parseBarrelExports once read only
# `export { … } from "./components/…"`; every other export form in
# src/index.ts was invisible and --check stayed green. The census below is the
# export grammar (see scanExportStatements in scripts/docs-counts-shared.mjs).
# Each form is appended to the REAL src/index.ts, its landing is grep-asserted
# BEFORE the verdict, and --check must REFUSE TO JUDGE (exit 2) naming the form —
# an export it cannot read is a refusal, never a violation (exit 1). The real
# file is restored after every mutation (git diff --quiet -- src).
# ---------------------------------------------------------------------------
FORMS=(
  'export { ZedA } from "./zed.js";|NON_REGISTRY_SOURCES'
  'export { ZedA as ZedB } from "./zed.js";|NON_REGISTRY_SOURCES'
  'export type { ZedT } from "./zed.js";|NON_REGISTRY_SOURCES'
  'export * from "./zed.js";|unreadable export form `star`'
  'export * as ZedNS from "./zed.js";|unreadable export form `star-as`'
  'export const ZedC = 1;|declaration const'
  'export let ZedL = 1;|declaration let'
  'export var ZedV = 1;|declaration var'
  'export function zedFn() {}|declaration function'
  'export async function zedAsync() {}|declaration async function'
  'export class ZedK {}|declaration class'
  'export default 1;|unreadable export form `default`'
  'export { zedLocal };|unreadable export form `named-local`'
  'export interface ZedI {}|declaration interface'
  'export type ZedTA = string;|declaration type'
  'export enum ZedE { A }|declaration enum'
)
for entry in "${FORMS[@]}"; do
  FORM_LINE="${entry%%|*}"
  FORM_EXPECT="${entry##*|}"
  MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
  printf '\n%s\n' "$FORM_LINE" >> src/index.ts
  if [ "$(grep -cF -- "$FORM_LINE" src/index.ts)" -ne 1 ]; then
    log FAIL "MUST_BLOCK form [$FORM_LINE]: mutation did not land"
    SETUP_FAILURES+=("MUST_BLOCK form setup: [$FORM_LINE] did not land")
  else
    set +e
    OUT="$(node scripts/registry-json-derive.mjs --check 2>&1)"
    CODE=$?
    set -e
    if [ "$CODE" -eq 2 ] && echo "$OUT" | grep -qF "REFUSING TO JUDGE" && echo "$OUT" | grep -qF -- "$FORM_EXPECT"; then
      log PASS "MUST_BLOCK form [$FORM_LINE]: exit $CODE, naming '$FORM_EXPECT'"
      MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
    else
      log FAIL "MUST_BLOCK form [$FORM_LINE]: expected exit 2 REFUSING TO JUDGE naming '$FORM_EXPECT', got exit=$CODE"
      FAILURES+=("MUST_BLOCK form [$FORM_LINE]: not blocked")
    fi
  fi
  git checkout -- src/index.ts
  if ! git diff --quiet -- src; then
    log FAIL "restoration: src/ not restored after form [$FORM_LINE]"
    FAILURES+=("restoration: src/index.ts not restored")
  fi
done

echo "---"
echo "MUST_BLOCK: ${MUST_BLOCK_PASS}/${MUST_BLOCK_TOTAL}"
echo "MUST_PASS:  ${MUST_PASS_PASS}/${MUST_PASS_TOTAL}"

probe_finish

echo "probe-registry-json-derive: all probes passed."
