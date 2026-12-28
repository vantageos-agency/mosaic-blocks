#!/usr/bin/env bash
# probe-exit-states.sh — the other probes end in one of three states, and this
# one proves it by running them:
#   0  every case was judged and the guard behaved
#   1  a case was judged and the guard did not behave
#   2  could not judge: a setup step failed, and the output names the step
#
# Why: a clone, an install or a build that fails says nothing about the guard.
# Exiting 1 there reads as "the guard did not bite" and sends the reader to the
# wrong file.
#
# SETUP cases (expected exit 2): one command of the probe's setup is made to exit
# 1 by a shim placed first on PATH. The exit code is deliberately 1, the code a
# failed verdict uses, so a probe that passes it on is caught.
# BITE cases (expected exit 1): every refusal of the guard under test exits 0.
#
# Each case runs in its own detached worktree, with this checkout's scripts/
# copied in, so a run never touches the caller's tree. The registry.json probe
# commits into the shared object store, so its cases run alone, after the others.
#
# Not here: a BITE case for probe-no-hardcoded-words-guard.sh, which rebuilds the
# package some fifteen times. It ends through the same probe_finish as the rest.
#
# Usage: bash scripts/tests/probe-exit-states.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# shellcheck source=scripts/tests/lib/probe-exit.sh
source "$ROOT/scripts/tests/lib/probe-exit.sh"

