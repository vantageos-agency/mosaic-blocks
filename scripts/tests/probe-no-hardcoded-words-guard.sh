#!/usr/bin/env bash
# probe-no-hardcoded-words-guard.sh — bipolar bite-probe for
# scripts/no-hardcoded-words-guard.mjs, run on REAL component source the
# guard's author did not write for this probe (existing, already-shipped
# component files this branch does not otherwise touch).
#
# Per .claude/rules/derive-never-type.md and
# .claude/rules/guard-formulation-census.md: a bipolar probe alone is not
# enough, and neither is a single mutation — this guard exists specifically
# because a single-formulation source grep missed THREE of the four forms it
# now must cover. So this probe injects ONE mutation PER FORM into FOUR
# different, currently-clean, real component files, asserts each mutation
# actually LANDED (grep) before trusting any verdict, builds the REAL bundle
# from that mutated tree, and asserts the guard names every one of them.
#
# Forms covered (MUST_BLOCK):
#   1. children:     MosaicBadge.tsx        — hardcoded JSX text child
#   2. aria-label     MosaicAvatar.tsx        — hardcoded WAI-ARIA attribute value
#   3. placeholder    MosaicInput.tsx         — hardcoded WAI-ARIA/HTML attribute value
#   4. concatenation   MosaicIntegrationsBadge.tsx — `` `Remove ${label}` `` template literal
#   5. prose-marker immunity — an escape-hatch marker merely MENTIONED in a
#      commit message / comment (not anchored at start-of-line before the
#      offending statement) must NOT disable the guard — the same class of
#      self-disabling bug release-artifacts-guard's own probe exists to close.
#   6-8. ratchet grown / stale / reviewer-reinject — see below.
#   C1-C5. PASS C rendered-child position, one lowercase word per form (see the
#      PASS C section), plus its near-miss MUST_PASS and an unwalkable-value MUST_REFUSE.
#   D1-D7. PASS D (inline CSS declaration list in a style position): seven
#      colon-bearing literals that must stay red — rendered children, text
#      attributes, a CSS-looking string outside a style position, and two style
#      strings outside the derived csstype domain. See the PASS D section.
#   9. ratchet LOOSE BUDGET — a real BASELINE row's declared `maxCount`
#      widened above its actual bundle count (8 -> 99 for "Select "), with
#      ZERO component change. This is the exact hole a reviewer proved by
#      mutation: the guard must derive the current count from the artifact
#      and block when the declared ceiling sits above it, naming both
#      numbers — never trust a hand-editable number to only ever shrink.
#
# MUST_PASS:
#   6. A brand-new, harmless component using ONLY Tailwind-utility classes,
#      WAI-ARIA enum values, kebab data-slot identifiers, camelCase SVG
#      attribute values, and a KeyboardEvent.key comparison — must add ZERO
#      new offenders to the baseline count.
#   P1-P5. PASS D: the real reorderable-list style string, and a CSS
#      declaration list in each of the four style positions (object `style`,
#      `.style.cssText =`, `.style =`, `setAttribute("style", ...)`).
#   7. A genuine violation carrying the WRITTEN, anchored
#      `// allow-hardcoded-word: <reason>` marker immediately above it — must
#      NOT be reported.
#
# Usage: bash scripts/tests/probe-no-hardcoded-words-guard.sh
set -euo pipefail

# shellcheck source=scripts/tests/lib/probe-exit.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib/probe-exit.sh"

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

# Resolved via git itself — never a hand-typed absolute path (see
# probe-release-artifacts-guard.sh's own header note on exactly this defect).
probe_step "source repository"
SOURCE_REPO="$(git -C "$REPO_ROOT" rev-parse --path-format=absolute --git-common-dir)"
if [ ! -d "$SOURCE_REPO" ]; then
  echo "probe: cannot resolve a clonable git repository from $REPO_ROOT (got '$SOURCE_REPO')." >&2
  echo "probe: refusing to run — a probe that cannot clone its own material proves NOTHING," >&2
  echo "probe: and a setup failure must never be read as a pass." >&2
  exit 2
fi

probe_step "scratch directory"
SCRATCH="$(mktemp -d)"
CLONE="$SCRATCH/clone"
probe_cleanup() { rm -rf "$SCRATCH"; }

# ---------------------------------------------------------------------------
# Toolchain: this probe borrows NOTHING from its environment. The package
# manager is the one the repo DECLARES (package.json `packageManager`, read
# here, never typed) and it is invoked through a shim that runs exactly that
# version via npx, so a machine with no pnpm, or another pnpm, gives the same
# answer. Every missing prerequisite refuses loudly, naming the step.
# ---------------------------------------------------------------------------
probe_step "prerequisites"
for tool in git node npx python3; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "probe: STEP prerequisites — \`$tool\` is not on PATH; refusing to run (a setup failure is never a pass)." >&2
    exit 2
  }
done
probe_step "pnpm version"
PNPM_PIN="$(node -e 'const m=/^pnpm@(\d+\.\d+\.\d+)$/.exec(require(process.argv[1]).packageManager||"");process.stdout.write(m?m[1]:"")' "$REPO_ROOT/package.json")"
if [ -z "$PNPM_PIN" ]; then
  echo "probe: STEP pin-pnpm — package.json has no \`packageManager: pnpm@x.y.z\`; refusing to guess a package manager." >&2
  exit 2
fi
mkdir -p "$SCRATCH/bin"
cat > "$SCRATCH/bin/pnpm" <<SHIM
#!/usr/bin/env bash
exec npx --yes "pnpm@$PNPM_PIN" "\$@"
SHIM
chmod +x "$SCRATCH/bin/pnpm"
export PATH="$SCRATCH/bin:$PATH"
PNPM_GOT="$(pnpm --version 2>"$SCRATCH/pnpm-version.err" || true)"
if [ "$PNPM_GOT" != "$PNPM_PIN" ]; then
  echo "probe: STEP pin-pnpm — \`npx pnpm@$PNPM_PIN --version\` answered '$PNPM_GOT' (expected $PNPM_PIN). stderr:" >&2
  cat "$SCRATCH/pnpm-version.err" >&2
  exit 2
fi
BUILD_LOG="$SCRATCH/build.log"

MUST_BLOCK_PASS=0
MUST_BLOCK_TOTAL=0
MUST_PASS_PASS=0
MUST_PASS_TOTAL=0
MUST_REFUSE_PASS=0
MUST_REFUSE_TOTAL=0

log() { echo "[$1] $2"; }

# ---------------------------------------------------------------------------
# 0. Snapshot the INVOKING worktree's own diff (it may legitimately carry
#    in-progress, not-yet-committed edits — none of this probe's business),
#    then clone the real repo (full history + all refs) into scratch.
# ---------------------------------------------------------------------------
PRE_PROBE_DIFF="$(cd "$REPO_ROOT" && git diff --stat)"

probe_step "clone"
git clone --quiet "$SOURCE_REPO" "$CLONE"
# --update-head-ok: the clone has the source's checked-out branch checked out
# too, and without it git refuses the WHOLE fetch ("refusing to fetch into
# branch ... checked out"), origin/main included. Never silenced: a fetch that
# fails leaves the probe unable to judge, which is exit 2, never 1 and never 0.
probe_step "fetch"
if ! git -C "$CLONE" fetch --quiet --update-head-ok "$SOURCE_REPO" '+refs/heads/*:refs/heads/*' '+refs/remotes/origin/*:refs/remotes/origin/*'; then
  echo "probe: cannot fetch the refs of $SOURCE_REPO into the clone (git's error above) — could not judge, exit 2." >&2
  exit 2
fi
git -C "$CLONE" config user.name "mosaic-blocks probe"
git -C "$CLONE" config user.email "probe@vantageos.invalid"

# RESOLVED base commit — never assumed `main` (a CI runner checking out a
# pull_request has no local `main`, only `origin/main` / a detached HEAD).
probe_step "base commit"
BASE=""
for candidate in main origin/main HEAD; do
  if git -C "$CLONE" rev-parse --verify --quiet "$candidate" >/dev/null; then
    BASE="$(git -C "$CLONE" rev-parse "$candidate")"
    break
  fi
done
if [ -z "$BASE" ]; then
  echo "probe: no base commit resolvable (tried: main, origin/main, HEAD) in the clone." >&2
  echo "probe: refusing to run — a setup failure must never be read as a pass (could not judge, exit 2)." >&2
  exit 2
fi

# This branch's own copy of the guard is the ONE thing legitimately "ours"
# in this probe — every component file below is untouched, real, shipped
# source. Install deps once (mutations never touch package.json) — reused
# by every build below.
git -C "$CLONE" checkout --quiet -b probe-base "$BASE"
probe_step "guard copy"
cp "$REPO_ROOT/scripts/no-hardcoded-words-guard.mjs" "$CLONE/scripts/no-hardcoded-words-guard.mjs"
# The guard imports the shared token reader: it is part of OUR tool, installed with it.
cp "$REPO_ROOT/scripts/source-tokens-shared.mjs" "$CLONE/scripts/source-tokens-shared.mjs"
# ...and the shared component-entry list (NON_COMPONENT_ENTRIES) it reads to list the bundles.
cp "$REPO_ROOT/scripts/docs-counts-shared.mjs" "$CLONE/scripts/docs-counts-shared.mjs"
probe_step "install"
(cd "$CLONE" && pnpm install --frozen-lockfile >"$SCRATCH/install.log" 2>&1) || {
  echo "probe: STEP pnpm-install — \`pnpm@$PNPM_PIN install --frozen-lockfile\` failed in the scratch clone — cannot build anything, refusing to report a pass. Log tail:" >&2
  tail -30 "$SCRATCH/install.log" >&2
  exit 2
}

run_guard() {
  # Re-install the guard on every call: it is never part of any probe
  # commit (it is our own tool under test, not the "foreign material").
  cp "$REPO_ROOT/scripts/no-hardcoded-words-guard.mjs" "$CLONE/scripts/no-hardcoded-words-guard.mjs"
  # The guard imports the shared token reader: it is part of OUR tool, installed with it.
  cp "$REPO_ROOT/scripts/source-tokens-shared.mjs" "$CLONE/scripts/source-tokens-shared.mjs"
  # ...and the shared component-entry list (NON_COMPONENT_ENTRIES) it reads to list the bundles.
  cp "$REPO_ROOT/scripts/docs-counts-shared.mjs" "$CLONE/scripts/docs-counts-shared.mjs"
  (cd "$CLONE" && node scripts/no-hardcoded-words-guard.mjs)
}

build_clone() {
  (cd "$CLONE" && pnpm build >"$BUILD_LOG" 2>&1) || {
    echo "probe: \`pnpm build\` failed in the scratch clone. Log:" >&2
    cat "$BUILD_LOG" >&2
    return 1
  }
}

# ---------------------------------------------------------------------------
# Baseline build — establishes the "no NEW false positive" reference count
# for MUST_PASS #6. Derived from the actual clean tree, never hardcoded.
# ---------------------------------------------------------------------------
log INFO "building clean baseline (this takes ~15-25s)..."
probe_step "baseline build"
if ! build_clone; then
  could_not_judge "pnpm build failed on clean $BASE: no reference count, no bundle to read"
else
  set +e
  baseline_output="$(run_guard 2>&1)"
  set -e
  BASELINE_COUNT="$(echo "$baseline_output" | grep -c '^  - ' || true)"
  log INFO "baseline offender count on clean $BASE: $BASELINE_COUNT (guard is EXPECTED to be red here until the known offenders are fixed by other PRs — that is correct)"
  # Kept for subject_sites below: later sections rebuild dist/ on mutated trees.
  cp "$CLONE/dist/index.cjs" "$SCRATCH/baseline-index.cjs"
fi
probe_step "cases"

# ---------------------------------------------------------------------------
# subject_sites MODE WORD — the ONE predicate deciding whether an injected
# subject is a subject this probe controls. A subject that already exists in
# the material is not: the guard's verdict on it, and every offender count
# derived from the injection, would mix our word with the repository's.
#
# SURFACES, both read: the clone's `src` at $BASE (what the probe mutates) and
# the clean baseline bundle (what the guard reads; JSX text only appears as a
# quoted literal there).
# MODES:
#   literal   — WORD as a whole string literal, in each of the three quote forms
#               a string literal can take ("w", 'w', `w`). For real words, where
#               a bare-substring match would hit identifiers and class names.
#   substring — any occurrence. For `zq*` nonces, which are not words of any
#               language, so any occurrence at all is a collision.
# Prints one `<surface>: <pattern>` line per site found.
# Exit 0 = absent; 1 = present (sites printed); 2 = could not read a surface —
# the caller refuses, it never reads 2 as "absent".
# ---------------------------------------------------------------------------
subject_sites() {
  local mode="$1" word="$2" pattern rc found=1 bundle="$SCRATCH/baseline-index.cjs"
  local -a patterns
  case "$mode" in
    literal) patterns=("\"$word\"" "'$word'" "\`$word\`") ;;
    substring) patterns=("$word") ;;
    *)
      echo "probe: subject_sites — unknown mode '$mode'" >&2
      return 2
      ;;
  esac
  if [ ! -s "$bundle" ]; then
    echo "probe: subject_sites — no baseline bundle at $bundle (baseline build failed?) — cannot prove \"$word\" absent" >&2
    return 2
  fi
  for pattern in "${patterns[@]}"; do
    rc=0
    grep -rlF -- "$pattern" "$CLONE/src" > "$SCRATCH/subject-sites.out" || rc=$?
    if [ "$rc" -eq 0 ]; then
      sed "s|^$CLONE/|src-file |; s|\$|: $pattern|" "$SCRATCH/subject-sites.out"
      found=0
    elif [ "$rc" -ne 1 ]; then
      echo "probe: subject_sites — grep over $CLONE/src failed (exit $rc) — cannot prove \"$word\" absent" >&2
      return 2
    fi
    rc=0
    grep -qF -- "$pattern" "$bundle" || rc=$?
    if [ "$rc" -eq 0 ]; then
      echo "baseline bundle dist/index.cjs: $pattern"
      found=0
    elif [ "$rc" -ne 1 ]; then
      echo "probe: subject_sites — grep over the baseline bundle failed (exit $rc) — cannot prove \"$word\" absent" >&2
      return 2
    fi
  done
  [ "$found" -eq 0 ] && return 1
  return 0
}

# ---------------------------------------------------------------------------
# MUST_BLOCK #1-4 — one real component file per form, one hardcoded literal
# injected into each, on a single branch off $BASE (all four are foreign,
# pre-existing, currently-clean files this guard's author did not write for
# this probe).
# ---------------------------------------------------------------------------
git -C "$CLONE" checkout --quiet -b probe-block-forms "$BASE"

# Form 1 — children:
python3 - "$CLONE/src/components/badge/MosaicBadge.tsx" <<'PYEOF'
import sys
path = sys.argv[1]
with open(path) as f:
    text = f.read()
needle = "      className={cn(badgeVariants({ variant }), className)}\n      {...props}\n    />"
replacement = (
    "      className={cn(badgeVariants({ variant }), className)}\n"
    "      {...props}\n"
    "    >\n"
    "      Coming soon\n"
    "    </span>"
)
if needle not in text:
    raise SystemExit(f"probe: injection anchor not found in {path}")
text = text.replace(needle, replacement)
with open(path, "w") as f:
    f.write(text)
PYEOF

# Form 2 — aria-label
python3 - "$CLONE/src/components/avatar/MosaicAvatar.tsx" <<'PYEOF'
import sys
path = sys.argv[1]
with open(path) as f:
    text = f.read()
needle = '      ref={ref}\n      data-slot="avatar"\n'
replacement = '      ref={ref}\n      data-slot="avatar"\n      aria-label="User avatar"\n'
if needle not in text:
    raise SystemExit(f"probe: injection anchor not found in {path}")
text = text.replace(needle, replacement, 1)
with open(path, "w") as f:
    f.write(text)
PYEOF

# Form 3 — placeholder
python3 - "$CLONE/src/components/input/MosaicInput.tsx" <<'PYEOF'
import sys
path = sys.argv[1]
with open(path) as f:
    text = f.read()
needle = '      ref={ref as React.Ref<HTMLElement>}\n      data-slot="input"\n'
replacement = '      ref={ref as React.Ref<HTMLElement>}\n      data-slot="input"\n      placeholder="Enter value"\n'
if needle not in text:
    raise SystemExit(f"probe: injection anchor not found in {path}")
text = text.replace(needle, replacement, 1)
with open(path, "w") as f:
    f.write(text)
PYEOF

# Form 4 — concatenation (template literal)
python3 - "$CLONE/src/components/integrations-badge/MosaicIntegrationsBadge.tsx" <<'PYEOF'
import sys
path = sys.argv[1]
with open(path) as f:
    text = f.read()
needle = '        rel={target === "_blank" ? "noopener noreferrer" : undefined}\n        className={cn(badgeClass, hoverClass, className)}\n'
replacement = (
    '        rel={target === "_blank" ? "noopener noreferrer" : undefined}\n'
    '        title={`Remove ${label}`}\n'
    '        className={cn(badgeClass, hoverClass, className)}\n'
)
if needle not in text:
    raise SystemExit(f"probe: injection anchor not found in {path}")
text = text.replace(needle, replacement, 1)
with open(path, "w") as f:
    f.write(text)
PYEOF

# Assert every mutation LANDED before trusting anything.
declare -A LAND_CHECKS=(
  ["$CLONE/src/components/badge/MosaicBadge.tsx"]="Coming soon"
  ["$CLONE/src/components/avatar/MosaicAvatar.tsx"]="aria-label=\"User avatar\""
  ["$CLONE/src/components/input/MosaicInput.tsx"]="placeholder=\"Enter value\""
  ["$CLONE/src/components/integrations-badge/MosaicIntegrationsBadge.tsx"]="Remove \${label}"
)
LANDING_OK=true
for file in "${!LAND_CHECKS[@]}"; do
  anchor="${LAND_CHECKS[$file]}"
  if ! grep -qF -- "$anchor" "$file"; then
    SETUP_FAILURES+=("MUST_BLOCK injection did NOT land in $file (anchor \"$anchor\" absent) — probe invalid")
    LANDING_OK=false
  fi
done

