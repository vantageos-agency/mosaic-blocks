#!/usr/bin/env bash
# probe-docs-examples-typecheck.sh — bite-probe for scripts/check-docs-examples.mjs.
#
# The guard is pointed (--docs-root) at a scratch tree this probe SEEDS itself
# (a README and one fixture page in its docs folder, one clean ```tsx fence
# each, both created in a temporary directory), never at a real
# docs line a future docs PR is free to rewrite. Each case starts from a fresh
# copy of the clean seed, applies ONE mutation, asserts the mutation landed
# (grep) BEFORE reading the verdict, then asserts the verdict.
#
# Forms of the guarded defect (MUST_BLOCK, exit 1, naming what it found):
#   B1 prop the component does not declare        (docs/*.md fence)
#   B2 required prop omitted                      (docs/*.md fence)
#   B3 prop the component does not declare        (README.md fence)
#   B4 identifier the example never declares
#   B5 skip directive without a reason
#   B6 unknown docs-typecheck directive
#   B7 expect-error directive no error consumes (stale)
#   B8 unterminated fence
# MUST_PASS (exit 0):
#   P1 the clean seed
#   P2 a real error marked by a matching expect-error directive
#   P3 a fence opted out with a written skip reason
#   P4 the repository's own README.md + docs/*.md
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
GUARD="$ROOT/scripts/check-docs-examples.mjs"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

fail=0
pass_count=0

seed() {
  local dir="$WORK/$1"
  mkdir -p "$dir/docs"
  for f in "$dir/README.md" "$dir/docs/fixture.md"; do
    cat >"$f" <<'MD'
# Probe fixture

```tsx
import { MosaicAdaptiveModal } from "@vantageos/mosaic-blocks";

export function Probe() {
  return (
    <MosaicAdaptiveModal
      isOpen
      onClose={() => {}}
      title="Probe title"
      closeAriaLabel="Close"
    >
      <p>Probe body</p>
    </MosaicAdaptiveModal>
  );
}
```
MD
  done
  echo "$dir"
}

landed() { # file pattern case
  if ! grep -qF -- "$2" "$1"; then
    echo "PROBE SETUP FAILURE [$3]: mutation did not land in $1 (looked for: $2)"
    exit 2
  fi
}

run_guard() { # dir -> sets OUT, CODE
  set +e
  OUT="$(node "$GUARD" --docs-root "$1" 2>&1)"
  CODE=$?
  set -e
}

expect_block() { # case dir needle...
  local name="$1" dir="$2"
  shift 2
  run_guard "$dir"
  if [ "$CODE" -ne 1 ]; then
    echo "FAIL $name: expected exit 1, got $CODE"
    echo "$OUT" | sed 's/^/    /'
    fail=1
    return
  fi
  for needle in "$@"; do
    if ! grep -qF -- "$needle" <<<"$OUT"; then
      echo "FAIL $name: exit 1 but output does not name: $needle"
      echo "$OUT" | sed 's/^/    /'
      fail=1
      return
    fi
  done
  echo "BLOCKED $name"
  pass_count=$((pass_count + 1))
}

expect_pass() { # case dir needle...
  local name="$1" dir="$2"
  shift 2
  run_guard "$dir"
  if [ "$CODE" -ne 0 ]; then
    echo "FAIL $name: expected exit 0, got $CODE"
    echo "$OUT" | sed 's/^/    /'
    fail=1
    return
  fi
  for needle in "$@"; do
    if ! grep -qF -- "$needle" <<<"$OUT"; then
      echo "FAIL $name: exit 0 but output lacks: $needle"
      fail=1
      return
    fi
  done
  echo "PASSED $name"
  pass_count=$((pass_count + 1))
}

# ── MUST_BLOCK ────────────────────────────────────────────────────────────────
d="$(seed b1)"
sed -i 's|      title="Probe title"|      title="Probe title"\n      onNameChange={() => {}}|' "$d/docs/fixture.md"
landed "$d/docs/fixture.md" 'onNameChange={() => {}}' B1
expect_block "B1 undeclared prop (docs)" "$d" "docs/fixture.md:12:" "onNameChange"