probe_step "scratch directory"
WORK="$(mktemp -d)"
probe_cleanup() {
  local tree
  for tree in "$WORK"/trees/*; do
    if [ -d "$tree" ]; then git -C "$ROOT" worktree remove --force "$tree" >/dev/null 2>&1 || true; fi
  done
  rm -rf "$WORK"
}
mkdir "$WORK/trees" "$WORK/verdicts" "$WORK/shims"

probe_step "shims"
# FAIL_ON / FAKE_ON are globs matched against "<tool> <arguments>".
for tool in git npx python3 mktemp cp; do
  real="$(command -v "$tool")"
  cat >"$WORK/shims/$tool" <<SHIM
#!/usr/bin/env bash
call="$tool \$*"
# shellcheck disable=SC2053
if [ -n "\${FAIL_ON:-}" ] && [[ "\$call" == \$FAIL_ON ]]; then
  echo "injected failure: \$call" >&2
  exit 1
fi
# shellcheck disable=SC2053
if [ -n "\${FAKE_ON:-}" ] && [[ "\$call" == \$FAKE_ON ]]; then exit 0; fi
exec "$real" "\$@"
SHIM
  chmod +x "$WORK/shims/$tool"
done

cores="$(nproc)"
MAX_JOBS=$((cores < 4 ? cores : 4))
case_count=0
TREE=""

new_case() { # sets TREE: a detached worktree carrying this checkout's scripts/
  case_count=$((case_count + 1))
  probe_step "worktree of case $case_count"
  TREE="$WORK/trees/$case_count"
  git -C "$ROOT" worktree add --quiet --detach "$TREE" HEAD
  cp -R "$ROOT/scripts/." "$TREE/scripts/"
  ln -s "$ROOT/node_modules" "$TREE/node_modules"
}

judge() { # label tree probe want needle
  local label="$1" tree="$2" probe="$3" want="$4" needle="$5" out code=0
  out="$(cd "$tree" && bash "scripts/tests/$probe" 2>&1)" || code=$?
  if [ "$code" -ne "$want" ]; then
    echo "FAIL $label: exit $code, expected $want"
    tail -5 <<<"$out" | sed 's/^/    /'
  elif ! grep -qF -- "$needle" <<<"$out"; then
    echo "FAIL $label: exit $code but the output does not say: $needle"
    tail -5 <<<"$out" | sed 's/^/    /'
  else
    echo "OK $label: exit $code"
  fi
}

run_case() { # judge's arguments
  while [ "$(jobs -rp | wc -l)" -ge "$MAX_JOBS" ]; do wait -n || true; done
  judge "$@" >"$WORK/verdicts/$(printf '%03d' "$case_count")" 2>&1 &
}

setup_case() { # probe step fail-glob [fake-glob]
  new_case
  PATH="$WORK/shims:$PATH" FAIL_ON="$3" FAKE_ON="${4:-}" \
    run_case "SETUP $1 [$2]" "$TREE" "probe-$1.sh" 2 "could not judge — STEP $2"
}

bite_case() { # probe guard-file
  new_case
  if [ ! -f "$TREE/scripts/$2" ]; then could_not_judge "scripts/$2 does not exist"; fi
  # Only its refusals are removed: a probe may also read or import the guard's source.
  sed -i -E 's/process\.exit\([12]\)/process.exit(0)/; s/process\.exitCode = [12]/process.exitCode = 0/' "$TREE/scripts/$2"
  if cmp -s "$ROOT/scripts/$2" "$TREE/scripts/$2"; then could_not_judge "scripts/$2 has no refusal to remove"; fi
  run_case "BITE $1" "$TREE" "probe-$1.sh" 1 "FAILURES"
}

# ── SETUP: the four probes that replay history in a clone ────────────────────
for probe in no-hardcoded-words-guard pr-title-matches-diff release-artifacts-guard skills-standard-guard; do
  setup_case "$probe" "source repository" "git *--git-common-dir*"
  setup_case "$probe" "scratch directory" "mktemp*"
  setup_case "$probe" "clone" "git clone *"
  setup_case "$probe" "fetch" "git *fetch *"
  setup_case "$probe" "base commit" "git *rev-parse --verify*"
  setup_case "$probe" "guard copy" "cp *guard.mjs*"
done
setup_case no-hardcoded-words-guard "pnpm version" "npx *--version*"
setup_case no-hardcoded-words-guard "install" "npx * install *"
setup_case no-hardcoded-words-guard "baseline build" "npx * build" "npx * install *"

# ── SETUP: the others ────────────────────────────────────────────────────────
setup_case theme-tokens-declared-guard "scratch directory" "mktemp*"
setup_case theme-tokens-declared-guard "copy of src/" "cp -R *"
setup_case sandbox-lockfile-drift "scratch directory" "mktemp*"
setup_case sandbox-lockfile-drift "fixtures" "cp *package.json*"
setup_case derive-pr-url-resolution "scratch directory" "mktemp*"
setup_case derive-pr-url-resolution "extraction of the workflow step" "python3 *"
new_case
MOSAIC_REGISTRY_BASE="https://registry.invalid.localhost" \
  run_case "SETUP derive-next-version [npm registry]" "$TREE" probe-derive-next-version.sh 2 \
  "could not judge — STEP npm registry"

# ── BITE ─────────────────────────────────────────────────────────────────────
bite_case pr-title-matches-diff pr-title-matches-diff-guard.mjs
bite_case release-artifacts-guard release-artifacts-guard.mjs
bite_case skills-standard-guard skills-standard-guard.mjs
bite_case theme-tokens-declared-guard theme-tokens-declared-guard.mjs
bite_case sandbox-lockfile-drift check-sandbox-lockfile.mjs
bite_case derive-next-version derive-next-version.mjs
new_case
sed -i 's/gh pr merge/true pr merge/' "$TREE/.github/workflows/ci.yml"
if ! grep -qF 'true pr merge' "$TREE/.github/workflows/ci.yml"; then
  could_not_judge "the workflow step was not changed"
fi
run_case "BITE derive-pr-url-resolution" "$TREE" probe-derive-pr-url-resolution.sh 1 "FAILURES"

# ── registry.json, alone ─────────────────────────────────────────────────────
wait
setup_case registry-json-derive "registry.json snapshot" "git diff --stat *"
wait
setup_case registry-json-derive "hand-edit worktree" "git *worktree add *"
wait
bite_case registry-json-derive registry-json-derive.mjs
wait

probe_step "accounting"
cat "$WORK"/verdicts/*
ok_count="$(cat "$WORK"/verdicts/* | grep -c '^OK ' || true)"
echo ""
if [ "$ok_count" -ne "$case_count" ]; then
  FAILURES+=("$ok_count of $case_count probe runs ended in the expected state")
fi
probe_finish
echo "probe-exit-states: OK ($ok_count/$case_count cases)"