if [ "$LANDING_OK" = true ]; then
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: inject one hardcoded-word form per real component (children/aria-label/placeholder/concatenation)")
  log INFO "building form-injection tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_BLOCK forms build — pnpm build failed on the mutated tree")
  else
    set +e
    output="$(run_guard 2>&1)"
    status=$?
    set -e
    # The guard reports `dist/index.cjs:<line>` — NOT a source file name (see
    # its own header comment on why file attribution was deliberately
    # dropped) — so each case is checked by the offending SNIPPET text only.
    FORM_CHECKS=(
      "children: (MosaicBadge \"Coming soon\")|Coming soon"
      "aria-label (MosaicAvatar \"User avatar\")|User avatar"
      "placeholder (MosaicInput \"Enter value\")|Enter value"
      "concatenation (MosaicIntegrationsBadge \"Remove \")|Remove "
    )
    for case_desc in "${FORM_CHECKS[@]}"; do
      IFS='|' read -r label snippet_pattern <<< "$case_desc"
      MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
      if [ "$status" -ne 0 ] && echo "$output" | grep -qF "$snippet_pattern"; then
        MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
        log MUST_BLOCK "PASS — $label — guard named \"$snippet_pattern\""
      else
        FAILURES+=("MUST_BLOCK $label — guard exited $status or did not name \"$snippet_pattern\"")
        log MUST_BLOCK "FAIL — $label — exit=$status"
      fi
    done
    # Extra rigor: the offender COUNT must have grown by exactly one line per
    # injected form that is genuinely NEW — not just "some" new entries, which
    # could mask a form silently failing to be counted at all.
    #
    # The delta is DERIVED, never typed. A hardcoded "+ 4" silently assumed
    # every injected value was absent from BASELINE; the moment one of them is
    # a baselined value (`Remove ` is, today), that injection GROWS an existing
    # row instead of opening a new one, the true delta is 3, and the probe
    # failed while the guard behaved perfectly. Ask BASELINE which of the
    # injected values it already declares.
    if [ -n "$BASELINE_COUNT" ]; then
      form_count="$(echo "$output" | grep -c '^  - ' || true)"
      new_forms=0
      for case_desc in "${FORM_CHECKS[@]}"; do
        IFS='|' read -r _label snippet_pattern <<< "$case_desc"
        set +e
        PROBE_SNIPPET="$snippet_pattern" python3 - "$REPO_ROOT/scripts/no-hardcoded-words-guard.mjs" <<'BASELINEQ'
import os
import re
import sys
with open(sys.argv[1]) as f:
    text = f.read()
# UNPARSEABLE and EMPTY are different answers, and conflating them was a bug of
# mine: an empty BASELINE is a COMPLETE, VALID answer to "does BASELINE declare
# this value?" — no, it declares nothing, so every injected form is new. Only a
# MISSING array literal means the question could not be read at all; that one
# still refuses loudly.
if not re.search(r'^const BASELINE = \[', text, re.M):
    # EXIT 2 = REFUSES TO ANSWER, and it must be DISTINGUISHABLE from exit 1
    # ("not a member"). Both were exit 1 for one revision of this block: an
    # unreadable BASELINE would then have been silently counted as "not a
    # member" for every form — a fail-OPEN in the probe that exists to prove a
    # guard fails closed. The caller treats 2 as fatal.
    sys.stderr.write("probe: cannot find the BASELINE array literal in the guard source — the question could not be read at all. Refusing.\n")
    sys.exit(2)
rows = [m[0] for m in re.findall(r'value:\s*"((?:[^"\\]|\\.)*)"\s*,\s*\n\s*maxCount:\s*(\d+)\s*,', text)]
sys.exit(0 if os.environ["PROBE_SNIPPET"] in rows else 1)
BASELINEQ
        membership=$?
        set -e
        if [ "$membership" -eq 2 ]; then
          echo "probe: BASELINE membership query REFUSED for \"$snippet_pattern\" — refusing to guess the expected offender delta." >&2
          exit 2
        elif [ "$membership" -eq 1 ]; then
          new_forms=$((new_forms + 1))
        fi
      done
      echo "[INFO] derived expected offender delta: $new_forms of ${#FORM_CHECKS[@]} injected forms are absent from BASELINE (the rest GROW an existing row)"
      expected=$((BASELINE_COUNT + new_forms))
      if [ "$form_count" -ne "$expected" ]; then
        FAILURES+=("MUST_BLOCK forms — offender count is $form_count, expected exactly $expected (baseline $BASELINE_COUNT + $new_forms injected forms absent from BASELINE)")
      fi
    fi
  fi
else
  MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 4))
fi

# ---------------------------------------------------------------------------
# PASS C — rendered-child POSITION (task k1754vz2awga7e6yt49n1mn5nh8c58p6).
#
# Census of the forms a string can take as a rendered child, derived from the
# value grammar `findRenderedChildLiterals` documents (one mutation per form,
# each on a foreign, currently-clean component, each a single all-lowercase
# token that PASS A alone waves through as a "utility token"):
#   C1 direct literal child          MosaicCallout   <p>zqdirect</p>
#   C2 array element (text + expr)   MosaicCounter   {display} zqarray
#   C3 ternary operand inside array  MosaicCallout   {children ? ... : "zqternary"}
#   C4 `??` operand, non-array value MosaicCardTitle {props.children ?? "zqfallback"}
#   C5 template-literal child        MosaicCard      {`${props.id} zqtemplate`}
# MUST_PASS near-misses (same position, not rendered): an array operand
# (`["zqkey"].map`), an equality operand (`=== "zqeq"`), an optional-chain
# index access (`?.["zqidx"]`), a regular expression tested in a condition
# (`/"zqre"/.test(..) ? 1 : 2`: the regex is never rendered, the ?: renders
# numbers; moved here from MUST_REFUSE once regex literals are masked) —
# together they must add ZERO offenders.
# ---------------------------------------------------------------------------
git -C "$CLONE" checkout --quiet -B probe-pass-c-block "$BASE"
PASS_C_FORMS=(
  "C1 direct literal child|zqdirect|src/components/callout/MosaicCallout.tsx"
  "C2 array element|zqarray|src/components/counter/MosaicCounter.tsx"
  "C3 ternary operand inside array|zqternary|src/components/callout/MosaicCallout.tsx"
  "C4 nullish operand, non-array value|zqfallback|src/components/card/MosaicCard.tsx"
  "C5 template-literal child|zqtemplate|src/components/card/MosaicCard.tsx"
)
# The expected offender count below is BASELINE + one per form: it holds only
# if no nonce already exists in the material. Proven here, before injection,
# by the shared predicate — a collision makes the section invalid, named.
PASS_C_SUBJECTS_OK=true
for case_desc in "${PASS_C_FORMS[@]}"; do
  IFS='|' read -r _label word _rel <<< "$case_desc"
  rc=0
  sites="$(subject_sites substring "$word")" || rc=$?
  if [ "$rc" -eq 1 ]; then
    SETUP_FAILURES+=("MUST_BLOCK PASS C — nonce \"$word\" ALREADY exists in the material ($(echo "$sites" | paste -sd ';' -)) — not a subject this probe controls — probe invalid")
    PASS_C_SUBJECTS_OK=false
  elif [ "$rc" -ne 0 ]; then
    SETUP_FAILURES+=("MUST_BLOCK PASS C — could not prove nonce \"$word\" absent (subject_sites exit $rc) — probe invalid")
    PASS_C_SUBJECTS_OK=false
  fi
done
python3 - "$CLONE" <<'PASSCEOF'
import sys
root = sys.argv[1]
def mutate(rel, needle, replacement):
    path = f"{root}/{rel}"
    with open(path) as f:
        text = f.read()
    if text.count(needle) != 1:
        raise SystemExit(f"probe: injection anchor not found exactly once in {path}")
    with open(path, "w") as f:
        f.write(text.replace(needle, replacement))
mutate("src/components/callout/MosaicCallout.tsx",
       '<p className="font-medium">{title}</p>',
       '<p className="font-medium">zqdirect</p>')
mutate("src/components/callout/MosaicCallout.tsx",
       '{children ? <div className="text-muted-foreground">{children}</div> : null}',
       '{children ? <div className="text-muted-foreground">{children}</div> : "zqternary"}')
mutate("src/components/counter/MosaicCounter.tsx",
       "      {display}\n    </span>",
       "      {display} zqarray\n    </span>")
mutate("src/components/card/MosaicCard.tsx",
       '      className={cn("text-lg font-semibold leading-none tracking-tight", className)}\n      {...props}\n    />',
       '      className={cn("text-lg font-semibold leading-none tracking-tight", className)}\n      {...props}\n    >\n      {props.children ?? "zqfallback"}\n    </Tag>')
mutate("src/components/card/MosaicCard.tsx",
       '        "bg-card text-card-foreground rounded-xl border border-border shadow-sm",\n        className,\n      )}\n      {...props}\n    />',
       '        "bg-card text-card-foreground rounded-xl border border-border shadow-sm",\n        className,\n      )}\n      {...props}\n    >\n      {`${props.id} zqtemplate`}\n    </div>')
PASSCEOF
PASS_C_LANDED=true
for case_desc in "${PASS_C_FORMS[@]}"; do
  IFS='|' read -r _label word rel <<< "$case_desc"
  if ! grep -qF -- "$word" "$CLONE/$rel"; then
    SETUP_FAILURES+=("MUST_BLOCK PASS C injection \"$word\" did NOT land in $rel — probe invalid")
    PASS_C_LANDED=false
  fi
