#!/usr/bin/env node
/**
 * ci-gate.mjs — the review gate command: every step of the gate job of
 * .github/workflows/ci.yml (job `ci`, "Gates"), in order, in one run.
 *
 * GitHub Actions is off on this repository, so the gate runs in a Boat sandbox
 * and reviewers run and cite THIS command (`pnpm ci:gate`).
 *
 * NO STEP LIST LIVES HERE. The steps are read from ci.yml at run time through
 * scripts/gate-local.mjs (`buildPlan`), the parser that already reads that
 * workflow: a step added to, removed from or renamed in the gate job is in the
 * next run with no edit to this file, so the two cannot drift. Anything in the
 * workflow that parser cannot interpret refuses (exit 2), naming it.
 *
 * OUTPUT, one line per step of the job, in workflow order:
 *   STEP <n> <name> exit=<code>     the step ran; <code> is its exit status
 *   SKIPPED <name> — <reason>       the step did not run; the reason is
 *                                   gate-local's SKIP_RULES (an action, a
 *                                   secret, a CI-only event) or a missing host
 *                                   prerequisite (PRECONDITIONS: browsers)
 * then `CI-GATE: <passed>/<total> steps passed`, total = every step of the job.
 * A failing step does not stop the run: every step runs.
 *
 * EXIT: 1 if any step failed; else 2 if a step could not run for a missing host
 * prerequisite (the gate cannot judge that step); else 0. A step skipped by a
 * SKIP_RULE (no local equivalent by construction) does not change the exit.
 *
 * Usage:
 *   pnpm ci:gate [--base <ref>] [--workflow <file>] [--install-browsers]
 *   --base defaults to origin/main (the PR-conditioned guards diff against it).
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GateLocalError, PRECONDITIONS, buildPlan, emulatedEvents } from "./gate-local.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GATE_JOB = "ci";

function parseArgs(argv) {
  const opts = {
    base: "origin/main",
    workflow: ".github/workflows/ci.yml",
    installBrowsers: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--install-browsers") opts.installBrowsers = true;
    else if (a === "--base" || a === "--workflow") {
      const v = argv[i + 1];
      if (!v || v.startsWith("--")) throw new GateLocalError(`${a} needs a value`);
      opts[a.slice(2)] = v;
      i++;
    } else throw new GateLocalError(`unknown argument: ${a}`);
  }
  return opts;
}

function main(argv) {
  const opts = parseArgs(argv);
  const { base, contexts } = emulatedEvents({ base: opts.base, root: REPO_ROOT });
  const plan = buildPlan(readFileSync(resolve(REPO_ROOT, opts.workflow), "utf8"), {
    contexts,
    base,
    installBrowsers: opts.installBrowsers,
    scriptsFor: (cwd) => {
      const pkg = resolve(REPO_ROOT, cwd, "package.json");
      return existsSync(pkg) ? (JSON.parse(readFileSync(pkg, "utf8")).scripts ?? {}) : {};
    },
  });
  const job = plan.find((j) => j.jobId === GATE_JOB);
  if (!job) {
    throw new GateLocalError(
      `${opts.workflow} has no job \`${GATE_JOB}\` (jobs: ${plan.map((j) => j.jobId).join(", ")})`,
    );
  }

  let passed = 0;
  const failed = [];
  const couldNotRun = [];
  for (const step of job.steps) {
    if (step.skip) {
      console.log(`SKIPPED ${step.name} — ${step.skip.reason}`);
      continue;
    }
    if (step.precondition) {
      const pre = PRECONDITIONS.find((p) => p.id === step.precondition.id);
      const gap = pre.check(step.precondition.need, resolve(REPO_ROOT, step.cwd));
      if (gap) {
        console.log(`SKIPPED ${step.name} — could not run on this host: ${gap}`);
        couldNotRun.push(step.name);
        continue;
      }
    }
    console.log(`--- running STEP ${step.index} ${step.name}`);
    const r = spawnSync("bash", ["-e", "-c", step.run], {
      cwd: resolve(REPO_ROOT, step.cwd),
      env: { ...process.env, ...step.env },
      stdio: "inherit",
    });
    const code = r.status ?? 1;
    console.log(`STEP ${step.index} ${step.name} exit=${code}`);
    if (code === 0) passed++;
    else failed.push(`${step.index} ${step.name}`);
  }

  console.log(`\nCI-GATE: ${passed}/${job.steps.length} steps passed`);
  for (const f of failed) console.log(`  FAILED: STEP ${f}`);
  for (const c of couldNotRun) console.log(`  COULD-NOT-RUN: ${c}`);
  if (failed.length > 0) return 1;
  return couldNotRun.length > 0 ? 2 : 0;
}

try {
  process.exit(main(process.argv.slice(2)));
} catch (err) {
  if (err instanceof GateLocalError) {
    console.error(`ci:gate REFUSES TO RUN — ${err.message}`);
    process.exit(2);
  }
  throw err;
}