d="$(seed b2)"
sed -i '/closeAriaLabel="Close"/d' "$d/docs/fixture.md"
if grep -qF 'closeAriaLabel' "$d/docs/fixture.md"; then
  echo "PROBE SETUP FAILURE [B2]: closeAriaLabel still present"
  exit 2
fi
expect_block "B2 required prop omitted" "$d" "docs/fixture.md:" "TS2741" "closeAriaLabel"

d="$(seed b3)"
sed -i 's|      title="Probe title"|      title="Probe title"\n      onNameChange={() => {}}|' "$d/README.md"
landed "$d/README.md" 'onNameChange={() => {}}' B3
expect_block "B3 undeclared prop (README)" "$d" "README.md:12:" "onNameChange"

d="$(seed b4)"
sed -i 's|onClose={() => {}}|onClose={missingHandler}|' "$d/docs/fixture.md"
landed "$d/docs/fixture.md" 'onClose={missingHandler}' B4
expect_block "B4 undeclared identifier" "$d" "docs/fixture.md:" "TS2304" "missingHandler"

d="$(seed b5)"
sed -i 's|^import { MosaicAdaptiveModal }|// docs-typecheck: skip\nimport { MosaicAdaptiveModal }|' "$d/docs/fixture.md"
landed "$d/docs/fixture.md" '// docs-typecheck: skip' B5
expect_block "B5 skip without reason" "$d" "docs/fixture.md:4" "without a reason"

d="$(seed b6)"
sed -i 's|^import { MosaicAdaptiveModal }|// docs-typecheck: ignore — any reason at all here\nimport { MosaicAdaptiveModal }|' "$d/docs/fixture.md"
landed "$d/docs/fixture.md" '// docs-typecheck: ignore' B6
expect_block "B6 unknown directive" "$d" "docs/fixture.md:4" "unknown docs-typecheck directive"

d="$(seed b7)"
sed -i 's|      title="Probe title"|      title="Probe title" // docs-typecheck: expect-error TS2322 — stale directive probe|' "$d/docs/fixture.md"
landed "$d/docs/fixture.md" 'expect-error TS2322 — stale directive probe' B7
expect_block "B7 stale expect-error" "$d" "docs/fixture.md:11" "consumed by no error"

d="$(seed b8)"
sed -i '$d' "$d/docs/fixture.md"
if [ "$(grep -c '^```' "$d/docs/fixture.md")" -ne 1 ]; then
  echo "PROBE SETUP FAILURE [B8]: closing fence still present"
  exit 2
fi
expect_block "B8 unterminated fence" "$d" "docs/fixture.md:3" "unterminated"

# ── MUST_PASS ─────────────────────────────────────────────────────────────────
d="$(seed p1)"
expect_pass "P1 clean seed" "$d" "CHECKED docs/fixture.md:3 0 error(s)" "CHECKED README.md:3 0 error(s)"

d="$(seed p2)"
sed -i '/closeAriaLabel="Close"/d' "$d/docs/fixture.md"
sed -i 's|    <MosaicAdaptiveModal$|    <MosaicAdaptiveModal // docs-typecheck: expect-error TS2741 — probe: marked known defect|' "$d/docs/fixture.md"
landed "$d/docs/fixture.md" 'expect-error TS2741 — probe: marked known defect' P2
expect_pass "P2 marked expected error" "$d" "0 error(s), 1 expected" "EXPECTED docs/fixture.md:8:"

d="$(seed p3)"
sed -i 's|onClose={() => {}}|onClose={missingHandler}|' "$d/docs/fixture.md"
sed -i 's|^import { MosaicAdaptiveModal }|// docs-typecheck: skip — probe: deliberately partial example\nimport { MosaicAdaptiveModal }|' "$d/docs/fixture.md"
landed "$d/docs/fixture.md" 'skip — probe: deliberately partial example' P3
expect_pass "P3 skip with reason" "$d" "SKIPPED docs/fixture.md:3 — probe: deliberately partial example"

expect_pass "P4 repository docs" "$ROOT" "TOTAL: fences="

echo ""
if [ "$fail" -ne 0 ]; then
  echo "probe-docs-examples-typecheck: FAIL"
  exit 1
fi
echo "probe-docs-examples-typecheck: OK ($pass_count/12 cases)"