done
if [ "$PASS_C_LANDED" = true ] && [ "$PASS_C_SUBJECTS_OK" = true ] && [ -n "$BASELINE_COUNT" ]; then
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: one lowercase rendered-child form per foreign component (PASS C)")
  log INFO "building PASS C block tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_BLOCK PASS C build — pnpm build failed on the mutated tree")
    MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + ${#PASS_C_FORMS[@]}))
  else
    for case_desc in "${PASS_C_FORMS[@]}"; do
      IFS='|' read -r _label word _rel <<< "$case_desc"
      if ! grep -qF -- "$word" "$CLONE/dist/index.cjs"; then
        SETUP_FAILURES+=("MUST_BLOCK PASS C \"$word\" never reached dist/index.cjs — probe invalid")
      fi
    done
    set +e
    output="$(run_guard 2>&1)"
    status=$?
    set -e
    for case_desc in "${PASS_C_FORMS[@]}"; do
      IFS='|' read -r label word _rel <<< "$case_desc"
      MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
      # The offender line names the value; the reason line under it names the pass.
      if [ "$status" -eq 1 ] && echo "$output" | grep -A1 -F -- "$word" | grep -qF "rendered JSX child"; then
        MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
        log MUST_BLOCK "PASS — PASS C $label — guard named \"$word\" as a rendered JSX child"
      else
        FAILURES+=("MUST_BLOCK PASS C $label — guard exited $status or did not name \"$word\" as a rendered JSX child")
        log MUST_BLOCK "FAIL — PASS C $label — exit=$status"
      fi
    done
    pass_c_count="$(echo "$output" | grep -c '^  - ' || true)"
    expected=$((BASELINE_COUNT + ${#PASS_C_FORMS[@]}))
    if [ "$pass_c_count" -ne "$expected" ]; then
      FAILURES+=("MUST_BLOCK PASS C — offender count is $pass_c_count, expected exactly $expected (baseline $BASELINE_COUNT + ${#PASS_C_FORMS[@]} forms)")
    fi
  fi
else
  MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + ${#PASS_C_FORMS[@]}))
fi

git -C "$CLONE" checkout --quiet -B probe-pass-c-pass "$BASE"
python3 - "$CLONE" <<'PASSCEOF'
import sys
root = sys.argv[1]
path = f"{root}/src/components/card/MosaicCard.tsx"
with open(path) as f:
    text = f.read()
needle = '      className={cn("flex flex-col gap-1.5 p-6", className)}\n      {...props}\n    />'
replacement = (
    '      className={cn("flex flex-col gap-1.5 p-6", className)}\n'
    '      {...props}\n'
    '    >\n'
    '      {["zqkey"].map((k) => (\n'
    '        <span key={k} />\n'
    '      ))}\n'
    '      {props.id === "zqeq" ? null : null}\n'
    '      {/"zqre"/.test(String(props.id)) ? 1 : 2}\n'
    '      {(props.style as Record<string, string> | undefined)?.["zqidx"]}\n'
    '    </div>'
)
if text.count(needle) != 1:
    raise SystemExit(f"probe: injection anchor not found exactly once in {path}")
with open(path, "w") as f:
    f.write(text.replace(needle, replacement))
PASSCEOF
MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 1))
if ! grep -qF 'zqidx' "$CLONE/src/components/card/MosaicCard.tsx"; then
  SETUP_FAILURES+=("MUST_PASS PASS C near-miss injection did NOT land — probe invalid")
elif [ -z "$BASELINE_COUNT" ]; then
  SETUP_FAILURES+=("MUST_PASS PASS C near-miss — no baseline count to compare against")
else
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: rendered-child near-misses (array operand, equality operand, index access)")
  log INFO "building PASS C near-miss tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_PASS PASS C near-miss build — pnpm build failed")
  else
    NEAR_MISS_LANDED=true
    for word in zqkey zqeq zqidx zqre; do
      if ! grep -qF -- "\"$word\"" "$CLONE/dist/index.cjs"; then
        SETUP_FAILURES+=("MUST_PASS PASS C near-miss \"$word\" never reached the bundle — probe invalid")
        NEAR_MISS_LANDED=false
      fi
    done
    set +e
    output="$(run_guard 2>&1)"
    set -e
    near_count="$(echo "$output" | grep -c '^  - ' || true)"
    if [ "$NEAR_MISS_LANDED" = true ] && [ "$near_count" -eq "$BASELINE_COUNT" ] && ! echo "$output" | grep -qE 'zqkey|zqeq|zqidx'; then
      MUST_PASS_PASS=$((MUST_PASS_PASS + 1))
      log MUST_PASS "PASS — PASS C near-misses (array operand, equality operand, ?.[] index) added ZERO offenders (baseline $BASELINE_COUNT, now $near_count)"
    else
      FAILURES+=("MUST_PASS PASS C near-miss — offender count $near_count vs baseline $BASELINE_COUNT, or a near-miss was named — output: $output")
      log MUST_PASS "FAIL — PASS C near-miss — count $near_count vs $BASELINE_COUNT"
    fi
  fi
fi

# ---------------------------------------------------------------------------
# KEY-SET words after the rendered-child check (task k172f4bbavm7jzdqsp73709s518gzh3q).
#
# The guard exempts the W3C UI Events KeyboardEvent.key values (Delete, Home,
# End, Enter, Tab, ...). That exemption is content-based; the rendered-child
# POSITION is the stronger signal and must be judged FIRST: a key-set word
# rendered as a JSX child is user-facing text whatever it is spelt like.
# Census of the exemption's call sites, derived from the guard source:
#   `KEYBOARD_EVENT_KEY_VALUES.has(` in scripts/no-hardcoded-words-guard.mjs
#   -> the `.key ===` comparison, the `[`/`,` array-membership position and the
#   `case` label of a switch on `.key`. The rendered-child shape it can collide
#   with is the `,` array-position one (`children: [display, "Delete"]`).
# MUST_BLOCK (five key-set words, three foreign components, each rendered as a
# JSX child): Delete (MosaicCounter), Home + End (MosaicCallout), Tab + Enter
# (MosaicCard title / body).
# MUST_PASS (same words, NOT rendered): a Set([...]) membership list, a
# `.key ===` comparison and a `switch (event.key) { case ...: }` label, in a
# seeded component; they must add ZERO offenders.
# ---------------------------------------------------------------------------
git -C "$CLONE" checkout --quiet -B probe-keyset-block "$BASE"
python3 - "$CLONE" <<'KEYSETEOF'
import sys
root = sys.argv[1]
def mutate(rel, needle, replacement):
    path = f"{root}/{rel}"
    with open(path) as f:
        text = f.read()
    if text.count(needle) != 1:
        raise SystemExit(f"probe: injection anchor not found exactly once in {path}")
    with open(path, "w") as f:
        f.write(text.replace(needle, replacement))
mutate("src/components/counter/MosaicCounter.tsx",
       "      {display}\n    </span>",
       "      {display}Delete\n    </span>")
mutate("src/components/callout/MosaicCallout.tsx",
       '<p className="font-medium">{title}</p>',
       '<p className="font-medium">{title}Home</p>')
mutate("src/components/callout/MosaicCallout.tsx",
       '{children ? <div className="text-muted-foreground">{children}</div> : null}',
       '{children ? <div className="text-muted-foreground">{children}End</div> : null}')
mutate("src/components/card/MosaicCard.tsx",
       '      className={cn("text-lg font-semibold leading-none tracking-tight", className)}\n      {...props}\n    />',
       '      className={cn("text-lg font-semibold leading-none tracking-tight", className)}\n      {...props}\n    >\n      {props.id}Tab\n    </Tag>')
mutate("src/components/card/MosaicCard.tsx",
       '        "bg-card text-card-foreground rounded-xl border border-border shadow-sm",\n        className,\n      )}\n      {...props}\n    />',
       '        "bg-card text-card-foreground rounded-xl border border-border shadow-sm",\n        className,\n      )}\n      {...props}\n    >\n      {props.id}Enter\n    </div>')
KEYSETEOF
KEYSET_FORMS=(
  "K1 Delete after an expression|Delete|src/components/counter/MosaicCounter.tsx|{display}Delete|display,\"Delete\"]"
  "K2 Home after an expression|Home|src/components/callout/MosaicCallout.tsx|{title}Home|title,\"Home\"]"
  "K3 End after an expression|End|src/components/callout/MosaicCallout.tsx|{children}End|children,\"End\"]"
  "K4 Tab after an expression|Tab|src/components/card/MosaicCard.tsx|{props.id}Tab|props.id,\"Tab\"]"
  "K5 Enter after an expression|Enter|src/components/card/MosaicCard.tsx|{props.id}Enter|props.id,\"Enter\"]"
)
KEYSET_LANDED=true
for case_desc in "${KEYSET_FORMS[@]}"; do
  IFS='|' read -r _label _word rel anchor _token <<< "$case_desc"
  if ! grep -qF -- "$anchor" "$CLONE/$rel"; then
    SETUP_FAILURES+=("MUST_BLOCK key-set injection \"$anchor\" did NOT land in $rel — probe invalid")
    KEYSET_LANDED=false
  fi
done
if [ "$KEYSET_LANDED" = true ] && [ -n "$BASELINE_COUNT" ]; then
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: key-set words rendered as JSX children (foreign components)")
  log INFO "building key-set block tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_BLOCK key-set build — pnpm build failed on the mutated tree")
    MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + ${#KEYSET_FORMS[@]}))
  else
    set +e
    output="$(run_guard 2>&1)"
    status=$?
    set -e
    for case_desc in "${KEYSET_FORMS[@]}"; do
      IFS='|' read -r label word _rel _anchor token <<< "$case_desc"
      MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
      # esbuild prints the array across lines; landing is asserted on the
      # whitespace-stripped bundle: `<expr>,"<word>"]`.
      if ! tr -d ' \n' < "$CLONE/dist/index.cjs" | grep -qF -- "$token"; then
        SETUP_FAILURES+=("MUST_BLOCK key-set \"$word\" never reached dist/index.cjs as an array child — probe invalid")
      elif [ "$status" -eq 1 ] && echo "$output" | grep -A1 -E -- "^  - .*\"$word\"" | grep -qF "rendered JSX child"; then
        MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
        log MUST_BLOCK "PASS — key-set $label — guard named \"$word\" as a rendered JSX child"
      else
        FAILURES+=("MUST_BLOCK key-set $label — guard exited $status or did not name \"$word\" as a rendered JSX child")
        log MUST_BLOCK "FAIL — key-set $label — exit=$status"
      fi
    done
    keyset_count="$(echo "$output" | grep -c '^  - ' || true)"
    expected=$((BASELINE_COUNT + ${#KEYSET_FORMS[@]}))
    if [ "$keyset_count" -ne "$expected" ]; then
      FAILURES+=("MUST_BLOCK key-set — offender count is $keyset_count, expected exactly $expected (baseline $BASELINE_COUNT + ${#KEYSET_FORMS[@]} forms)")
    fi
  fi
else
  MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + ${#KEYSET_FORMS[@]}))
fi

git -C "$CLONE" checkout --quiet -B probe-keyset-pass "$BASE"
mkdir -p "$CLONE/src/components/probe-keyset-seed"
cat > "$CLONE/src/components/probe-keyset-seed/MosaicProbeKeysetSeed.tsx" <<'SEEDEOF'
import * as React from "react";

const probeKeysetMembership = new Set(["ArrowUp", "Home", "End"]);

function probeKeysetHandler(event: React.KeyboardEvent): number {
  if (event.key === "Enter") return 1;
  switch (event.key) {
    case "Tab":
      return 2;
    default:
      return probeKeysetMembership.has(event.key) ? 3 : 0;
  }
}

export const MosaicProbeKeysetSeed = React.forwardRef<HTMLSpanElement>((_props, ref) => (
  <span ref={ref} tabIndex={0} onKeyDown={(event) => probeKeysetHandler(event)} />
));
MosaicProbeKeysetSeed.displayName = "MosaicProbeKeysetSeed";
SEEDEOF
printf '\nexport { MosaicProbeKeysetSeed } from "./components/probe-keyset-seed/MosaicProbeKeysetSeed";\n' >> "$CLONE/src/index.ts"
MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 1))
if ! grep -qF 'new Set(["ArrowUp", "Home", "End"])' "$CLONE/src/components/probe-keyset-seed/MosaicProbeKeysetSeed.tsx"; then
  SETUP_FAILURES+=("MUST_PASS key-set non-rendered — seeded fixture did NOT land — probe invalid")
elif [ -z "$BASELINE_COUNT" ]; then
  SETUP_FAILURES+=("MUST_PASS key-set non-rendered — no baseline count to compare against")
else
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: key-set words in membership / comparison / switch-case positions")
  log INFO "building key-set non-rendered tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_PASS key-set non-rendered build — pnpm build failed")
  elif ! grep -F 'probeKeysetMembership = ' "$CLONE/dist/index.cjs" | grep -qF '["ArrowUp", "Home", "End"]' \
    || ! grep -A8 -F 'function probeKeysetHandler' "$CLONE/dist/index.cjs" | grep -qF 'event.key === "Enter"' \
    || ! grep -A8 -F 'function probeKeysetHandler' "$CLONE/dist/index.cjs" | grep -qF 'case "Tab":'; then
    SETUP_FAILURES+=("MUST_PASS key-set non-rendered — membership / comparison / switch-case never reached the bundle in those forms — probe invalid")
  else
    set +e
    output="$(run_guard 2>&1)"
    set -e
    keyset_pass_count="$(echo "$output" | grep -c '^  - ' || true)"
    if [ "$keyset_pass_count" -eq "$BASELINE_COUNT" ]; then
      MUST_PASS_PASS=$((MUST_PASS_PASS + 1))
      log MUST_PASS "PASS — key-set words in Set membership, .key === and switch-case positions added ZERO offenders (baseline $BASELINE_COUNT, now $keyset_pass_count)"
    else
      FAILURES+=("MUST_PASS key-set non-rendered — offender count $keyset_pass_count vs baseline $BASELINE_COUNT — output: $output")
      log MUST_PASS "FAIL — key-set non-rendered — count $keyset_pass_count vs $BASELINE_COUNT"
    fi
  fi
fi

# ---------------------------------------------------------------------------
# PASS C — MEMBER FORMS after an array literal in a children position
# (review REVISE on PR #187: `["save", "draft"].join(" ")` passed, because the
# scanner dropped the literals of ANY array followed by `.`, `[` or `(`).
#
# DOMAIN, derived (not remembered): the forms that can follow an array literal
# are the members of Array.prototype (ECMA-262 §23.1.3) and Object.prototype
# reachable through it, plus index access and a call. The guard derives that
# set at runtime from `Object.getOwnPropertyNames`; this probe injects ONE real
# word per RENDERED member family into FOREIGN components (MosaicCallout,
# MosaicCounter), none of them the nonce `zq*` shape, and asserts each lands in
# the bundle before reading the verdict.
# ---------------------------------------------------------------------------
git -C "$CLONE" checkout --quiet --force -B probe-pass-c-members "$BASE"
MEMBER_FORMS=(
  'M1 join|share print|["share", "print"].join(" ")'
  'M2 index access|archive|["archive"][0]'
  'M3 at|restore|["restore"].at(0)'
  'M4 find|export|["export"].find(Boolean)'
  'M5 filter|attach|["attach"].filter(Boolean)'
  'M6 toString|upload|["upload"].toString()'
  'M7 reduce|download|["download"].reduce((a, b) => a + b)'
  'M8 slice|refresh|["refresh"].slice(0)'
  'M9 pop|retry|["retry"].pop()'
  'M10 optional join|discard|["discard"]?.join(" ")'
  'M11 concat|publish|["publish"].concat()'
  'M12 nested flat|print|[["print"]].flat()'
  'M13 map identity (element flows to the result)|suspend|["suspend"].map((w) => w)'
  'M14 spread element inside an array operand|clone relabel|[...["clone", "relabel"]].join(" ")'
  'M15 Array.of call arguments|reassign cascade|Array.of("reassign", "cascade").join(" ")'
  'M16 String() call argument|snooze|String("snooze")'
  'M17 concat of an array argument onto an empty array|forward|([] as string[]).concat(["forward"])'
  'M18 nested array flattened|bookmark|[["bookmark"]].flat()'
  'M19 bare spread element in a children array|mute|[...["mute"]]'
  'M20 Array.from call argument|unmute|Array.from(["unmute"]).join(" ")'
  'M21 conditional inside a spread|pinned|[...(true ? ["pinned"] : [])].join(" ")'
  'M22 template interpolation holding a conditional|starred|`${true ? "starred" : ""}`'
)
# The words above are PREFERENCES, not subjects. A typed word is absent from
# the material only until a source file adopts it (`"print"` was adopted by a
# layout union and silently invalidated all 22 forms). The subject of each slot
# is DERIVED here, at run time, against the material this run mutates:
#   - the preferred word is kept when subject_sites (literal mode) proves it
#     absent from src AND from the baseline bundle, and no earlier slot took it
#     (every slot carries a DISTINCT word, so the expected offender count below
#     is one per word whatever the guard's per-value grouping);
#   - otherwise the first MEMBER_RESERVE word passing the same two tests;
#   - a slot for which no candidate passes REFUSES the probe, naming the slot and
#     every candidate with the site that rejected it. Never a silent skip.
# The literal in each expression is rewritten to the derived word, and the
# landing grep further down asserts the rewritten word reached the bundle.
MEMBER_RESERVE=(assemble calibrate dismantle encrypt fumigate harvest inflate juggle knead laminate moisten neutralize oxidize pressurize quarantine rehearse sterilize triangulate unionize vaccinate winnow xerox yodel zonate)
declare -A MEMBER_TAKEN=()
MEMBER_DERIVED=()
MEMBER_DERIVATION_FAILED=()
for case_desc in "${MEMBER_FORMS[@]}"; do
  IFS='|' read -r label words expr <<< "$case_desc"
  picked=()
  for w in $words; do
    tried=()
    chosen=""
    for cand in "$w" "${MEMBER_RESERVE[@]}"; do
      if [ -n "${MEMBER_TAKEN[$cand]:-}" ]; then
        tried+=("$cand (taken by ${MEMBER_TAKEN[$cand]})")
        continue
      fi
      rc=0
      sites="$(subject_sites literal "$cand")" || rc=$?
      if [ "$rc" -eq 0 ]; then
        chosen="$cand"
        break
      elif [ "$rc" -eq 1 ]; then
        tried+=("$cand ($(echo "$sites" | paste -sd ';' -))")
      else
        echo "probe: STEP member-word derivation — could not read the material for \"$cand\" (subject_sites exit $rc); refusing to run." >&2
        exit 2
      fi
    done
    if [ -z "$chosen" ]; then
      MEMBER_DERIVATION_FAILED+=("$label slot \"$w\": every candidate rejected — $(printf '%s, ' "${tried[@]}")")
      continue
    fi
    MEMBER_TAKEN[$chosen]="$label"
    picked+=("$chosen")
    if [ "$chosen" != "$w" ]; then
      log INFO "member forms $label: preferred \"$w\" rejected — $(printf '%s, ' "${tried[@]}")derived \"$chosen\""
      expr="${expr//\"$w\"/\"$chosen\"}"
    fi
  done
  MEMBER_DERIVED+=("$label|${picked[*]}|$expr")
done
if [ "${#MEMBER_DERIVATION_FAILED[@]}" -gt 0 ]; then
  for f in "${MEMBER_DERIVATION_FAILED[@]}"; do
    echo "probe: STEP member-word derivation — $f" >&2
  done
  echo "probe: refusing to run — a probe whose subject it does not control proves nothing." >&2
  exit 2
fi
MEMBER_FORMS=("${MEMBER_DERIVED[@]}")
MEMBER_WORDS=()
for case_desc in "${MEMBER_FORMS[@]}"; do
  IFS='|' read -r _label words _expr <<< "$case_desc"
  for w in $words; do MEMBER_WORDS+=("$w"); done
done
MEMBER_FORMS_FILE="$SCRATCH/member-forms.txt"
printf '%s\n' "${MEMBER_FORMS[@]}" > "$MEMBER_FORMS_FILE"
# Belt, independent of the derivation above: every subject about to be
# injected is re-proven absent by the same predicate. If the derivation is
# ever bypassed, this names the collision and invalidates the section.
MEMBER_SETUP_OK=true
for w in "${MEMBER_WORDS[@]}"; do
  rc=0
  sites="$(subject_sites literal "$w")" || rc=$?
  if [ "$rc" -eq 1 ]; then
    SETUP_FAILURES+=("MUST_BLOCK member forms — \"$w\" ALREADY exists in the material ($(echo "$sites" | paste -sd ';' -)) — not a subject this probe controls — probe invalid")
    MEMBER_SETUP_OK=false
  elif [ "$rc" -ne 0 ]; then
    SETUP_FAILURES+=("MUST_BLOCK member forms — could not prove \"$w\" absent (subject_sites exit $rc) — probe invalid")
    MEMBER_SETUP_OK=false
  fi
done
python3 - "$CLONE" "$MEMBER_FORMS_FILE" <<'MEMBEREOF'
import sys
root, forms_file = sys.argv[1], sys.argv[2]
exprs = []
with open(forms_file) as f:
    for line in f:
        line = line.rstrip("\n")
        if line:
            exprs.append(line.split("|", 2)[2])
def mutate(rel, needle, replacement):
    path = f"{root}/{rel}"
    with open(path) as f:
        text = f.read()
    if text.count(needle) != 1:
        raise SystemExit(f"probe: injection anchor not found exactly once in {path}")
    with open(path, "w") as f:
        f.write(text.replace(needle, replacement))
half = (len(exprs) + 1) // 2
mutate("src/components/callout/MosaicCallout.tsx",
       '<p className="font-medium">{title}</p>',
       '<p className="font-medium">{title}' + "".join("{" + e + "}" for e in exprs[:half]) + "</p>")
mutate("src/components/counter/MosaicCounter.tsx",
       "      {display}\n    </span>",
       "      {display}" + "".join("{" + e + "}" for e in exprs[half:]) + "\n    </span>")
MEMBEREOF
if [ "$MEMBER_SETUP_OK" = true ] && [ -n "$BASELINE_COUNT" ]; then
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: one real word per rendered Array.prototype member form (PASS C)")
  log INFO "building PASS C member-forms tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_BLOCK member forms build — pnpm build failed on the mutated tree")
    MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + ${#MEMBER_FORMS[@]}))
  else
    for w in "${MEMBER_WORDS[@]}"; do
      if ! grep -qF -- "\"$w\"" "$CLONE/dist/index.cjs"; then
        SETUP_FAILURES+=("MUST_BLOCK member forms \"$w\" never reached dist/index.cjs — probe invalid")
      fi
    done
    set +e
    output="$(run_guard 2>&1)"
    status=$?
    set -e
    for case_desc in "${MEMBER_FORMS[@]}"; do
      IFS='|' read -r label words _expr <<< "$case_desc"
      MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
      all_named=true
      for w in $words; do
        if ! echo "$output" | grep -A1 -F -- "\"$w\"" | grep -qF "rendered JSX child"; then all_named=false; fi
      done
      if [ "$status" -eq 1 ] && [ "$all_named" = true ]; then
        MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
        log MUST_BLOCK "PASS — PASS C member $label — guard named \"$words\" as a rendered JSX child"
      else
        FAILURES+=("MUST_BLOCK PASS C member $label — guard exited $status or did not name \"$words\" as a rendered JSX child")
        log MUST_BLOCK "FAIL — PASS C member $label — exit=$status"
      fi
    done
    member_count="$(echo "$output" | grep -c '^  - ' || true)"
    expected=$((BASELINE_COUNT + ${#MEMBER_WORDS[@]}))
    if [ "$member_count" -ne "$expected" ]; then
      FAILURES+=("MUST_BLOCK PASS C member forms — offender count is $member_count, expected exactly $expected (baseline $BASELINE_COUNT + ${#MEMBER_WORDS[@]} injected words)")
    fi
  fi
else
  MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + ${#MEMBER_FORMS[@]}))
fi

# MUST_PASS: members whose result is provably NOT the element (boolean / number
# / undefined), and a `.map` whose callback uses the element only as the React
# `key`. Together they must add ZERO offenders.
git -C "$CLONE" checkout --quiet --force -B probe-pass-c-members-pass "$BASE"
python3 - "$CLONE" <<'MEMBERPASSEOF'
import sys
root = sys.argv[1]
path = f"{root}/src/components/callout/MosaicCallout.tsx"
needle = '<p className="font-medium">{title}</p>'
repl = ('<p className="font-medium">{title}'
        '{["zqsome"].some(Boolean) ? null : null}'
        '{["zqinc"].includes("zqarg") ? null : null}'
        '{["zqind"].indexOf("zqarg")}'
        '{["zqlen"].length}'
        '{["zqmapk"].map((k, i) => <span key={k} data-i={i} />)}'
        '{[...["zqspread"]].length}'
        '{"zqstrlen".length}'
        '{Array.of("zqarrinc").includes("zqarg") ? null : null}'
        '</p>')
with open(path) as f:
    text = f.read()
if text.count(needle) != 1:
    raise SystemExit(f"probe: injection anchor not found exactly once in {path}")
with open(path, "w") as f:
    f.write(text.replace(needle, repl))
MEMBERPASSEOF
MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 1))
if ! grep -qF 'zqmapk' "$CLONE/src/components/callout/MosaicCallout.tsx"; then
  SETUP_FAILURES+=("MUST_PASS PASS C member near-miss injection did NOT land — probe invalid")
elif [ -z "$BASELINE_COUNT" ]; then
  SETUP_FAILURES+=("MUST_PASS PASS C member near-miss — no baseline count to compare against")
else
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: non-rendering Array.prototype members (PASS C near-miss)")
  log INFO "building PASS C member near-miss tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_PASS PASS C member near-miss build — pnpm build failed")
  else
    MEMBER_NEAR_LANDED=true
    for word in zqsome zqinc zqind zqlen zqmapk zqspread zqstrlen zqarrinc; do
      if ! grep -qF -- "\"$word\"" "$CLONE/dist/index.cjs"; then
        SETUP_FAILURES+=("MUST_PASS PASS C member near-miss \"$word\" never reached the bundle — probe invalid")
        MEMBER_NEAR_LANDED=false
      fi
    done
    set +e
    output="$(run_guard 2>&1)"
    set -e
    near_count="$(echo "$output" | grep -c '^  - ' || true)"
    if [ "$MEMBER_NEAR_LANDED" = true ] && [ "$near_count" -eq "$BASELINE_COUNT" ] && ! echo "$output" | grep -qE 'zqsome|zqinc|zqind|zqlen|zqmapk|zqspread|zqstrlen|zqarrinc'; then
      MUST_PASS_PASS=$((MUST_PASS_PASS + 1))
      log MUST_PASS "PASS — PASS C non-rendering members (some/includes/indexOf/length/key-only map) added ZERO offenders (baseline $BASELINE_COUNT, now $near_count)"
    else
      FAILURES+=("MUST_PASS PASS C member near-miss — offender count $near_count vs baseline $BASELINE_COUNT, or a near-miss was named — output: $output")
      log MUST_PASS "FAIL — PASS C member near-miss — count $near_count vs $BASELINE_COUNT"
    fi
  fi
fi

(cd "$CLONE" && git checkout --quiet "$BASE" -- . && git clean -fdq && git checkout --quiet "$BASE" && git branch -D --quiet probe-block-forms)

# ---------------------------------------------------------------------------
# MUST_PASS — COMMENT FORMS on real component source (task
# k171ya0nn2244kqjvv63fxq5558jjkyy). The guard reads text from PARSED tokens;
# a quote character inside a comment is not a delimiter and must never pair
# with a quote in a string below it.
#
# DOMAIN (derived from ts.SyntaxKind, see the token-reader census further
# down): a comment is SingleLineCommentTrivia (`//`) or MultiLineCommentTrivia
# (`/* */`; a JSDoc `/** */` is one, and is listed separately here because it is
# the third SOURCE spelling a component author writes). One mutation per form.
#
# SITES are derived, never chosen: the first three component files (sorted
# path order, tests and stories excluded) holding a string argument on its own
# line inside a multi-line `cn(` call. esbuild keeps every one of the three
# comment forms in that position (an argument list), so the comment reaches
# the bundle; landing is asserted IN THE BUNDLE, not only in the source.
#
# The comment text opens with a capital letter on purpose: lowercase
# multi-word text matches the utility-class shape, so a guard that read
# comments as text would still pass it, and the case would not discriminate.
# Each mutation inserts, before that string argument: a comment of the form
# carrying an apostrophe and a nonce, then a NEW SINGLE-QUOTED class string
# holding a CSS attribute selector with single quotes (`[&[data-<nonce>='on']]`,
# the shape of the occurrence that opened this task). esbuild prints it
# double-quoted with its inner single quotes kept, so the apostrophe in the
# comment has a quote below it to pair with. A quote-pairing reader forms a
# fake string from the comment into the selector and names it; a token reader
# sees one comment and one utility-class string, and adds no offender.
# ---------------------------------------------------------------------------
COMMENT_FORMS=(
  "line comment //|// The column's width"
  "block comment /* */|/* The user's tab"
  "JSDoc /** */|/** The row's height"
)
mapfile -t COMMENT_SITES < <(python3 - "$CLONE" <<'PYEOF'
import os, re, sys
root = sys.argv[1]
STR_ARG = re.compile(r'^(\s*)"[^"\'\\`]*",\s*$')
OPEN = re.compile(r'\bcn\($')
found = []
for dp, dn, fn in os.walk(os.path.join(root, "src", "components")):
    dn.sort()
    for f in sorted(fn):
        if not f.endswith(".tsx") or ".test." in f or ".stories." in f:
            continue
        p = os.path.join(dp, f)
        lines = open(p).read().split("\n")
        for i, l in enumerate(lines):
            if not STR_ARG.match(l):
                continue
            j = i - 1
            while j >= 0 and (STR_ARG.match(lines[j]) or lines[j].strip().startswith("//")):
                j -= 1
            if j >= 0 and OPEN.search(lines[j].rstrip()):
                found.append((os.path.relpath(p, root), i + 1))
                break
for r, n in sorted(found)[:3]:
    print(f"{r}|{n}")
PYEOF
)
COMMENT_OK=true
if [ "${#COMMENT_SITES[@]}" -ne "${#COMMENT_FORMS[@]}" ]; then
  SETUP_FAILURES+=("MUST_PASS comment forms — derived ${#COMMENT_SITES[@]} \`cn(\` string-argument sites in src/components (need ${#COMMENT_FORMS[@]}) — probe invalid")
  COMMENT_OK=false
fi
# Nonces: derived absent from the material by the shared predicate.
COMMENT_NONCES=()
for i in "${!COMMENT_FORMS[@]}"; do
  [ "$COMMENT_OK" = true ] || break
  nonce=""
  for letter in a b c d e f g h; do
    cand="zqcmt$((i + 1))$letter"
    rc=0
    subject_sites substring "$cand" >/dev/null || rc=$?
    if [ "$rc" -eq 0 ]; then nonce="$cand"; break; fi
    if [ "$rc" -ne 1 ]; then
      SETUP_FAILURES+=("MUST_PASS comment forms — could not prove nonce \"$cand\" absent (subject_sites exit $rc) — probe invalid")
      COMMENT_OK=false
      break
    fi
  done
  if [ -z "$nonce" ] && [ "$COMMENT_OK" = true ]; then
    SETUP_FAILURES+=("MUST_PASS comment forms — slot $((i + 1)): every nonce zqcmt$((i + 1))[a-h] already exists in the material — probe invalid")
    COMMENT_OK=false
  fi
  COMMENT_NONCES+=("$nonce")
done
for i in "${!COMMENT_FORMS[@]}"; do MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 1)); done
if [ "$COMMENT_OK" = true ] && [ -n "$BASELINE_COUNT" ]; then
  git -C "$CLONE" checkout --quiet -b probe-comment-forms "$BASE"
  COMMENT_LANDED=true
  for i in "${!COMMENT_FORMS[@]}"; do
    IFS='|' read -r _label comment_open <<< "${COMMENT_FORMS[$i]}"
    IFS='|' read -r rel lineno <<< "${COMMENT_SITES[$i]}"
    nonce="${COMMENT_NONCES[$i]}"
    case "$comment_open" in
      //*) comment="$comment_open ($nonce)" ;;
      *) comment="$comment_open ($nonce) */" ;;
    esac
    python3 - "$CLONE/$rel" "$lineno" "$comment" "$nonce" <<'PYEOF'
import re, sys
path, lineno, comment, nonce = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4]
lines = open(path).read().split("\n")
indent = re.match(r"^(\s*)", lines[lineno - 1]).group(1)
lines[lineno - 1:lineno - 1] = [indent + comment, indent + "'[&[data-" + nonce + "=\\'on\\']]:opacity-50',"]
open(path, "w").write("\n".join(lines))
PYEOF
    if ! grep -qF -- "$comment" "$CLONE/$rel" || ! grep -qF -- "'[&[data-$nonce=\\'on\\']]:opacity-50'," "$CLONE/$rel"; then
      SETUP_FAILURES+=("MUST_PASS comment form ${COMMENT_FORMS[$i]%%|*} — mutation did NOT land in $rel:$lineno — probe invalid")
      COMMENT_LANDED=false
    else
      log INFO "comment form ${COMMENT_FORMS[$i]%%|*}: injected into $rel before line $lineno (nonce $nonce)"
    fi
  done
  if [ "$COMMENT_LANDED" = true ]; then
    (cd "$CLONE" && git add -A && git commit --quiet -m "probe: one apostrophe comment form per real component, beside a new single-quoted string")
    log INFO "building comment-forms tree (this takes ~15-25s)..."
    if ! build_clone; then
      SETUP_FAILURES+=("MUST_PASS comment forms build — pnpm build failed on the mutated tree")
    else
      # Landing IN THE BUNDLE: the comment line, immediately followed by the
      # selector string printed with its inner single quotes.
      BUNDLE_LANDED=true
      for i in "${!COMMENT_FORMS[@]}"; do
        nonce="${COMMENT_NONCES[$i]}"
        if ! python3 - "$CLONE/dist/index.cjs" "$nonce" <<'PYEOF'
