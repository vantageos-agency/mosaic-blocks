# shellcheck shell=bash
# probe-exit.sh — how every probe of this directory ends. Sourced, never run.
#
#   0  every case was judged and the guard behaved
#   1  a case was judged and the guard did not behave        -> FAILURES
#   2  could not judge: a setup step failed, named in the output -> SETUP_FAILURES
#
# Exit 1 leaves through probe_finish only. Any other non-zero way out (a command
# failing under `set -e`, an unset variable, an explicit `exit`) happened before
# the probe could conclude: the EXIT trap turns it into 2 and names the step.
#
# A probe sources this file, names its setup steps with probe_step, records each
# case in FAILURES or SETUP_FAILURES, defines probe_cleanup when it has something
# to clean, and calls probe_finish once, at the end.

FAILURES=()
SETUP_FAILURES=()
PROBE_STEP="start"
PROBE_CONCLUDED=""

probe_step() { PROBE_STEP="$1"; }

probe_cleanup() { :; }

could_not_judge() { # reason
  echo "$(basename "$0"): $1" >&2
  exit 2
}

probe_on_exit() { # status command
  local status="$1" command="$2"
  trap - EXIT
  set +e
  probe_cleanup
  if [ "$status" -ne 0 ] && [ -z "$PROBE_CONCLUDED" ]; then
    echo "$(basename "$0"): could not judge — STEP $PROBE_STEP failed (exit $status at: ${command%%$'\n'*}). This is not a verdict on the guard." >&2
    status=2
  fi
  exit "$status"
}
trap 'probe_on_exit "$?" "$BASH_COMMAND"' EXIT

# Prints what was recorded and exits 1 or 2; returns when nothing was. A failed
# verdict wins over a setup failure: it was observed, whatever else could not be.
probe_finish() {
  local entry
  if [ "${#FAILURES[@]}" -gt 0 ]; then
    echo ""
    echo "FAILURES (${#FAILURES[@]}):"
    for entry in "${FAILURES[@]}"; do echo -e "  - $entry"; done
  fi
  if [ "${#SETUP_FAILURES[@]}" -gt 0 ]; then
    echo ""
    echo "COULD NOT JUDGE (${#SETUP_FAILURES[@]}):"
    for entry in "${SETUP_FAILURES[@]}"; do echo -e "  - $entry"; done
  fi
  PROBE_CONCLUDED=1
  if [ "${#FAILURES[@]}" -gt 0 ]; then exit 1; fi
  if [ "${#SETUP_FAILURES[@]}" -gt 0 ]; then exit 2; fi
}