import sys
lines = open(sys.argv[1]).read().split("\n")
nonce = sys.argv[2]
want = '"[&[data-' + nonce + "='on']]:opacity-50\","
hits = [i for i, l in enumerate(lines) if "(" + nonce + ")" in l and i + 1 < len(lines) and lines[i + 1].strip() == want]
sys.exit(0 if len(hits) == 1 else 1)
PYEOF
        then
          SETUP_FAILURES+=("MUST_PASS comment form ${COMMENT_FORMS[$i]%%|*} — the comment and the selector string did not reach dist/index.cjs adjacent (nonce $nonce) — probe invalid")
          BUNDLE_LANDED=false
        fi
      done
      if [ "$BUNDLE_LANDED" = true ]; then
        set +e
        output="$(run_guard 2>&1)"
        status=$?
        set -e
        count="$(echo "$output" | grep -c '^  - ' || true)"
        for i in "${!COMMENT_FORMS[@]}"; do
          label="${COMMENT_FORMS[$i]%%|*}"
          nonce="${COMMENT_NONCES[$i]}"
          if [ "$count" = "$BASELINE_COUNT" ] && [ "$status" -ne 2 ] && ! echo "$output" | grep -qF -- "$nonce"; then
            MUST_PASS_PASS=$((MUST_PASS_PASS + 1))
            log MUST_PASS "PASS — comment form $label with an apostrophe beside a new single-quoted string (${COMMENT_SITES[$i]}) — not named, offender count $count = baseline $BASELINE_COUNT"
          else
            FAILURES+=("MUST_PASS comment form $label — guard exited $status, offender count $count vs baseline $BASELINE_COUNT, or named nonce $nonce — output: $output")
            log MUST_PASS "FAIL — comment form $label — exit=$status count=$count baseline=$BASELINE_COUNT"
          fi
        done
      fi
    fi
  fi
  (cd "$CLONE" && git checkout --quiet "$BASE" -- . && git clean -fdq && git checkout --quiet "$BASE" && git branch -D --quiet probe-comment-forms)
fi

# ---------------------------------------------------------------------------
# MUST_BLOCK #5 — the marker MENTIONED IN PROSE (not anchored at start of
# its own line, immediately before the offending statement) must NOT
# disable the guard. Same class of self-disabling bug the release-artifacts
# probe exists to close (see its own header comment).
#
# SEEDED, not anchored on existing source: this case used to anchor on
# MosaicOrgPanel.tsx's `member: { label: "Member", ... }` role-config object
# literal. PR #101 turned that literal into a host-supplied prop and deleted
# the object entirely — the anchor vanished from `main`, and the probe died
# at setup ("injection anchor not found") even though the case had nothing
# to do with PR #101. A probe anchored on code a fix PR may legitimately
# delete is a landmine timed to detonate at merge. Per
# .claude/rules/guard-formulation-census.md this probe now SEEDS its own
# fixture — content it owns — instead of hunting for material it does not
# control.
#
# NOTE ON POSITION (still true, now proven against a fixture this probe
# authors): a `//` comment placed immediately before a `return (` or a JSX
# attribute/child is STRIPPED ENTIRELY by esbuild's JSX transform and never
# reaches the bundle at all — testing the marker there would be VACUOUS (the
# guard "blocks" only because the comment never existed to test anchoring
# against). A `//` comment interleaved between OBJECT-LITERAL PROPERTIES,
# however, DOES survive unminified esbuild output — that is the shape seeded
# here and in MUST_PASS #7 below, so the anchoring behaviour is actually
# exercised.
# ---------------------------------------------------------------------------
MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
PROSE_MARKER_VALUE="Probeshortlabel"
if grep -rqF "$PROSE_MARKER_VALUE" "$CLONE/src" 2>/dev/null; then
  echo "probe: seeded value \"$PROSE_MARKER_VALUE\" ALREADY exists in the clone's sources — it would not be a subject this probe controls. Refusing to run MUST_BLOCK #5." >&2
  exit 2
fi
git -C "$CLONE" checkout --quiet -b probe-block-prose "$BASE"
mkdir -p "$CLONE/src/components/probe-prose-marker-seed"
cat > "$CLONE/src/components/probe-prose-marker-seed/MosaicProbeProseMarkerSeed.tsx" <<'SEEDEOF'
import * as React from "react";

// Object literal mirroring a real per-role config shape (label + description
// per key) — the comment BETWEEN properties below is the thing under test.
const probeProseMarkerSeedConfig = {
  member: {
    // This mentions allow-hardcoded-word in PROSE only — it does not
    // DECLARE the marker (no colon-delimited reason on its own anchored
    // line), so it must not disable the guard for the literal below.
    label: "Probeshortlabel",
  },
};

export const MosaicProbeProseMarkerSeed = React.forwardRef<HTMLSpanElement>((_props, ref) => (
  <span ref={ref}>{probeProseMarkerSeedConfig.member.label}</span>
));
MosaicProbeProseMarkerSeed.displayName = "MosaicProbeProseMarkerSeed";
SEEDEOF
printf '\nexport { MosaicProbeProseMarkerSeed } from "./components/probe-prose-marker-seed/MosaicProbeProseMarkerSeed";\n' >> "$CLONE/src/index.ts"
if ! grep -qF "This mentions allow-hardcoded-word in PROSE only" "$CLONE/src/components/probe-prose-marker-seed/MosaicProbeProseMarkerSeed.tsx"; then
  SETUP_FAILURES+=("MUST_BLOCK prose-marker — seeded fixture did NOT land — probe invalid")
else
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: prose merely mentions allow-hardcoded-word, does not declare it")
  log INFO "building prose-marker tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_BLOCK prose-marker build — pnpm build failed")
  elif ! grep -qF "$PROSE_MARKER_VALUE" "$CLONE/dist/index.cjs"; then
    SETUP_FAILURES+=("MUST_BLOCK prose-marker — seeded value never reached the bundle — probe invalid")
  else
    set +e
    output="$(run_guard 2>&1)"
    status=$?
    set -e
    if [ "$status" -ne 0 ] && echo "$output" | grep -qF "$PROSE_MARKER_VALUE"; then
      MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
      log MUST_BLOCK "PASS — marker mentioned only in PROSE does not disable the guard — still blocked"
    else
      FAILURES+=("MUST_BLOCK prose-marker — guard exited $status (expected non-zero) or did not name the offender — output: $output")
      log MUST_BLOCK "FAIL — prose-quoted marker DISABLED the guard — exit=$status"
    fi
  fi
fi
(cd "$CLONE" && git checkout --quiet "$BASE" -- . && git clean -fdq && git checkout --quiet "$BASE" && git branch -D --quiet probe-block-prose)

# add_baseline_row is shared by MUST_BLOCK #6/#7/#8 below (all three seed
# their own row rather than reading the real, possibly-empty BASELINE) —
# defined once here so #6 can use it; redefined identically ahead of #7/#8
# for readability at their point of use (harmless — same body).
add_baseline_row() {
  # $1 = guard file to edit, $2 = value, $3 = maxCount
  PROBE_ROW_VALUE="$2" PROBE_ROW_MAX="$3" python3 - "$1" <<'ROWEOF'
import os
import re
import sys
path = sys.argv[1]
value = os.environ["PROBE_ROW_VALUE"]
maxc = os.environ["PROBE_ROW_MAX"]
with open(path) as f:
    text = f.read()
row = (
    '  {\n'
    '    value: "%s",\n'
    '    maxCount: %s,\n'
    '    note: "probe-seeded ratchet subject — restored before merge.",\n'
    '  },\n' % (value, maxc)
)
# Match BOTH shapes of the array opening: `const BASELINE = [` followed by a
# newline (populated) AND the collapsed empty form `const BASELINE = [];` that
# the formatter produces once the last row is removed. Knowing only the
# multi-line form is the same mono-formulation defect this probe exists to
# catch — and it bit here the moment BASELINE reached empty and biome
# reformatted it to `[]`.
new_text, n = re.subn(r'^const BASELINE = \[\];', 'const BASELINE = [\n' + row + '];', text, count=1, flags=re.M)
if n != 1:
    new_text, n = re.subn(r'^const BASELINE = \[\n', 'const BASELINE = [\n' + row, text, count=1, flags=re.M)
if n != 1:
    raise SystemExit("probe: could not find `const BASELINE = [` to seed a row into — probe invalid")
with open(path, "w") as f:
    f.write(new_text)
ROWEOF
}

# ---------------------------------------------------------------------------
# MUST_BLOCK #6 (RATCHET — baseline entry GROWS) — an extra occurrence of a
# BASELINE-declared value, beyond its declared maxCount, must BLOCK, naming
# the growth. This is the ratchet's pawl: a baseline value existing today
# must never be allowed to spread to a NEW site, even though it is not
# itself a "new" string.
#
# SEEDED, not derived from the real BASELINE: this case used to derive its
# subject by reading the first row out of the guard's live BASELINE array.
# That works only while BASELINE is non-empty — the moment the ratchet
# reaches its intended terminal state (BASELINE == [], "this guard is now
# absolute"), there is no row left to grow, and the case can never run
# again. A test whose ability to execute depends on the fix-in-progress
# NEVER finishing is backwards. So, like #7/#8 below, this case now seeds
# its own row AND its own matching occurrence: content this probe owns,
# never ambient state read off the artifact under test.
# ---------------------------------------------------------------------------
MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
GROWN_SEED_VALUE="Probeseededgrowthsubject"
if grep -rqF "$GROWN_SEED_VALUE" "$CLONE/src" 2>/dev/null; then
  echo "probe: seeded value \"$GROWN_SEED_VALUE\" ALREADY exists in the clone's sources — it would not be a subject this probe controls. Refusing to run MUST_BLOCK #6." >&2
  exit 2
fi
git -C "$CLONE" checkout --quiet -b probe-block-grown "$BASE"
mkdir -p "$CLONE/src/components/probe-growth-seed"
cat > "$CLONE/src/components/probe-growth-seed/MosaicProbeGrowthSeed.tsx" <<SEEDEOF
import * as React from "react";

export const MosaicProbeGrowthSeed = React.forwardRef<HTMLSpanElement>((_props, ref) => (
  <span ref={ref}>$GROWN_SEED_VALUE</span>
));
MosaicProbeGrowthSeed.displayName = "MosaicProbeGrowthSeed";
SEEDEOF
printf '\nexport { MosaicProbeGrowthSeed } from "./components/probe-growth-seed/MosaicProbeGrowthSeed";\n' >> "$CLONE/src/index.ts"
# A second, independent site emits the SAME value — this is the site the
# guard's declared maxCount=1 row (seeded below) does NOT account for, i.e.
# the growth.
python3 - "$CLONE/src/components/checkbox/MosaicCheckbox.tsx" <<PYEOF
import sys
path = sys.argv[1]
with open(path) as f:
    text = f.read()
needle = '    <Checkbox.Root\n      ref={ref}\n      data-slot="checkbox"\n'
injected = '      title={"$GROWN_SEED_VALUE"}\n'
replacement = (
    '    <Checkbox.Root\n'
    '      ref={ref}\n'
    '      data-slot="checkbox"\n'
    + injected
)
if needle not in text:
    raise SystemExit(f"probe: injection anchor not found in {path}")
text = text.replace(needle, replacement, 1)
with open(path, "w") as f:
    f.write(text)
PYEOF
if ! grep -qF "title={\"$GROWN_SEED_VALUE\"}" "$CLONE/src/components/checkbox/MosaicCheckbox.tsx"; then
  SETUP_FAILURES+=("MUST_BLOCK ratchet-grown — 2nd-site mutation did NOT land — probe invalid")
else
  cp "$REPO_ROOT/scripts/no-hardcoded-words-guard.mjs" "$CLONE/scripts/no-hardcoded-words-guard.mjs"
  # The guard imports the shared token reader: it is part of OUR tool, installed with it.
  cp "$REPO_ROOT/scripts/source-tokens-shared.mjs" "$CLONE/scripts/source-tokens-shared.mjs"
  # ...and the shared component-entry list (NON_COMPONENT_ENTRIES) it reads to list the bundles.
  cp "$REPO_ROOT/scripts/docs-counts-shared.mjs" "$CLONE/scripts/docs-counts-shared.mjs"
  add_baseline_row "$CLONE/scripts/no-hardcoded-words-guard.mjs" "$GROWN_SEED_VALUE" 1
  if ! grep -qF "value: \"$GROWN_SEED_VALUE\"" "$CLONE/scripts/no-hardcoded-words-guard.mjs"; then
    SETUP_FAILURES+=("MUST_BLOCK ratchet-grown — seeded BASELINE row did NOT land — probe invalid")
  else
    (cd "$CLONE" && git add -A && git commit --quiet -m "probe: seeded BASELINE row (maxCount=1) plus a 2nd site of the same value — must grow-block")
    log INFO "building ratchet-grown tree (this takes ~15-25s)..."
    if ! build_clone; then
      SETUP_FAILURES+=("MUST_BLOCK ratchet-grown build — pnpm build failed")
    else
      set +e
      output="$(cd "$CLONE" && node "$CLONE/scripts/no-hardcoded-words-guard.mjs" 2>&1)"
      status=$?
      set -e
      if [ "$status" -ne 0 ] && echo "$output" | grep -qF "GREW" && echo "$output" | grep -qF "\"$GROWN_SEED_VALUE\""; then
        MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
        log MUST_BLOCK "PASS — ratchet-grown — extra '$GROWN_SEED_VALUE' occurrence blocked as BASELINE growth"
      else
        FAILURES+=("MUST_BLOCK ratchet-grown — guard exited $status (expected non-zero) or did not name the grown BASELINE entry — output: $output")
        log MUST_BLOCK "FAIL — ratchet-grown — exit=$status"
      fi
    fi
  fi
fi
(cd "$CLONE" && git checkout --quiet "$BASE" -- . && git clean -fdq && git checkout --quiet "$BASE" && git branch -D --quiet probe-block-grown)

# ---------------------------------------------------------------------------
# RATCHET SUBJECT (MUST_BLOCK #7 and #8) — the probe SEEDS its own subject.
#
# History, so nobody re-derives this the hard way. This section has now been
# wrong twice, in the same direction both times:
#
#   1. It hardcoded `placeholder="acme-inc"`. PR #100 turned that literal into
#      a host prop, the anchor vanished, and the probe died at setup.
#   2. It then DERIVED a subject from BASELINE by grepping the sources for the
#      DOUBLE-QUOTED form of the value. That is a mono-formulation matcher: a
#      user-facing string lives in source as `"x"`, `'x'`, a template literal
#      `` `x${...}` ``, or bare JSX text. Grepping one form found two hits that
#      DO NOT SHIP (a *.stories.tsx fixture and a line inside a JSDoc comment)
#      and MISSED the real producer, which is a template literal
#      (`aria-label={`Notifications${...}`}`). Blanking non-shipping text cannot
#      move the bundle, so rule 3 never fired and the case failed — loudly, but
#      for a reason that had nothing to do with the guard.
#
# The lesson is not "grep harder". The set of source FORMS a string can take is
# not enumerable from memory — which is exactly what
# .claude/rules/guard-formulation-census.md forbids relying on. So the probe
# stops hunting for material it does not control and SEEDS it instead:
# a unique value, in a file this probe authors, in a form it chose. The subject
# is CONTENT (a fixture the probe owns), never STATE read from the artifact —
# and every step below is asserted against the BUILT BUNDLE, never the source.
#
# Foreign-material bite proof is NOT this section's job: MUST_BLOCK #1-#4 inject
# into components the probe did not choose, and Eta's review independently bit
# three more sites (including an invented fifth prop name). This section proves
# the RATCHET RULES (3 then 1), which need a subject whose bundle count the
# probe can drive to exactly 0 and back.
# ---------------------------------------------------------------------------
RATCHET_VALUE="Probeseededratchetsubject"
RATCHET_SEED_DIR="$CLONE/src/components/probe-ratchet-seed"
RATCHET_SEED_FILE="$RATCHET_SEED_DIR/MosaicProbeRatchetSeed.tsx"
RATCHET_REINJECT_TARGET="$CLONE/src/components/checkbox/MosaicCheckbox.tsx"

# The seeded value must not already exist anywhere — otherwise "count reaches 0"
# would be a lie told by someone else's code.
if grep -rqF "$RATCHET_VALUE" "$CLONE/src" 2>/dev/null; then
  echo "probe: seeded ratchet subject \"$RATCHET_VALUE\" ALREADY exists in the clone's sources — it would not be a subject this probe controls. Refusing to run MUST_BLOCK #7/#8." >&2
  exit 2
fi

seed_ratchet_component() {
  # $1 = tree root to write into
  mkdir -p "$1/src/components/probe-ratchet-seed"
  cat > "$1/src/components/probe-ratchet-seed/MosaicProbeRatchetSeed.tsx" <<SEEDEOF
import * as React from "react";

export const MosaicProbeRatchetSeed = React.forwardRef<HTMLSpanElement>((_props, ref) => (
  <span ref={ref}>$RATCHET_VALUE</span>
));
MosaicProbeRatchetSeed.displayName = "MosaicProbeRatchetSeed";
SEEDEOF
  printf '\nexport { MosaicProbeRatchetSeed } from "./components/probe-ratchet-seed/MosaicProbeRatchetSeed";\n' >> "$1/src/index.ts"
}

add_baseline_row() {
  # $1 = guard file to edit, $2 = value, $3 = maxCount
  PROBE_ROW_VALUE="$2" PROBE_ROW_MAX="$3" python3 - "$1" <<'ROWEOF'
import os
import re
import sys
path = sys.argv[1]
value = os.environ["PROBE_ROW_VALUE"]
maxc = os.environ["PROBE_ROW_MAX"]
with open(path) as f:
    text = f.read()
row = (
    '  {\n'
    '    value: "%s",\n'
    '    maxCount: %s,\n'
    '    note: "probe-seeded ratchet subject — restored before merge.",\n'
    '  },\n' % (value, maxc)
)
# Match BOTH shapes of the array opening: `const BASELINE = [` followed by a
# newline (populated) AND the collapsed empty form `const BASELINE = [];` that
# the formatter produces once the last row is removed. Knowing only the
# multi-line form is the same mono-formulation defect this probe exists to
# catch — and it bit here the moment BASELINE reached empty and biome
# reformatted it to `[]`.
new_text, n = re.subn(r'^const BASELINE = \[\];', 'const BASELINE = [\n' + row + '];', text, count=1, flags=re.M)
if n != 1:
    new_text, n = re.subn(r'^const BASELINE = \[\n', 'const BASELINE = [\n' + row, text, count=1, flags=re.M)
if n != 1:
    raise SystemExit("probe: could not find `const BASELINE = [` to seed a row into — probe invalid")
with open(path, "w") as f:
    f.write(new_text)
ROWEOF
}

# ---------------------------------------------------------------------------
# MUST_BLOCK #7 (RATCHET — stale baseline entry) — a BASELINE row whose value
# no longer occurs in the bundle AT ALL must BLOCK, naming the row to delete.
# This is what forces every fix PR to shrink the list instead of leaving a
# permanent, silent exemption behind.
#
# Sequence: seed the component AND its BASELINE row -> the row is honest.
# Then DELETE the component (a genuine fix) while LEAVING the row -> the row is
# now stale, and rule 3 must fire and name it.
# ---------------------------------------------------------------------------
MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
git -C "$CLONE" checkout --quiet -b probe-block-stale "$BASE"
mkdir -p "$CLONE/scripts"
cp "$REPO_ROOT/scripts/no-hardcoded-words-guard.mjs" "$CLONE/scripts/no-hardcoded-words-guard.mjs"
# The guard imports the shared token reader: it is part of OUR tool, installed with it.
cp "$REPO_ROOT/scripts/source-tokens-shared.mjs" "$CLONE/scripts/source-tokens-shared.mjs"
# ...and the shared component-entry list (NON_COMPONENT_ENTRIES) it reads to list the bundles.
cp "$REPO_ROOT/scripts/docs-counts-shared.mjs" "$CLONE/scripts/docs-counts-shared.mjs"
add_baseline_row "$CLONE/scripts/no-hardcoded-words-guard.mjs" "$RATCHET_VALUE" 1
# The component is deliberately NOT created: the row declares a value the
# bundle does not carry, which is precisely the "fixed but undeleted" state.
if ! grep -qF "value: \"$RATCHET_VALUE\"" "$CLONE/scripts/no-hardcoded-words-guard.mjs"; then
  SETUP_FAILURES+=("MUST_BLOCK ratchet-stale — seeded BASELINE row did NOT land — probe invalid")
  log MUST_BLOCK "FAIL — ratchet-stale — seed did not land"
else
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: BASELINE row for a value the bundle does not carry — must stale-block")
  log INFO "building ratchet-stale tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_BLOCK ratchet-stale build — pnpm build failed")
  else
    # Assert the PREMISE on the ARTIFACT before reading any verdict: the value
    # must genuinely be absent from the built bundle.
    if grep -qF "$RATCHET_VALUE" "$CLONE/dist/index.cjs"; then
      SETUP_FAILURES+=("MUST_BLOCK ratchet-stale — seeded value IS present in the bundle; the row is not stale — probe invalid")
      log MUST_BLOCK "FAIL — ratchet-stale — premise not met"
    else
      set +e
      output="$(cd "$CLONE" && node "$CLONE/scripts/no-hardcoded-words-guard.mjs" 2>&1)"
      status=$?
      set -e
      if [ "$status" -ne 0 ] && echo "$output" | grep -qF "STALE" && echo "$output" | grep -qF "\"$RATCHET_VALUE\""; then
        MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
        log MUST_BLOCK "PASS — ratchet-stale — BASELINE row for absent value '$RATCHET_VALUE' blocked, guard named the row to delete"
      else
        FAILURES+=("MUST_BLOCK ratchet-stale — guard exited $status (expected non-zero) or did not name the stale BASELINE entry — output: $output")
        log MUST_BLOCK "FAIL — ratchet-stale — exit=$status"
      fi
    fi
  fi
fi
(cd "$CLONE" && git checkout --quiet "$BASE" -- . && git clean -fdq && git checkout --quiet "$BASE" && git branch -D --quiet probe-block-stale)

# ---------------------------------------------------------------------------
# MUST_BLOCK #8 (RATCHET — the reviewer's EXACT probe) — once a value is
# genuinely fixed AND its BASELINE row correctly deleted (the two steps
# together, as a real fix PR does), re-introducing that same literal must go
# RED again as a BRAND-NEW offender under rule 1 — by construction, not by a
# special case. This is the proof the ratchet cannot be permanently disarmed
# by a string once it leaves the baseline.
#
# Sequence: BASELINE has no row for the value (nothing to delete — that is the
# post-fix state), and the value is introduced into a file that did not carry
# it. Rule 1 must fire and name it as NEW.
# ---------------------------------------------------------------------------
MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
git -C "$CLONE" checkout --quiet -b probe-block-reviewer-reinject "$BASE"
seed_ratchet_component "$CLONE"
if ! grep -qF "$RATCHET_VALUE" "$RATCHET_SEED_FILE"; then
  SETUP_FAILURES+=("MUST_BLOCK reviewer-reinject — seeded component did NOT land — probe invalid")
  log MUST_BLOCK "FAIL — reviewer-reinject — seed did not land"
else
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: reviewer's exact scenario — re-introduce '$RATCHET_VALUE' with NO baseline row")
  log INFO "building reviewer-reinject tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_BLOCK reviewer-reinject build — pnpm build failed")
  else
    # Assert the PREMISE on the ARTIFACT: the value must actually have reached
    # the bundle, and BASELINE must NOT declare it.
    if ! grep -qF "$RATCHET_VALUE" "$CLONE/dist/index.cjs"; then
      SETUP_FAILURES+=("MUST_BLOCK reviewer-reinject — re-introduced value never reached the bundle — probe invalid")
      log MUST_BLOCK "FAIL — reviewer-reinject — mutation did not reach the artifact"
    elif grep -qF "value: \"$RATCHET_VALUE\"" "$REPO_ROOT/scripts/no-hardcoded-words-guard.mjs"; then
      SETUP_FAILURES+=("MUST_BLOCK reviewer-reinject — BASELINE unexpectedly declares the seeded value — probe invalid")
      log MUST_BLOCK "FAIL — reviewer-reinject — baseline pollution"
    else
      set +e
      output="$(run_guard 2>&1)"
      status=$?
      set -e
      if [ "$status" -ne 0 ] && echo "$output" | grep -qF "$RATCHET_VALUE"; then
        MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
        log MUST_BLOCK "PASS — reviewer's exact probe — re-introduced '$RATCHET_VALUE' goes RED as a brand-new offender"
      else
        FAILURES+=("MUST_BLOCK reviewer-reinject — guard exited $status (expected non-zero) or did not name the re-introduced offender — output: $output")
        log MUST_BLOCK "FAIL — reviewer-reinject — exit=$status"
      fi
    fi
  fi
fi
(cd "$CLONE" && git checkout --quiet "$BASE" -- . && git clean -fdq && git checkout --quiet "$BASE" && git branch -D --quiet probe-block-reviewer-reinject)

# ---------------------------------------------------------------------------
# MUST_BLOCK #9 (RATCHET — the ACTUAL hole a reviewer proved by mutation) —
# widen a baseline row's declared `maxCount` ABOVE its actual bundle count,
# WITHOUT touching a single component file. The bundle never moves; only
# the number written in BASELINE does. A guard that only checks
# "current > maxCount" sees nothing wrong here — the current count is still
# below the (now-inflated) ceiling — and that silence IS the hole: it turns
# the ratchet into a plain exclusion list an author can loosen by hand
# whenever a real fix is inconvenient. The fixed guard instead compares the
# DERIVED actual count against the declared one in BOTH directions, so this
# MUST go RED, naming declared vs actual.
#
# SEEDED, not derived from the real BASELINE: this case used to read the
# first row out of the guard's live BASELINE array, exactly the same
# now-empty-BASELINE trap #6 hit above. It now seeds its own component (a
# fixed, known occurrence count) AND its own accurate row into a scratch
# clone, builds ONCE, then widens the row's maxCount on that same,
# already-built dist — the ARTIFACT is unchanged and only the guard's own
# BASELINE number moves, which is this case's whole point.
# ---------------------------------------------------------------------------
MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
LOOSE_VALUE="Probeseededloosebudgetsubject"
LOOSE_COUNT=2
if grep -rqF "$LOOSE_VALUE" "$CLONE/src" 2>/dev/null; then
  echo "probe: seeded value \"$LOOSE_VALUE\" ALREADY exists in the clone's sources — it would not be a subject this probe controls. Refusing to run MUST_BLOCK #9." >&2
  exit 2
fi
git -C "$CLONE" checkout --quiet -b probe-block-loose "$BASE"
mkdir -p "$CLONE/src/components/probe-loose-budget-seed"
cat > "$CLONE/src/components/probe-loose-budget-seed/MosaicProbeLooseBudgetSeed.tsx" <<SEEDEOF
import * as React from "react";

export const MosaicProbeLooseBudgetSeed = React.forwardRef<HTMLSpanElement>((_props, ref) => (
  <span ref={ref}>
    <span>$LOOSE_VALUE</span>
    <span title="$LOOSE_VALUE">occurrence two</span>
  </span>
));
MosaicProbeLooseBudgetSeed.displayName = "MosaicProbeLooseBudgetSeed";
SEEDEOF
printf '\nexport { MosaicProbeLooseBudgetSeed } from "./components/probe-loose-budget-seed/MosaicProbeLooseBudgetSeed";\n' >> "$CLONE/src/index.ts"
cp "$REPO_ROOT/scripts/no-hardcoded-words-guard.mjs" "$CLONE/scripts/no-hardcoded-words-guard.mjs"
# The guard imports the shared token reader: it is part of OUR tool, installed with it.
cp "$REPO_ROOT/scripts/source-tokens-shared.mjs" "$CLONE/scripts/source-tokens-shared.mjs"
# ...and the shared component-entry list (NON_COMPONENT_ENTRIES) it reads to list the bundles.
cp "$REPO_ROOT/scripts/docs-counts-shared.mjs" "$CLONE/scripts/docs-counts-shared.mjs"
add_baseline_row "$CLONE/scripts/no-hardcoded-words-guard.mjs" "$LOOSE_VALUE" "$LOOSE_COUNT"
if ! grep -qF "value: \"$LOOSE_VALUE\"" "$CLONE/scripts/no-hardcoded-words-guard.mjs"; then
  SETUP_FAILURES+=("MUST_BLOCK loose-budget — seeded BASELINE row did NOT land — probe invalid")
  log MUST_BLOCK "FAIL — loose-budget — seed did not land"
else
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: seeded component with 2 occurrences + accurate BASELINE row (maxCount=2)")
  log INFO "building loose-budget tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_BLOCK loose-budget build — pnpm build failed")
  elif [ "$(grep -oF "$LOOSE_VALUE" "$CLONE/dist/index.cjs" | wc -l)" -lt 2 ]; then
    SETUP_FAILURES+=("MUST_BLOCK loose-budget — seeded value did not reach the bundle at least twice — premise not met, probe invalid")
  else
    # Inside the clone (not $SCRATCH): the guard resolves its `typescript` parser
    # from the node_modules next to it, so a copy elsewhere would refuse to run.
    MUTATED_GUARD="$CLONE/scripts/guard-loose-budget.mjs"
    cp "$CLONE/scripts/no-hardcoded-words-guard.mjs" "$MUTATED_GUARD"
    python3 - "$MUTATED_GUARD" "$LOOSE_VALUE" "$LOOSE_COUNT" <<'PYEOF'
import re
import sys
path, value, count = sys.argv[1], sys.argv[2], sys.argv[3]
with open(path) as f:
    text = f.read()
pattern = re.compile(
    r'(value:\s*"' + re.escape(value) + r'"\s*,\s*\n\s*maxCount:\s*)' + re.escape(count) + r'(\s*,)'
)
new_text, n = pattern.subn(r"\g<1>99\g<2>", text, count=1)
if n != 1:
    raise SystemExit("probe: seeded row could not be widened — probe invalid")
with open(path, "w") as f:
    f.write(new_text)
PYEOF
    if ! grep -qF "maxCount: 99" "$MUTATED_GUARD"; then
      SETUP_FAILURES+=("MUST_BLOCK loose-budget — mutation did NOT land in the guard copy — probe invalid")
      log MUST_BLOCK "FAIL — loose-budget — mutation did not land"
    else
      set +e
      output="$(cd "$CLONE" && node "$MUTATED_GUARD" 2>&1)"
      status=$?
      set -e
      if [ "$status" -ne 0 ] &&
         echo "$output" | grep -qF "\"$LOOSE_VALUE\"" &&
         echo "$output" | grep -qF "maxCount=99" &&
         echo "$output" | grep -Eq "actually has only [0-9]+ occurrence"; then
        MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
        log MUST_BLOCK "PASS — loose-budget — maxCount widened $LOOSE_COUNT->99 with zero bundle change blocked, naming declared=99 vs the actual count derived from the artifact"
      else
        FAILURES+=("MUST_BLOCK loose-budget — guard exited $status (expected non-zero) or did not name declared=99 vs the actual count it derived — output: $output")
        log MUST_BLOCK "FAIL — loose-budget — exit=$status"
      fi
    fi
  fi
fi
(cd "$CLONE" && git checkout --quiet "$BASE" -- . && git clean -fdq && git checkout --quiet "$BASE" && git branch -D --quiet probe-block-loose)

# ---------------------------------------------------------------------------
# PASS D — inline CSS declaration list in a STYLE position (task
# k178g7h8x47pzkcysxc2wwcxbn8ksmy0).
#
# DOMAIN of the CONTENT, derived (never typed): the CSS property names are every
# property-signature name of csstype's `PropertiesHyphen` and of every interface
# it extends — read by the guard from the `csstype` that `@types/react` resolves
# (the type `React.CSSProperties` is checked against; MDN-generated).
# DOMAIN of the CONTEXT, derived from the HTML `style` attribute and the CSSOM
# `cssText` setter (`style` is [PutForwards=cssText]): the value of a `style`
# property in an object literal, `x.style.cssText = s`, `x.style = s`,
# `x.setAttribute("style", s)`. Both halves are required; either alone passes
# nothing.
# MUST_PASS (one seeded fixture, the three non-object positions + an object
# one, plus the REAL reorderable-list string on the clean baseline):
#   P1 the real `style: "touch-action:none;user-select:none"` (baseline bundle)
#   P2 `{ style: "cursor:grab;touch-action:none" }`
#   P3 `el.style.cssText = "pointer-events:none;opacity:0.5;"`
#   P4 `el.style = "cursor:default;touch-action:none"`
#   P5 `el.setAttribute("style", "-webkit-user-select:none;user-select:none")`
# MUST_BLOCK (one per form that must stay red despite a colon):
#   D1 rendered child "Note: delete"           (MosaicCallout title, foreign)
#   D2 rendered child "Status: none"           (MosaicCallout body, foreign)
#   D3 `title="Width:auto"`                    (MosaicIntegrationsBadge, foreign)
#   D4 `aria-label="display:none"`             (MosaicAvatar, foreign; a lowercase
#                                              CSS-shaped value PASS A alone passes)
#   D5 `label: "cursor:grab;touch-action:none"` (CSS-looking, NOT a style position)
#   D6 `style: "zqcssprobe:none;cursor:grab"`  (style position, property outside
#                                              the derived domain)
#   D7 `style: "cursor:grab;content:Delete"`   (style position, real property,
#                                              word value)
# MUST_REFUSE: the property domain unreadable (`@types/react` moved away) ->
#   exit 2 naming csstype, never a pass and never exit 1.
# ---------------------------------------------------------------------------
CSS_SEED_DIR="src/components/probe-css-declaration-seed"
if [ -e "$CLONE/$CSS_SEED_DIR" ] || grep -rqF "zqcssprobe" "$CLONE/src"; then
  echo "probe: PASS D seed path or nonce already exists in the clone's sources — not a subject this probe controls. Refusing to run the PASS D cases." >&2
  exit 2
fi

# P1 — the real string, on the clean baseline the probe already built.
MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 1))
if [ -z "$BASELINE_COUNT" ]; then
  SETUP_FAILURES+=("MUST_PASS css P1 — no baseline build to read")
elif ! grep -qF 'style: "touch-action:none;user-select:none"' "$SCRATCH/baseline-index.cjs"; then
  SETUP_FAILURES+=("MUST_PASS css P1 — the real reorderable-list style string is not in the baseline bundle in the \`style:\` position — probe invalid")
elif echo "$baseline_output" | grep -E '^  - ' | grep -qF 'touch-action:none;user-select:none'; then
  FAILURES+=("MUST_PASS css P1 — the guard named the real reorderable-list style string on the clean baseline")
  log MUST_PASS "FAIL — css P1 — real reorderable-list string named"
else
  MUST_PASS_PASS=$((MUST_PASS_PASS + 1))
  log MUST_PASS "PASS — css P1 — real \`style: \"touch-action:none;user-select:none\"\` in the baseline bundle, not named"
fi

# MUST_BLOCK D1-D7 — one tree, one build.
git -C "$CLONE" checkout --quiet -B probe-css-block "$BASE"
python3 - "$CLONE" <<'CSSBLOCKEOF'
import sys
root = sys.argv[1]
def mutate(rel, needle, replacement):
    path = f"{root}/{rel}"
    with open(path) as f:
        text = f.read()
    if text.count(needle) != 1:
        raise SystemExit(f"probe: injection anchor not found exactly once in {path}")
    with open(path, "w") as f:
        f.write(text.replace(needle, replacement))
mutate("src/components/callout/MosaicCallout.tsx",
       '<p className="font-medium">{title}</p>',
       '<p className="font-medium">{title}Note: delete</p>')
mutate("src/components/callout/MosaicCallout.tsx",
       '{children ? <div className="text-muted-foreground">{children}</div> : null}',
       '{children ? <div className="text-muted-foreground">{children}Status: none</div> : null}')
mutate("src/components/integrations-badge/MosaicIntegrationsBadge.tsx",
       '        className={cn(badgeClass, hoverClass, className)}\n',
       '        title="Width:auto"\n        className={cn(badgeClass, hoverClass, className)}\n')
mutate("src/components/avatar/MosaicAvatar.tsx",
       '      data-slot="avatar"\n',
       '      data-slot="avatar"\n      aria-label="display:none"\n')
CSSBLOCKEOF
mkdir -p "$CLONE/$CSS_SEED_DIR"
cat > "$CLONE/$CSS_SEED_DIR/probeCssDeclarationBlock.ts" <<'SEEDEOF'
export const probeCssDeclarationBlock = {
  item: { label: "cursor:grab;touch-action:none" },
  unknownProperty: { style: "zqcssprobe:none;cursor:grab" },
  wordValue: { style: "cursor:grab;content:Delete" },
};
SEEDEOF
printf '\nexport { probeCssDeclarationBlock } from "./components/probe-css-declaration-seed/probeCssDeclarationBlock";\n' >> "$CLONE/src/index.ts"
# label|value|source file|source anchor|bundle anchor|reason fragment the output must carry
CSS_BLOCK_FORMS=(
  "D1 rendered child|Note: delete|src/components/callout/MosaicCallout.tsx|{title}Note: delete|\"Note: delete\"|rendered JSX child"
  "D2 rendered child|Status: none|src/components/callout/MosaicCallout.tsx|{children}Status: none|\"Status: none\"|rendered JSX child"
  "D3 title prop|Width:auto|src/components/integrations-badge/MosaicIntegrationsBadge.tsx|title=\"Width:auto\"|title: \"Width:auto\"|text-bearing attribute"
  "D4 aria-label prop|display:none|src/components/avatar/MosaicAvatar.tsx|aria-label=\"display:none\"|\"aria-label\": \"display:none\"|text-bearing attribute"
  "D5 CSS-looking, non-style position|cursor:grab;touch-action:none|$CSS_SEED_DIR/probeCssDeclarationBlock.ts|label: \"cursor:grab;touch-action:none\"|label: \"cursor:grab;touch-action:none\"|unclassified shape"
  "D6 style position, property outside the domain|zqcssprobe:none;cursor:grab|$CSS_SEED_DIR/probeCssDeclarationBlock.ts|style: \"zqcssprobe:none;cursor:grab\"|style: \"zqcssprobe:none;cursor:grab\"|\"zqcssprobe\" is not a CSS property name"
  "D7 style position, word value|cursor:grab;content:Delete|$CSS_SEED_DIR/probeCssDeclarationBlock.ts|style: \"cursor:grab;content:Delete\"|style: \"cursor:grab;content:Delete\"|value token \"Delete\""
)
CSS_LANDED=true
for case_desc in "${CSS_BLOCK_FORMS[@]}"; do
  IFS='|' read -r _label _value rel anchor _bundle _reason <<< "$case_desc"
  if ! grep -qF -- "$anchor" "$CLONE/$rel"; then
    SETUP_FAILURES+=("MUST_BLOCK css injection \"$anchor\" did NOT land in $rel — probe invalid")
    CSS_LANDED=false
  fi
done
if [ "$CSS_LANDED" = true ] && [ -n "$BASELINE_COUNT" ]; then
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: colon-bearing words that must stay red (PASS D near-misses)")
  log INFO "building PASS D block tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_BLOCK css build — pnpm build failed on the mutated tree")
    MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + ${#CSS_BLOCK_FORMS[@]}))
  else
    set +e
    output="$(run_guard 2>&1)"
    status=$?
    set -e
    for case_desc in "${CSS_BLOCK_FORMS[@]}"; do
      IFS='|' read -r label value _rel _anchor bundle_anchor reason <<< "$case_desc"
      MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
      if ! grep -qF -- "$bundle_anchor" "$CLONE/dist/index.cjs"; then
        SETUP_FAILURES+=("MUST_BLOCK css $label — \`$bundle_anchor\` never reached dist/index.cjs — probe invalid")
        log MUST_BLOCK "FAIL — css $label — mutation did not reach the bundle"
      elif [ "$status" -eq 1 ] && echo "$output" | grep -A1 -F -- "— \"$value\"" | grep -qF -- "$reason"; then
        MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
        log MUST_BLOCK "PASS — css $label — exit 1, named \"$value\" ($reason)"
      else
        FAILURES+=("MUST_BLOCK css $label — guard exited $status or did not name \"$value\" with \"$reason\"")
        log MUST_BLOCK "FAIL — css $label — exit=$status"
      fi
    done
    css_block_count="$(echo "$output" | grep -c '^  - ' || true)"
    expected=$((BASELINE_COUNT + ${#CSS_BLOCK_FORMS[@]}))
    if [ "$css_block_count" -ne "$expected" ]; then
      FAILURES+=("MUST_BLOCK css — offender count is $css_block_count, expected exactly $expected (baseline $BASELINE_COUNT + ${#CSS_BLOCK_FORMS[@]} forms)")
    fi
  fi
else
  MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + ${#CSS_BLOCK_FORMS[@]}))
fi
(cd "$CLONE" && git checkout --quiet "$BASE" -- . && git clean -fdq && git checkout --quiet "$BASE" && git branch -D --quiet probe-css-block)

# MUST_PASS P2-P5 — the four style positions, seeded, one build.
git -C "$CLONE" checkout --quiet -B probe-css-pass "$BASE"
mkdir -p "$CLONE/$CSS_SEED_DIR"
cat > "$CLONE/$CSS_SEED_DIR/probeCssDeclarationPass.ts" <<'SEEDEOF'
export const probeCssDeclarationPassAttrs = { style: "cursor:grab;touch-action:none" };

export function probeCssDeclarationPassApply(el: HTMLElement): void {
  el.style.cssText = "pointer-events:none;opacity:0.5;";
  (el as unknown as { style: string }).style = "cursor:default;touch-action:none";
  el.setAttribute("style", "-webkit-user-select:none;user-select:none");
}
SEEDEOF
printf '\nexport { probeCssDeclarationPassAttrs, probeCssDeclarationPassApply } from "./components/probe-css-declaration-seed/probeCssDeclarationPass";\n' >> "$CLONE/src/index.ts"
CSS_PASS_FORMS=(
  "P2 object style property|style: \"cursor:grab;touch-action:none\""
  "P3 .style.cssText assignment|.style.cssText = \"pointer-events:none;opacity:0.5;\""
  "P4 .style assignment|.style = \"cursor:default;touch-action:none\""
  "P5 setAttribute(\"style\", ...)|setAttribute(\"style\", \"-webkit-user-select:none;user-select:none\")"
)
MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + ${#CSS_PASS_FORMS[@]}))
CSS_PASS_LANDED=true
for case_desc in "${CSS_PASS_FORMS[@]}"; do
  IFS='|' read -r label anchor <<< "$case_desc"
  if ! grep -qF -- "$anchor" "$CLONE/$CSS_SEED_DIR/probeCssDeclarationPass.ts"; then
    SETUP_FAILURES+=("MUST_PASS css $label — seeded fixture did NOT land — probe invalid")
    CSS_PASS_LANDED=false
  fi
done
if [ "$CSS_PASS_LANDED" = true ] && [ -n "$BASELINE_COUNT" ]; then
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: CSS declaration lists in the four style positions")
  log INFO "building PASS D pass tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_PASS css build — pnpm build failed")
  else
    set +e
    output="$(run_guard 2>&1)"
    status=$?
    set -e
    css_pass_count="$(echo "$output" | grep -c '^  - ' || true)"
    for case_desc in "${CSS_PASS_FORMS[@]}"; do
      IFS='|' read -r label anchor <<< "$case_desc"
      value="$(printf '%s' "$anchor" | sed -E 's/.*"([^"]*)"\)?$/\1/')"
      if ! grep -qF -- "$anchor" "$CLONE/dist/index.cjs"; then
        SETUP_FAILURES+=("MUST_PASS css $label — \`$anchor\` never reached dist/index.cjs in that form — probe invalid")
        log MUST_PASS "FAIL — css $label — mutation did not reach the bundle"
      elif echo "$output" | grep -E '^  - ' | grep -qF -- "\"$value\""; then
        FAILURES+=("MUST_PASS css $label — guard named \"$value\"")
        log MUST_PASS "FAIL — css $label — named"
      elif [ "$css_pass_count" -ne "$BASELINE_COUNT" ]; then
        FAILURES+=("MUST_PASS css $label — offender count $css_pass_count vs baseline $BASELINE_COUNT")
        log MUST_PASS "FAIL — css $label — count $css_pass_count vs $BASELINE_COUNT"
      else
        MUST_PASS_PASS=$((MUST_PASS_PASS + 1))
        log MUST_PASS "PASS — css $label — \"$value\" in the bundle, not named (exit $status, count $css_pass_count = baseline)"
      fi
    done

    # MUST_REFUSE — the property domain cannot be read.
    MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 1))
    REACT_TYPES="$CLONE/node_modules/@types/react"
    mv "$REACT_TYPES" "$SCRATCH/react-types-moved"
    if [ -e "$REACT_TYPES" ]; then
      SETUP_FAILURES+=("MUST_REFUSE css domain — node_modules/@types/react still present after the move — probe invalid")
    else
      set +e
      output="$(run_guard 2>&1)"
      status=$?
      set -e
      if [ "$status" -eq 2 ] && echo "$output" | grep -qF "REFUSING TO JUDGE" && echo "$output" | grep -qF "csstype"; then
        MUST_REFUSE_PASS=$((MUST_REFUSE_PASS + 1))
        log MUST_REFUSE "PASS — css property domain unreadable — exited 2, REFUSED TO JUDGE, named csstype"
      else
        FAILURES+=("MUST_REFUSE css domain — guard exited $status (expected 2 naming csstype) — output: $output")
        log MUST_REFUSE "FAIL — css property domain unreadable — exit=$status"
      fi
    fi
    mv "$SCRATCH/react-types-moved" "$REACT_TYPES"
    if [ ! -e "$REACT_TYPES/package.json" ]; then
      SETUP_FAILURES+=("MUST_REFUSE css domain — node_modules/@types/react NOT restored")
    fi
  fi
fi
(cd "$CLONE" && git checkout --quiet "$BASE" -- . && git clean -fdq && git checkout --quiet "$BASE" && git branch -D --quiet probe-css-pass)

# ---------------------------------------------------------------------------
# MUST_PASS #6 — a brand-new, harmless component using ONLY legitimate
# non-word shapes must add ZERO new offenders vs the baseline count.
# ---------------------------------------------------------------------------
MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 1))
git -C "$CLONE" checkout --quiet -b probe-pass-harmless "$BASE"
mkdir -p "$CLONE/src/components/probe-harmless"
cat > "$CLONE/src/components/probe-harmless/MosaicProbeHarmless.tsx" <<'TSXEOF'
/**
 * MosaicProbeHarmless — probe-only fixture. Exercises every LEGITIMATE
 * non-word shape the no-hardcoded-words-guard must NOT flag: a Tailwind
 * utility class list, WAI-ARIA enum values, a kebab data-slot identifier, a
 * camelCase SVG attribute value, and a KeyboardEvent.key comparison.
 */
import type * as React from "react";

export interface MosaicProbeHarmlessProps {
  isOpen: boolean;
  onActivate: () => void;
}

export function MosaicProbeHarmless({ isOpen, onActivate }: MosaicProbeHarmlessProps) {
  return (
    <div
      data-slot="probe-harmless-panel"
      role="dialog"
      aria-modal="true"
      aria-live="polite"
      className="flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-sm font-medium transition-colors hover:bg-accent"
      onKeyDown={(e: React.KeyboardEvent) => {
        if (e.key === "Enter" || e.key === "Escape") onActivate();
      }}
    >
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2v20" />
      </svg>
      {isOpen ? null : null}
    </div>
  );
}

MosaicProbeHarmless.displayName = "MosaicProbeHarmless";
TSXEOF
if ! grep -qF "MosaicProbeHarmless" "$CLONE/src/components/probe-harmless/MosaicProbeHarmless.tsx"; then
  SETUP_FAILURES+=("MUST_PASS harmless-addition — mutation did NOT land — probe invalid")
else
  # Wire it into the barrel so tsup actually bundles it into dist/index.cjs —
  # an unexported file proves nothing about what SHIPS.
  index_path="$CLONE/src/index.ts"
  echo 'export { MosaicProbeHarmless } from "./components/probe-harmless/MosaicProbeHarmless.js";' >> "$index_path"
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: add harmless component (legitimate shapes only)")
  log INFO "building harmless-addition tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_PASS harmless-addition build — pnpm build failed")
  elif [ -z "$BASELINE_COUNT" ]; then
    SETUP_FAILURES+=("MUST_PASS harmless-addition — no baseline count available to compare against (baseline build failed earlier)")
  else
    set +e
    output="$(run_guard 2>&1)"
    set -e
    new_count="$(echo "$output" | grep -c '^  - ' || true)"
    if [ "$new_count" -eq "$BASELINE_COUNT" ] && ! echo "$output" | grep -qF "MosaicProbeHarmless"; then
      MUST_PASS_PASS=$((MUST_PASS_PASS + 1))
      log MUST_PASS "PASS — harmless component added ZERO new offenders (baseline $BASELINE_COUNT, now $new_count)"
    else
      FAILURES+=("MUST_PASS harmless-addition — offender count changed (baseline $BASELINE_COUNT, now $new_count) or the harmless file was named — false positive introduced")
      log MUST_PASS "FAIL — harmless-addition — baseline=$BASELINE_COUNT now=$new_count"
    fi
  fi
fi
(cd "$CLONE" && git checkout --quiet "$BASE" -- . && git clean -fdq && git checkout --quiet "$BASE" && git branch -D --quiet probe-pass-harmless)

# ---------------------------------------------------------------------------
# MUST_PASS #7 — a genuine violation carrying the WRITTEN, anchored
# `// allow-hardcoded-word: <reason>` marker must NOT be reported.
#
# SEEDED, not anchored on existing source — same landmine and same fix as
# MUST_BLOCK #5 above: this used to anchor on MosaicOrgPanel.tsx's
# `owner: { label: "Owner", ... }` role-config object literal, which PR #101
# deleted when it turned the label into a host prop. The probe now seeds its
# own fixture instead of hunting for material it does not control.
#
# Same POSITION note as MUST_BLOCK #5 above: only a `//` comment interleaved
# between OBJECT-LITERAL PROPERTIES is confirmed to survive esbuild's
# unminified output (a comment before `return (` or a JSX child is stripped
# and would make this test vacuous).
# ---------------------------------------------------------------------------
MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 1))
DECLARED_EXCEPTION_VALUE="Probedeclaredexception"
if grep -rqF "$DECLARED_EXCEPTION_VALUE" "$CLONE/src" 2>/dev/null; then
  echo "probe: seeded value \"$DECLARED_EXCEPTION_VALUE\" ALREADY exists in the clone's sources — it would not be a subject this probe controls. Refusing to run MUST_PASS #7." >&2
  exit 2
fi
git -C "$CLONE" checkout --quiet -b probe-pass-declared "$BASE"
mkdir -p "$CLONE/src/components/probe-declared-exception-seed"
cat > "$CLONE/src/components/probe-declared-exception-seed/MosaicProbeDeclaredExceptionSeed.tsx" <<'SEEDEOF'
import * as React from "react";

// Object literal mirroring a real per-role config shape (label + description
// per key) — the comment BETWEEN properties below is the thing under test.
const probeDeclaredExceptionSeedConfig = {
  owner: {
    // allow-hardcoded-word: probe MUST_PASS declared-exception case, restored before merge
    label: "Probedeclaredexception",
  },
};

export const MosaicProbeDeclaredExceptionSeed = React.forwardRef<HTMLSpanElement>((_props, ref) => (
  <span ref={ref}>{probeDeclaredExceptionSeedConfig.owner.label}</span>
));
MosaicProbeDeclaredExceptionSeed.displayName = "MosaicProbeDeclaredExceptionSeed";
SEEDEOF
printf '\nexport { MosaicProbeDeclaredExceptionSeed } from "./components/probe-declared-exception-seed/MosaicProbeDeclaredExceptionSeed";\n' >> "$CLONE/src/index.ts"
if ! grep -qF "allow-hardcoded-word: probe MUST_PASS declared-exception case" "$CLONE/src/components/probe-declared-exception-seed/MosaicProbeDeclaredExceptionSeed.tsx"; then
  SETUP_FAILURES+=("MUST_PASS declared-exception — seeded fixture did NOT land — probe invalid")
else
  (cd "$CLONE" && git add -A && git commit --quiet -m "probe: declared exception via // allow-hardcoded-word marker")
  log INFO "building declared-exception tree (this takes ~15-25s)..."
  if ! build_clone; then
    SETUP_FAILURES+=("MUST_PASS declared-exception build — pnpm build failed")
  elif ! grep -qF "$DECLARED_EXCEPTION_VALUE" "$CLONE/dist/index.cjs"; then
    SETUP_FAILURES+=("MUST_PASS declared-exception — seeded value never reached the bundle — probe invalid")
  else
    set +e
    output="$(run_guard 2>&1)"
    set -e
    if ! echo "$output" | grep -qF "$DECLARED_EXCEPTION_VALUE"; then
      MUST_PASS_PASS=$((MUST_PASS_PASS + 1))
      log MUST_PASS "PASS — declared // allow-hardcoded-word exception honored, not reported"
    else
      FAILURES+=("MUST_PASS declared-exception — guard STILL reported the declared literal — escape hatch broken")
      log MUST_PASS "FAIL — declared-exception — escape hatch did not suppress the reported literal"
    fi
  fi
fi
(cd "$CLONE" && git checkout --quiet "$BASE" -- . && git clean -fdq && git checkout --quiet "$BASE" && git branch -D --quiet probe-pass-declared)

# ---------------------------------------------------------------------------
# MUST_REFUSE — the third pole. A guard with only PASS/BLOCK files "I could
# not measure" as either a clean bill of health or a real violation — both
# are lies. Per .claude/rules/derive-never-type.md, this pole is REQUIRED,
# and per .claude/rules/guard-formulation-census.md it must cover EVERY
# refusal path the guard's OWN SOURCE contains — not a remembered subset.
#
# RE-DERIVED DOMAIN (first pass was mono-formulation and cost a false
# green): grepping `^\s*throw` / `process.exit(2)` only finds a refusal that
# ANNOUNCES itself — it is structurally blind to a path that SHOULD refuse
# but instead falls through to a normal pass. That exact blind spot let
# `printf '' > dist/index.cjs && node scripts/no-hardcoded-words-guard.mjs`
# print "OK... this guard is now absolute" and exit 0 on a completely empty
# artifact — measured, reported by the coordinator, confirmed here. The
# correct method is to enumerate every TERMINAL PATH of `main()` (read the
# whole function, ask "did this path measure something real, or should it
# have refused?"), not to grep for the syntax of a refusal. That reading
# finds FOUR "cannot measure" branches, not three:
#
#   1. main() — readFileSync(DIST_PATH) fails (artifact missing/unreadable).
#   2. main() — the artifact opened but is empty (0 non-whitespace bytes) —
#      a `pnpm build` that silently produced nothing. THIS is the one the
#      throw-grep could not see, because nothing here used to throw at all.
#   3. main() — the artifact opened but is implausibly small and/or carries
#      none of the `require(...)` landmarks a real build of this library
#      always emits (truncated/corrupted build).
#   4. findWebhookHandlerFunctionSpan() — the handler marker is found but no
#      opening `{` follows it anywhere in the text (cannot bound the scope).
#   5. findWebhookHandlerFunctionSpan() — the handler's body never closes
#      (brace depth never returns to 0 before EOF).
#
# (Cases 4/5 keep their original numbering intent but are listed 4/5 here
# since case 2 above was inserted ahead of them in main()'s own control
# flow — five total exit-2 sites, four distinct MUST_REFUSE scenarios below
# since 4 and 5 are each their own case, giving 5 cases total.)
#
# NO ENV-VAR REDIRECTION: an earlier revision of both the guard and this
# probe used `NO_HARDCODED_WORDS_DIST` to point the guard at a scratch file
# outside the real build directory. That is itself a bypass surface — any
# caller can aim the guard at an arbitrary "clean" or empty file and collect
# a green with no relationship to what the project actually ships. The
# override has been REMOVED from the guard entirely (see its own "Usage"
# header comment). Every case below instead mutates the REAL, already-built
# `$CLONE/dist/index.cjs` directly (backing it up first, restoring it after)
# and runs the guard via `cd "$CLONE" && node scripts/...` so it resolves
# its one true path exactly as it does in production. Each mutation's
# landing is asserted BEFORE the guard runs against it, and each case
# asserts BOTH exit code 2 AND that the message names the missing
# instrument.
# ---------------------------------------------------------------------------
git -C "$CLONE" checkout --quiet "$BASE"
# The guard-under-test is never part of any probe commit (see run_guard()'s
# own comment above) — re-install THIS branch's copy before building/testing,
# or every case below silently re-tests the OLD, unpatched guard checked out
# from $BASE instead of the fix this probe exists to prove.
cp "$REPO_ROOT/scripts/no-hardcoded-words-guard.mjs" "$CLONE/scripts/no-hardcoded-words-guard.mjs"
# The guard imports the shared token reader: it is part of OUR tool, installed with it.
cp "$REPO_ROOT/scripts/source-tokens-shared.mjs" "$CLONE/scripts/source-tokens-shared.mjs"
# ...and the shared component-entry list (NON_COMPONENT_ENTRIES) it reads to list the bundles.
cp "$REPO_ROOT/scripts/docs-counts-shared.mjs" "$CLONE/scripts/docs-counts-shared.mjs"
log INFO "building clean MUST_REFUSE artifact (this takes ~15-25s)..."
if ! build_clone; then
  MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 5))
  SETUP_FAILURES+=("MUST_REFUSE setup — pnpm build failed on clean $BASE, cannot derive an artifact to mutate")
else
  HANDLER_MARKER="function MosaicClerkWebhookHandler("
  REAL_DIST="$CLONE/dist/index.cjs"
  REAL_DIST_BACKUP="$SCRATCH/dist-index-cjs.orig-backup"
  cp "$REAL_DIST" "$REAL_DIST_BACKUP"
  if ! grep -qF "$HANDLER_MARKER" "$REAL_DIST"; then
    MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 5))
    SETUP_FAILURES+=("MUST_REFUSE setup — \"$HANDLER_MARKER\" not found in the built artifact — probe cannot exercise cases 4/5, refusing to guess a pass")
  else
    # Run the guard against whatever currently sits at $REAL_DIST, restore
    # the pristine backup unconditionally afterward (even on failure), and
    # report exit code + output via the two named out-params below.
    run_guard_on_real_dist() {
      set +e
      REFUSE_OUTPUT="$(cd "$CLONE" && node scripts/no-hardcoded-words-guard.mjs 2>&1)"
      REFUSE_STATUS=$?
      set -e
    }
    restore_real_dist() {
      cp "$REAL_DIST_BACKUP" "$REAL_DIST"
    }

    # --- MUST_REFUSE 1: artifact missing entirely (mv aside, per the task's
    #     own acceptance criteria — depriving the guard of its instrument,
    #     never redirecting it to a scratch path). ---
    MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 1))
    mv "$REAL_DIST" "$SCRATCH/moved-aside-index.cjs"
    if [ -e "$REAL_DIST" ]; then
      SETUP_FAILURES+=("MUST_REFUSE missing-artifact — mv did not remove $REAL_DIST — probe invalid")
      log MUST_REFUSE "FAIL — missing-artifact — mv did not land"
    else
      run_guard_on_real_dist
      if [ "$REFUSE_STATUS" -eq 2 ] && echo "$REFUSE_OUTPUT" | grep -qF "REFUSING TO JUDGE" && echo "$REFUSE_OUTPUT" | grep -qF "dist/index.cjs"; then
        MUST_REFUSE_PASS=$((MUST_REFUSE_PASS + 1))
        log MUST_REFUSE "PASS — instrument removed (mv dist aside) — exited 2, REFUSED TO JUDGE, named dist/index.cjs"
      else
        FAILURES+=("MUST_REFUSE missing-artifact — guard exited $REFUSE_STATUS (expected 2) or did not name dist/index.cjs — output: $REFUSE_OUTPUT")
        log MUST_REFUSE "FAIL — missing-artifact — exit=$REFUSE_STATUS output=$REFUSE_OUTPUT"
      fi
    fi
    mv "$SCRATCH/moved-aside-index.cjs" "$REAL_DIST"

    # --- MUST_REFUSE 2: artifact present but EMPTY — the exact false-green
    #     the coordinator caught. A `pnpm build` that silently produces
    #     nothing must never be read as "carries zero hardcoded words". ---
    MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 1))
    printf '' > "$REAL_DIST"
    if [ -s "$REAL_DIST" ]; then
      SETUP_FAILURES+=("MUST_REFUSE empty-artifact — truncation did NOT land ($REAL_DIST is not empty) — probe invalid")
      log MUST_REFUSE "FAIL — empty-artifact — mutation did not land"
    else
      run_guard_on_real_dist
      if [ "$REFUSE_STATUS" -eq 2 ] && echo "$REFUSE_OUTPUT" | grep -qF "REFUSING TO JUDGE" && echo "$REFUSE_OUTPUT" | grep -qF "empty"; then
        MUST_REFUSE_PASS=$((MUST_REFUSE_PASS + 1))
        log MUST_REFUSE "PASS — empty artifact — exited 2, REFUSED TO JUDGE, named it empty (this is the case that was a FALSE GREEN before the fix)"
      else
        FAILURES+=("MUST_REFUSE empty-artifact — guard exited $REFUSE_STATUS (expected 2, naming 'empty') — output: $REFUSE_OUTPUT")
        log MUST_REFUSE "FAIL — empty-artifact — exit=$REFUSE_STATUS output=$REFUSE_OUTPUT"
      fi
    fi
    restore_real_dist

    # --- MUST_REFUSE (PASS C): a `children:` value the scanner cannot walk to
    #     its end (an unterminated literal) is named and refused, never
    #     passed. Appended to the real artifact so every other landmark holds. ---
    MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 1))
    cp "$REAL_DIST_BACKUP" "$REAL_DIST"
    printf '\nvar zqUnwalkable = { children: "zqunterminated\n};\n' >> "$REAL_DIST"
    if ! grep -qF 'children: "zqunterminated' "$REAL_DIST"; then
      SETUP_FAILURES+=("MUST_REFUSE unwalkable-children — mutation did NOT land — probe invalid")
      log MUST_REFUSE "FAIL — unwalkable-children — mutation did not land"
    else
      run_guard_on_real_dist
      if [ "$REFUSE_STATUS" -eq 2 ] && echo "$REFUSE_OUTPUT" | grep -qF "REFUSING TO JUDGE" && echo "$REFUSE_OUTPUT" | grep -qF "could not parse"; then
        MUST_REFUSE_PASS=$((MUST_REFUSE_PASS + 1))
        log MUST_REFUSE "PASS — unwalkable children value (unterminated string: the parse refuses it before the children walk) — exited 2, REFUSED TO JUDGE, named the parse failure"
      else
        FAILURES+=("MUST_REFUSE unwalkable-children — guard exited $REFUSE_STATUS (expected 2, naming 'could not parse') — output: $REFUSE_OUTPUT")
        log MUST_REFUSE "FAIL — unwalkable-children — exit=$REFUSE_STATUS"
      fi
    fi
    restore_real_dist

    # --- MUST_REFUSE (PASS C members): a member form after a rendered-child
    #     array that the scanner cannot classify is named and refused, never
    #     dropped. One scenario per unclassifiable family. ---
    REFUSE_MEMBER_CASES=(
      'array literal called as a function|var zqCall = { children: ["zqcall"](1) };|array literal called as a function'
      'member outside Array.prototype|var zqUnk = { children: ["zqunk"].zqnotamember(1) };|zqnotamember'
      'map callback not an inline function|var zqRef = { children: ["zqref"].map(renderIt) };|map callback'
      'map callback destructures its element|var zqDes = { children: ["zqdes"].map(({ a }) => a) };|map callback'
      'unresolved callee, literal argument|var zqFmt = { children: [fmt("zqfmt")] };|fmt('
      'map callback returns a literal|var zqCb = { children: [1].map(() => "zqcb") };|.map('
      'createElement child argument|var zqCe = { children: [createElement("p", null, "zqce")] };|createElement('
      'computed callee|var zqComp = { children: [fns[0]("zqcomp")] };|computed callee'
    )
    for case_desc in "${REFUSE_MEMBER_CASES[@]}"; do
      IFS='|' read -r label injected expect <<< "$case_desc"
      MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 1))
      cp "$REAL_DIST_BACKUP" "$REAL_DIST"
      printf '\n%s\n' "$injected" >> "$REAL_DIST"
      if ! grep -qF -- "$injected" "$REAL_DIST"; then
        SETUP_FAILURES+=("MUST_REFUSE member $label — mutation did NOT land — probe invalid")
        log MUST_REFUSE "FAIL — member $label — mutation did not land"
      else
        run_guard_on_real_dist
        if [ "$REFUSE_STATUS" -eq 2 ] && echo "$REFUSE_OUTPUT" | grep -qF "REFUSING TO JUDGE" && echo "$REFUSE_OUTPUT" | grep -qF -- "$expect"; then
          MUST_REFUSE_PASS=$((MUST_REFUSE_PASS + 1))
          log MUST_REFUSE "PASS — member $label — exited 2, REFUSED TO JUDGE, named \"$expect\""
        else
          FAILURES+=("MUST_REFUSE member $label — guard exited $REFUSE_STATUS (expected 2, naming '$expect') — output: $REFUSE_OUTPUT")
          log MUST_REFUSE "FAIL — member $label — exit=$REFUSE_STATUS"
        fi
      fi
      restore_real_dist
    done

    # --- MUST_REFUSE 3: artifact present but implausibly small / missing
    #     the require(...) landmark a real build always carries. ---
    MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 1))
    printf '// tiny non-bundle content, no module imports at all\nconsole.log("x");\n' > "$REAL_DIST"
    if [ "$(wc -c < "$REAL_DIST")" -ge 1000 ] || grep -qF "require(" "$REAL_DIST"; then
      SETUP_FAILURES+=("MUST_REFUSE tiny-artifact — replacement did NOT land as a tiny, require()-free file — probe invalid")
      log MUST_REFUSE "FAIL — tiny-artifact — mutation did not land as intended"
    else
      run_guard_on_real_dist
      if [ "$REFUSE_STATUS" -eq 2 ] && echo "$REFUSE_OUTPUT" | grep -qF "REFUSING TO JUDGE" && echo "$REFUSE_OUTPUT" | grep -qF "does not look like a real built"; then
        MUST_REFUSE_PASS=$((MUST_REFUSE_PASS + 1))
        log MUST_REFUSE "PASS — tiny/non-bundle artifact — exited 2, REFUSED TO JUDGE, named it as not a real bundle"
      else
        FAILURES+=("MUST_REFUSE tiny-artifact — guard exited $REFUSE_STATUS (expected 2, naming 'does not look like a real built') — output: $REFUSE_OUTPUT")
        log MUST_REFUSE "FAIL — tiny-artifact — exit=$REFUSE_STATUS output=$REFUSE_OUTPUT"
      fi
    fi
    restore_real_dist

    # --- MUST_REFUSE 4: handler marker present, no opening `{` follows it
    #     anywhere in the text (truncate the artifact right at the marker). ---
    MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 1))
    python3 - "$REAL_DIST_BACKUP" "$REAL_DIST" "$HANDLER_MARKER" <<'PYEOF'
import sys
src, dst, marker = sys.argv[1], sys.argv[2], sys.argv[3]
with open(src) as f:
    text = f.read()
idx = text.index(marker)
truncated = text[: idx + len(marker)]
with open(dst, "w") as f:
    f.write(truncated)
PYEOF
    NO_BRACE_LANDED=1
    python3 - "$REAL_DIST" "$HANDLER_MARKER" <<'PYEOF' || NO_BRACE_LANDED=0
import sys
path, marker = sys.argv[1], sys.argv[2]
with open(path) as f:
    text = f.read()
idx = text.find(marker)
if idx == -1:
    sys.exit(1)  # marker itself did not land
if "{" in text[idx + len(marker):]:
    sys.exit(1)  # a brace still follows the marker — truncation missed
sys.exit(0)
PYEOF
    if [ "$NO_BRACE_LANDED" -ne 1 ]; then
      SETUP_FAILURES+=("MUST_REFUSE no-opening-brace — truncation did NOT land as intended (marker absent, or a brace still follows it) — probe invalid")
      log MUST_REFUSE "FAIL — no-opening-brace — mutation did not land as intended"
    else
      run_guard_on_real_dist
      if [ "$REFUSE_STATUS" -eq 2 ] && echo "$REFUSE_OUTPUT" | grep -qF "REFUSING TO JUDGE" && echo "$REFUSE_OUTPUT" | grep -qF "no opening"; then
        MUST_REFUSE_PASS=$((MUST_REFUSE_PASS + 1))
        log MUST_REFUSE "PASS — handler marker with no opening brace — exited 2, REFUSED TO JUDGE, named the unbound scope"
      else
        FAILURES+=("MUST_REFUSE no-opening-brace — guard exited $REFUSE_STATUS (expected 2) or did not name the missing brace — output: $REFUSE_OUTPUT")
        log MUST_REFUSE "FAIL — no-opening-brace — exit=$REFUSE_STATUS output=$REFUSE_OUTPUT"
      fi
    fi
    restore_real_dist

    # --- MUST_REFUSE 5: handler body opens but never closes before EOF
    #     (truncate the artifact right after the first `{` following the
    #     marker, so brace depth never returns to 0). ---
    MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 1))
    python3 - "$REAL_DIST_BACKUP" "$REAL_DIST" "$HANDLER_MARKER" <<'PYEOF'
import sys
src, dst, marker = sys.argv[1], sys.argv[2], sys.argv[3]
with open(src) as f:
    text = f.read()
markerIdx = text.index(marker)
braceIdx = text.index("{", markerIdx)
truncated = text[: braceIdx + 1]
with open(dst, "w") as f:
    f.write(truncated)
PYEOF
    if [ "$(tail -c 1 "$REAL_DIST")" != "{" ]; then
      SETUP_FAILURES+=("MUST_REFUSE unclosed-body — truncation did NOT land (file does not end on the opening brace) — probe invalid")
      log MUST_REFUSE "FAIL — unclosed-body — mutation did not land as intended"
    else
      run_guard_on_real_dist
      if [ "$REFUSE_STATUS" -eq 2 ] && echo "$REFUSE_OUTPUT" | grep -qF "REFUSING TO JUDGE" && echo "$REFUSE_OUTPUT" | grep -qF "never closes"; then
        MUST_REFUSE_PASS=$((MUST_REFUSE_PASS + 1))
        log MUST_REFUSE "PASS — handler body never closes — exited 2, REFUSED TO JUDGE, named the unbalanced scope"
      else
        FAILURES+=("MUST_REFUSE unclosed-body — guard exited $REFUSE_STATUS (expected 2) or did not name the unbalanced scope — output: $REFUSE_OUTPUT")
        log MUST_REFUSE "FAIL — unclosed-body — exit=$REFUSE_STATUS output=$REFUSE_OUTPUT"
      fi
    fi
    restore_real_dist

    # =======================================================================
    # TOKEN READER (task k171ya0nn2244kqjvv63fxq5558jjkyy) — the guard reads
    # text from PARSED tokens, never by pairing quote characters.
    #
    # CENSUS (derived, not remembered). Source: typescript's `ts.SyntaxKind`
    # enum (the `typescript` devDependency of this repo). Every TOKEN kind
    # whose enum name says it can carry or hide text, with its disposition:
    #   hides text (never judged, never pairs quotes)
    #     SingleLineCommentTrivia   `// ...`
    #     MultiLineCommentTrivia    `/* ... */` — a JSDoc `/** ... */` is one
    #     RegularExpressionLiteral  quotes inside a regex must not open a string
    #   carries text (judged)
    #     StringLiteral                   single- AND double-quoted
    #     NoSubstitutionTemplateLiteral   `` `text` ``
    #     TemplateHead / TemplateMiddle / TemplateTail   static segments of a
    #                                     template with substitutions
    #   carries no word (documented)
    #     NumericLiteral, BigIntLiteral
    #   not producible from a CJS bundle (the guard REFUSES if it meets one)
    #     JsxText, JsxTextAllWhiteSpaces, JSDocCommentTextToken,
    #     NonTextFileMarkerTrivia
    # The probe re-derives the enum's token kinds on every run and FAILS
    # LOUDLY if the enum holds a text-bearing kind this census does not name.
    #
    # Mutations are injected into REAL bundle lines the probe did not write:
    # after the first, a middle, and the last `var <name> = require(...)` line
    # of the clean build, found by pattern. Landing is asserted by grep (and
    # by the anchor line sitting immediately before the injection) BEFORE any
    # verdict is read. The probe resolves everything from its own location:
    # no absolute path, no assumed branch, no ambient identity.
    # =======================================================================
    TOKEN_CENSUS_KINDS="SingleLineCommentTrivia MultiLineCommentTrivia NonTextFileMarkerTrivia NumericLiteral BigIntLiteral StringLiteral JsxText JsxTextAllWhiteSpaces RegularExpressionLiteral NoSubstitutionTemplateLiteral TemplateHead TemplateMiddle TemplateTail JSDocCommentTextToken"
    MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
    census_drift="$(cd "$REPO_ROOT" && node -e '
      const ts = require("typescript");
      const census = new Set(process.argv[1].split(" "));
      const S = ts.SyntaxKind;
      const derived = Object.keys(S).filter((n) => typeof S[n] === "number" && !/^(First|Last)/.test(n) && S[n] < S.FirstNode && /Literal|Template|Text|Comment/.test(n));
      const missing = derived.filter((n) => !census.has(n));
      const stale = [...census].filter((n) => typeof S[n] !== "number");
      if (derived.length === 0) { console.log("derived zero kinds from ts.SyntaxKind"); process.exit(0); }
      if (missing.length || stale.length) console.log("not in census: [" + missing.join(" ") + "] ; not in enum: [" + stale.join(" ") + "]");
    ' "$TOKEN_CENSUS_KINDS" 2>&1)"
    if [ -n "$census_drift" ]; then
      SETUP_FAILURES+=("MUST_BLOCK token census — typescript's SyntaxKind and the probe's census disagree: $census_drift")
      log MUST_BLOCK "FAIL — token census drift: $census_drift"
    else
      MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
      log MUST_BLOCK "PASS — token census matches ts.SyntaxKind (every text-bearing token kind named)"
    fi

    # Real anchors: first / middle / last top-level `var x = require(...)` line.
    mapfile -t TOKEN_ANCHORS < <(python3 - "$REAL_DIST_BACKUP" <<'PYEOF'
import re, sys
lines = open(sys.argv[1]).read().split("\n")
idx = [i for i, l in enumerate(lines) if re.match(r"^var [A-Za-z0-9_$]+ = require\(", l)]
if len(idx) < 3:
    sys.exit(0)
for i in (idx[0], idx[len(idx) // 2], idx[-1]):
    print(i + 1)
PYEOF
)
    if [ "${#TOKEN_ANCHORS[@]}" -ne 3 ]; then
      SETUP_FAILURES+=("MUST_BLOCK/MUST_PASS token reader — fewer than 3 real \`var x = require(...)\` anchor lines in the clean bundle — probe invalid")
      MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 7)); MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 5)); MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 2))
    else
      # Subjects are DERIVED, never typed: each slot's phrase is two `zq`
      # nonces (not words of any language), the first TitleCased so the phrase
      # reads as prose to PASS A. A nonce is used only when the shared
      # predicate subject_sites (substring mode) proves it absent from `src`
      # and from the clean baseline bundle; a slot with no usable nonce
      # refuses the probe, naming the slot.
      TOK_OK=true
      declare -A TOKW
      for slot in 1 2 3 4 5 6 7 8; do
        TOKW[$slot]=""
        for letter in a b c d e f g h; do
          n="zqtok${slot}${letter}"
          rc1=0; subject_sites substring "Z${n:1}" >/dev/null || rc1=$?
          rc2=0; subject_sites substring "${n}w" >/dev/null || rc2=$?
          if [ "$rc1" -gt 1 ] || [ "$rc2" -gt 1 ]; then
            SETUP_FAILURES+=("MUST_BLOCK token reader — could not prove nonce \"$n\" absent (subject_sites exit $rc1/$rc2) — probe invalid")
            TOK_OK=false
            break
          fi
          if [ "$rc1" -eq 0 ] && [ "$rc2" -eq 0 ]; then TOKW[$slot]="Z${n:1} ${n}w"; break; fi
        done
        if [ -z "${TOKW[$slot]}" ]; then
          SETUP_FAILURES+=("MUST_BLOCK token reader — word slot $slot: every nonce zqtok${slot}[a-h] already exists in the material — probe refuses (a subject it does not control proves nothing)")
          TOK_OK=false
        fi
      done
      # Template-with-substitution needs three distinct multi-word segments.
      TPL_A="${TOKW[4]}"; TPL_B="${TOKW[5]}"; TPL_C="${TOKW[6]}"
      # Each case: label | anchor index (0-2) | injected text. Placeholders are bash-expanded here.
      NL=$'\n'
      TOK_BLOCK_LABELS=("single-quoted string" "double-quoted string" "template literal (no substitution)" "template with substitution (head/middle/tail)" "single-quoted word hidden between two // comment apostrophes" "double-quoted word hidden between two // comment quotes" "single-quoted word hidden between two JSDoc apostrophes")
      TOK_BLOCK_ANCHOR=(0 1 2 0 1 2 0)
      TOK_BLOCK_TEXT=(
        "var zqtokSq = '${TOKW[1]}';"
        "var zqtokDq = \"${TOKW[2]}\";"
        "var zqtokTpl = \`${TOKW[3]}\`;"
        "var zqtokSub = \`${TPL_A} \${zqtokSq} ${TPL_B} \${zqtokDq} ${TPL_C}\`;"
        "// the column's width${NL}var zqtokHid = '${TOKW[7]}';${NL}// the user's tab"
        "// say \"hi${NL}var zqtokHidD = \"${TOKW[8]}\";${NL}// bye\""
        "/** the column's width */${NL}var zqtokHidJ = '${TOKW[1]} two';${NL}/** the user's tab */"
      )
      # Words each case must name (all of them).
      TOK_BLOCK_NAMES=("${TOKW[1]}" "${TOKW[2]}" "${TOKW[3]}" "${TPL_A}|${TPL_B}|${TPL_C}" "${TOKW[7]}" "${TOKW[8]}" "${TOKW[1]} two")
      TOK_PASS_LABELS=("apostrophe in a // comment beside a new single-quoted string" "apostrophe in a /* */ comment beside a new single-quoted string" "apostrophe in a JSDoc /** */ beside a new single-quoted string" "quotes inside a regex literal beside a new string" "apostrophe in a same-line trailing // comment beside a new single-quoted string")
      TOK_PASS_ANCHOR=(0 1 2 0 1)
      TOK_PASS_TEXT=(
        "// The column's width${NL}var zqtokPa = 'ok';${NL}var zqtokPb = 'x';"
        "/* The user's tab */ var zqtokPc = 'ok'; var zqtokPd = 'x';"
        "/**${NL} * The user's tab${NL} */${NL}var zqtokPe = 'ok';${NL}var zqtokPf = 'x';"
        "var zqtokRe = /[\"'\`]|it's 'a/g; var zqtokPg = 'ok';"
        "var zqtokPh = 1; // The user's tab${NL}var zqtokPi = 'x';"
      )
      TOK_PASS_NEEDLE=("var zqtokPb = 'x';" "var zqtokPd = 'x';" "var zqtokPf = 'x';" "var zqtokPg = 'ok';" "var zqtokPi = 'x';")

      # inject_after <anchorLine> <text> : writes the real-bundle copy with <text> inserted AFTER the anchor line.
      inject_after() {
        python3 - "$REAL_DIST_BACKUP" "$REAL_DIST" "$1" "$2" <<'PYEOF'
import sys
src, dst, anchor, text = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
lines = open(src).read().split("\n")
lines[anchor:anchor] = text.split("\n")
open(dst, "w").write("\n".join(lines))
PYEOF
      }
      # landed <anchorLine> <firstInjectedLine> : the anchor line is immediately followed by the injection, and the anchor is real.
      landed() {
        local anchor="$1" first="$2" real
        real="$(sed -n "${anchor}p" "$REAL_DIST_BACKUP")"
        [ -n "$real" ] || return 1
        [ "$(sed -n "${anchor}p" "$REAL_DIST")" = "$real" ] || return 1
        [ "$(sed -n "$((anchor + 1))p" "$REAL_DIST")" = "$first" ] || return 1
        grep -qF -- "$first" "$REAL_DIST"
      }

      for i in "${!TOK_BLOCK_LABELS[@]}"; do
        MUST_BLOCK_TOTAL=$((MUST_BLOCK_TOTAL + 1))
        label="${TOK_BLOCK_LABELS[$i]}"; anchor="${TOKEN_ANCHORS[${TOK_BLOCK_ANCHOR[$i]}]}"; text="${TOK_BLOCK_TEXT[$i]}"
        first="${text%%$'\n'*}"
        if [ "$TOK_OK" != true ]; then continue; fi
        inject_after "$anchor" "$text"
        if ! landed "$anchor" "$first"; then
          SETUP_FAILURES+=("MUST_BLOCK token $label — mutation did NOT land after real line $anchor — probe invalid")
          log MUST_BLOCK "FAIL — token $label — mutation did not land"
        else
          run_guard_on_real_dist
          named=true
          IFS='|' read -ra want <<< "${TOK_BLOCK_NAMES[$i]}"
          for w in "${want[@]}"; do
            echo "$REFUSE_OUTPUT" | grep -qF -- "$w" || named=false
          done
          if [ "$REFUSE_STATUS" -eq 1 ] && [ "$named" = true ]; then
            MUST_BLOCK_PASS=$((MUST_BLOCK_PASS + 1))
            log MUST_BLOCK "PASS — token $label (after real bundle line $anchor) — exit 1, guard named \"${TOK_BLOCK_NAMES[$i]}\""
          else
            FAILURES+=("MUST_BLOCK token $label — guard exited $REFUSE_STATUS (expected 1) or did not name \"${TOK_BLOCK_NAMES[$i]}\" — output: $REFUSE_OUTPUT")
            log MUST_BLOCK "FAIL — token $label — exit=$REFUSE_STATUS"
          fi
        fi
        restore_real_dist
      done
      # A failed word derivation is a refusal that must still be counted against the totals.
      if [ "$TOK_OK" != true ]; then log MUST_BLOCK "FAIL — token reader word derivation — see FAILURES"; fi

      for i in "${!TOK_PASS_LABELS[@]}"; do
        MUST_PASS_TOTAL=$((MUST_PASS_TOTAL + 1))
        label="${TOK_PASS_LABELS[$i]}"; anchor="${TOKEN_ANCHORS[${TOK_PASS_ANCHOR[$i]}]}"; text="${TOK_PASS_TEXT[$i]}"
        first="${text%%$'\n'*}"
        inject_after "$anchor" "$text"
        if ! landed "$anchor" "$first" || ! grep -qF -- "${TOK_PASS_NEEDLE[$i]}" "$REAL_DIST"; then
          SETUP_FAILURES+=("MUST_PASS token $label — mutation did NOT land after real line $anchor — probe invalid")
          log MUST_PASS "FAIL — token $label — mutation did not land"
        else
          run_guard_on_real_dist
          if [ "$REFUSE_STATUS" -eq 0 ] && ! echo "$REFUSE_OUTPUT" | grep -q '^  - '; then
            MUST_PASS_PASS=$((MUST_PASS_PASS + 1))
            log MUST_PASS "PASS — token: $label (after real bundle line $anchor) — exit 0, no offender"
          else
            FAILURES+=("MUST_PASS token $label — guard exited $REFUSE_STATUS (expected 0) — output: $REFUSE_OUTPUT")
            log MUST_PASS "FAIL — token: $label — exit=$REFUSE_STATUS"
          fi
        fi
        restore_real_dist
      done

      # REFUSE pole: an unparseable bundle is named and refused, never judged.
      MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 1))
      anchor="${TOKEN_ANCHORS[0]}"
      inject_after "$anchor" "var zqtokBroken = ;"
      if ! landed "$anchor" "var zqtokBroken = ;"; then
        SETUP_FAILURES+=("MUST_REFUSE unparseable bundle — mutation did NOT land — probe invalid")
        log MUST_REFUSE "FAIL — unparseable bundle — mutation did not land"
      else
        run_guard_on_real_dist
        if [ "$REFUSE_STATUS" -eq 2 ] && echo "$REFUSE_OUTPUT" | grep -qF "REFUSING TO JUDGE" && echo "$REFUSE_OUTPUT" | grep -qF "could not parse" && echo "$REFUSE_OUTPUT" | grep -qF "line $((anchor + 1))"; then
          MUST_REFUSE_PASS=$((MUST_REFUSE_PASS + 1))
          log MUST_REFUSE "PASS — unparseable bundle — exited 2, REFUSED TO JUDGE, named the parse failure at line $((anchor + 1))"
        else
          FAILURES+=("MUST_REFUSE unparseable bundle — guard exited $REFUSE_STATUS (expected 2, naming 'could not parse' at line $((anchor + 1))) — output: $REFUSE_OUTPUT")
          log MUST_REFUSE "FAIL — unparseable bundle — exit=$REFUSE_STATUS"
        fi
      fi
      restore_real_dist

      # REFUSE pole: a text-bearing token kind the guard does not judge
      # (JsxText: a bundle still holding JSX was not built by this repo's
      # build) is named and refused, never skipped.
      MUST_REFUSE_TOTAL=$((MUST_REFUSE_TOTAL + 1))
      anchor="${TOKEN_ANCHORS[1]}"
      inject_after "$anchor" "var zqtokJsx = <b>zqtokjsx</b>;"
      if ! landed "$anchor" "var zqtokJsx = <b>zqtokjsx</b>;"; then
        SETUP_FAILURES+=("MUST_REFUSE JsxText token — mutation did NOT land — probe invalid")
        log MUST_REFUSE "FAIL — JsxText token — mutation did not land"
      else
        run_guard_on_real_dist
        if [ "$REFUSE_STATUS" -eq 2 ] && echo "$REFUSE_OUTPUT" | grep -qF "REFUSING TO JUDGE" && echo "$REFUSE_OUTPUT" | grep -qF "JsxText"; then
          MUST_REFUSE_PASS=$((MUST_REFUSE_PASS + 1))
          log MUST_REFUSE "PASS — JsxText token in the bundle — exited 2, REFUSED TO JUDGE, named the kind JsxText"
        else
          FAILURES+=("MUST_REFUSE JsxText token — guard exited $REFUSE_STATUS (expected 2, naming 'JsxText') — output: $REFUSE_OUTPUT")
          log MUST_REFUSE "FAIL — JsxText token — exit=$REFUSE_STATUS"
        fi
      fi
      restore_real_dist

      # Restoration of the artifact the token cases mutated.
      if cmp -s "$REAL_DIST" "$REAL_DIST_BACKUP"; then
        log INFO "token cases: dist/index.cjs restored byte-for-byte (cmp clean)"
      else
        SETUP_FAILURES+=("token cases — dist/index.cjs differs from its backup after restore")
      fi
    fi
  fi
fi

# ---------------------------------------------------------------------------
# Restoration proof — the INVOKING worktree, never the scratch clone, must
# be untouched by this probe.
# ---------------------------------------------------------------------------
cd "$REPO_ROOT"
POST_PROBE_DIFF="$(git diff --stat)"

echo ""
echo "==================== PROBE SUMMARY ===================="
echo "Baseline offender count on clean $BASE (guard expected RED — known, un-fixed offenders): ${BASELINE_COUNT:-N/A}"
echo "MUST_BLOCK:  $MUST_BLOCK_PASS/$MUST_BLOCK_TOTAL"
echo "MUST_PASS:   $MUST_PASS_PASS/$MUST_PASS_TOTAL"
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

probe_finish

echo ""
echo "ALL TRIPOLAR CASES PASSED (MUST_BLOCK / MUST_PASS / MUST_REFUSE) — false positives: 0"
