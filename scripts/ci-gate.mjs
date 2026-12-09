#!/usr/bin/env node
/**
 * ci-gate.mjs — the review gate command: every step of the gate job of
 * .github/workflows/ci.yml (job `ci`, "Gates"), in order, in one run, AS ONE
 * NAMED CI EVENT WOULD RUN IT.
 *
 * GitHub Actions is off on this repository, so the gate runs in a Boat sandbox
 * and reviewers run and cite THIS command (`pnpm ci:gate`).
 *
 * NO STEP LIST LIVES HERE. The steps are read from ci.yml at run time through
 * scripts/gate-local.mjs (`buildPlan`, with `deferEvent`), the parser that
 * already reads that workflow: a step added to, removed from or renamed in the
 * gate job is in the next run with no edit to this file. Anything in the
 * workflow that parser cannot interpret refuses (exit 2), naming it.
 *
 * ── THE EVENT. A run reproduces exactly one CI event, and the reviewer names it:
 *
 *   pnpm ci:gate --event pull_request --pr <n>
 *       head/base sha and title from `gh pr view <n> --json headRefOid,baseRefOid,title`;
 *       github.ref = refs/pull/<n>/merge
 *   pnpm ci:gate --event pull_request --base <sha> --head <sha> --title <str>
 *       the same values given explicitly (where `gh` is absent, e.g. in Boat);
 *       github.ref is then NOT known — an `if:` or step that reads it refuses
 *   pnpm ci:gate --event push --ref refs/heads/main
 *
 * No `--event`: exit 2 with the usage line. --head must be the checked-out
 * HEAD (exit 2 otherwise). Other flags: --workflow <file>, --install-browsers,
 * --list (print the plan, run nothing, fetch nothing).
 *
 * ── `if:` GRAMMAR — DERIVED from the gate job of ci.yml
 *    (`grep -n 'if:' .github/workflows/ci.yml`, job `ci` only — the
 *    derive-release-artifacts job is not part of this gate):
 *      github.event_name == 'pull_request'
 *      github.event_name == 'push' && github.ref == 'refs/heads/main'
 *    Implemented exactly that: `<path> == '<literal>'` joined by `&&`, evaluated
 *    left to right with short-circuit, `<path>` in CONTEXT_PATHS below; `==`
 *    compares ignoring case, as GitHub's expressions do. Any other
 *    form (`!=`, `||`, `!`, parentheses, a function, a bare path, another
 *    context) -> exit 2 naming the step and the expression. A false condition
 *    prints `SKIPPED <name> — if: <expr> is false for event <e>`.
 *
 * ── `${{ }}` REFERENCES — DERIVED from the gate job of ci.yml
 *    (`grep -on '\${{[^}]*}}' .github/workflows/ci.yml`, job `ci` only):
 *      github.event.pull_request.head.sha
 *      github.event.pull_request.base.sha
 *      github.event.pull_request.title
 *    plus the two paths the `if:` set reads (github.event_name, github.ref).
 *    Substituted in the run and env of every step that runs. A reference outside
 *    CONTEXT_PATHS in a step the SKIP_RULES did not already skip -> exit 2 naming
 *    it; a known reference the event was not given (e.g. the PR title under
 *    `push`) in a step that runs -> exit 2 naming it.
 *
 * ── HISTORY. Before any step runs: `origin/main` must exist, the PR base sha
 *    must be present, HEAD must share a merge base with origin/main and with the
 *    base, and every `*_REF` env value a running step receives (the guards' base
 *    and head refs, `HEAD^`) must resolve to a commit. If not, it fetches main
 *    (and the head and base shas) from the repository's own remote — `git remote
 *    get-url origin`, else package.json `repository` — at --depth 50, 200, 1000,
 *    5000, then --unshallow (a complete repository gets one full fetch, never a
 *    --depth that would make it shallow). Still missing -> exit 2 naming the refs.
 *    When the job's actions/checkout step says `fetch-depth: 0` (ci.yml's does),
 *    CI's steps see the FULL history — the guard probes read historical commits
 *    far behind the merge base — so a shallow checkout is also a gap, fetched
 *    straight with --unshallow. A guard never fails on "no merge base".
 *
 * ── CHECKOUT. The steps run on a detached HEAD at the commit already checked out
 *    (--head), as CI's checkout of a PR is. It does not by itself let a probe that
 *    clones the checkout fetch `+refs/heads/*:refs/heads/*`: `git clone` of a
 *    detached checkout still checks out the branch pointing at that commit, and
 *    the fetch into it is refused — the probes fetch with --update-head-ok for
 *    that, and exit 2 when the fetch fails. A tracked file with
 *    uncommitted changes refuses (exit 2) before anything moves. A tracked file a
 *    step rewrote (the Sandbox build regenerates sandbox/next-env.d.ts) is put
 *    back to --head first (`CHECKOUT: restored N file(s) rewritten by steps: ...`,
 *    N=0 included), so a second run in the same checkout is not refused; untracked
 *    files are never touched. The caller's
 *    branch (or detached sha) is restored at the end — after a failing step, a
 *    refusal, or SIGINT/SIGTERM/SIGHUP (exit 128+n); a restore that fails is
 *    printed with the command that finishes it, and never reads as exit 0.
 *
 * OUTPUT, one line per step of the job, in workflow order:
 *   STEP <n> <name> exit=<code>     the step ran; <code> is its exit status
 *   SKIPPED <name> — <reason>       an `if:` false for the event, a SKIP_RULE of
 *                                   gate-local (an action, a secret...), or a
 *                                   missing host prerequisite (browsers)
 * then `CI-GATE: <passed>/<total> steps passed`, total = every step of the job.
 * A failing step does not stop the run: every step runs.
 *
 * EXIT: 1 if any step failed; else 2 if a step could not run for a missing host
 * prerequisite, or the run refused (bad arguments, an expression outside the
 * grammar, a missing input, unreachable history); else 0. A step skipped by its
 * `if:` or by a SKIP_RULE does not change the exit.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GateLocalError, PRECONDITIONS, buildPlan } from "./gate-local.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GATE_JOB = "ci";

/** Every context path an `if:` or a `${{ }}` may read — see the header for its derivation. */
export const CONTEXT_PATHS = [
  "github.event_name",
  "github.ref",
  "github.event.pull_request.head.sha",
  "github.event.pull_request.base.sha",
  "github.event.pull_request.title",
];

const USAGE =
  "usage: pnpm ci:gate --event pull_request (--pr <n> | --base <sha> --head <sha> --title <str>) " +
  "| --event push --ref refs/heads/main   [--workflow <file>] [--install-browsers] [--list]";

const MAIN_REFSPEC = "+refs/heads/main:refs/remotes/origin/main";
const DEPTHS = [50, 200, 1000, 5000];
const SHA = /^[0-9a-f]{40}$/;

function parseArgs(argv) {
  const opts = { workflow: ".github/workflows/ci.yml", installBrowsers: false, list: false };
  const valued = new Set(["--event", "--pr", "--base", "--head", "--title", "--ref", "--workflow"]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--install-browsers") opts.installBrowsers = true;
    else if (a === "--list") opts.list = true;
    else if (valued.has(a)) {
      const v = argv[i + 1];
      if (v === undefined || (v.startsWith("--") && a !== "--title")) {
        throw new GateLocalError(`${a} needs a value — ${USAGE}`);
      }
      opts[a.slice(2)] = v;
      i++;
    } else throw new GateLocalError(`unknown argument: ${a} — ${USAGE}`);
  }
  return opts;
}

/** A signal that stops the run: the checkout is restored, then ci:gate exits 128+n. */
const INTERRUPTS = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 };
class Interrupted extends Error {
  constructor(signal) {
    super(`interrupted by ${signal}`);
    this.signal = signal;
  }
}

const git = (args, root, { allowFail = false, raw = false } = {}) => {
  const r = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (r.signal in INTERRUPTS) throw new Interrupted(r.signal);
  if (r.status !== 0 && !allowFail) {
    throw new GateLocalError(`git ${args.join(" ")} failed: ${(r.stderr || "").trim()}`);
  }
  const out = r.stdout || "";
  return { ok: r.status === 0, out: raw ? out : out.trim(), err: (r.stderr || "").trim() };
};

/** The event context, from the flags (and `gh` for --pr). Refuses an incomplete or mixed form. */
export function eventContext(opts, root = REPO_ROOT) {
  const { event } = opts;
  if (event === undefined) {
    throw new GateLocalError(`name the CI event this run reproduces — ${USAGE}`);
  }
  if (event === "push") {
    for (const f of ["pr", "base", "head", "title"]) {
      if (opts[f] !== undefined)
        throw new GateLocalError(`--${f} is a pull_request flag — ${USAGE}`);
    }
    if (opts.ref === undefined) throw new GateLocalError(`--event push needs --ref — ${USAGE}`);
    if (!opts.ref.startsWith("refs/")) {
      throw new GateLocalError(`--ref must be a full ref (refs/heads/...), got \`${opts.ref}\``);
    }
    return { event, ctx: { "github.event_name": "push", "github.ref": opts.ref } };
  }
  if (event !== "pull_request") {
    throw new GateLocalError(`unknown --event \`${event}\` — ${USAGE}`);
  }
  if (opts.ref !== undefined) throw new GateLocalError(`--ref is a push flag — ${USAGE}`);
  let head;
  let base;
  let title;
  let ref;
  const explicit = ["base", "head", "title"].filter((f) => opts[f] !== undefined);
  if (opts.pr !== undefined) {
    if (explicit.length > 0) {
      throw new GateLocalError(
        `--pr and --${explicit.join("/--")} are two forms; give one — ${USAGE}`,
      );
    }
    if (!/^[1-9]\d*$/.test(opts.pr))
      throw new GateLocalError(`--pr must be a PR number, got \`${opts.pr}\``);
    const r = spawnSync("gh", ["pr", "view", opts.pr, "--json", "headRefOid,baseRefOid,title"], {
      cwd: root,
      encoding: "utf8",
    });
    if (r.status !== 0) {
      throw new GateLocalError(
        `\`gh pr view ${opts.pr} --json headRefOid,baseRefOid,title\` failed (${r.error?.message ?? `exit ${r.status}`}: ${(r.stderr || "").trim()}) — where gh is absent use --base/--head/--title`,
      );
    }
    let pr;
    try {
      pr = JSON.parse(r.stdout);
    } catch {
      throw new GateLocalError(
        `\`gh pr view ${opts.pr}\` did not print JSON: ${r.stdout.slice(0, 200)}`,
      );
    }
    ({ headRefOid: head, baseRefOid: base, title } = pr);
    if (typeof title !== "string")
      throw new GateLocalError(`\`gh pr view ${opts.pr}\` gave no title`);
    ref = `refs/pull/${opts.pr}/merge`;
  } else {
    const missing = ["base", "head", "title"].filter((f) => opts[f] === undefined);
    if (missing.length > 0) {
      throw new GateLocalError(
        `--event pull_request needs --pr <n>, or all of --base/--head/--title (missing: ${missing.map((m) => `--${m}`).join(", ")}) — ${USAGE}`,
      );
    }
    ({ head, base, title } = opts);
  }
  for (const [flag, v] of [
    ["head", head],
    ["base", base],
  ]) {
    if (!SHA.test(String(v)))
      throw new GateLocalError(`${flag} must be a 40-hex commit sha, got \`${v}\``);
  }
  const ctx = {
    "github.event_name": "pull_request",
    "github.event.pull_request.head.sha": head,
    "github.event.pull_request.base.sha": base,
    "github.event.pull_request.title": title,
  };
  if (ref !== undefined) ctx["github.ref"] = ref;
  return { event, ctx, head, base };
}

const C = String.raw`([A-Za-z_][\w.-]*)\s*==\s*'([^']*)'`;
const IF_GRAMMAR = new RegExp(String.raw`^\s*${C}(?:\s*&&\s*${C})*\s*$`);
const GRAMMAR_TEXT = `\`<path> == '<literal>'\` joined by \`&&\`, <path> one of ${CONTEXT_PATHS.join(", ")}`;

/** true/false for one `if:` under ctx; refuses anything outside the derived grammar. */
export function evalIf(raw, ctx, where, event) {
  const expr = raw.trim().replace(/^\$\{\{\s*([\s\S]*?)\s*\}\}$/, "$1");
  if (!IF_GRAMMAR.test(expr)) {
    throw new GateLocalError(
      `${where}: \`if: ${raw}\` is outside the grammar ci:gate evaluates (${GRAMMAR_TEXT})`,
    );
  }
  for (const [, path, literal] of expr.matchAll(new RegExp(C, "g"))) {
    if (!CONTEXT_PATHS.includes(path)) {
      throw new GateLocalError(
        `${where}: \`if: ${raw}\` reads \`${path}\`, outside the grammar ci:gate evaluates (${GRAMMAR_TEXT})`,
      );
    }
    if (!(path in ctx)) {
      throw new GateLocalError(
        `${where}: \`if: ${raw}\` needs \`${path}\`, which event ${event} was not given (with pull_request, --pr <n> supplies github.ref)`,
      );
    }
    // GitHub compares strings ignoring case (`'PULL_REQUEST' == 'pull_request'` is true there).
    if (String(ctx[path]).toLowerCase() !== literal.toLowerCase()) return false;
  }
  return true;
}

const REF = /\$\{\{\s*([^}]*?)\s*\}\}/g;

/** Every `${{ }}` reference in a step's run and env must be a CONTEXT_PATH. */
function assertKnownRefs(step, where) {
  for (const text of [step.rawRun, ...Object.values(step.rawEnv)]) {
    for (const [, path] of String(text).matchAll(REF)) {
      if (!CONTEXT_PATHS.includes(path)) {
        throw new GateLocalError(
          `${where}: \`\${{ ${path} }}\` is not a reference ci:gate supplies (known: ${CONTEXT_PATHS.join(", ")})`,
        );
      }
    }
  }
}

function substitute(text, ctx, where, event) {
  return String(text).replace(REF, (_, path) => {
    if (!(path in ctx)) {
      throw new GateLocalError(
        `${where}: needs \`\${{ ${path} }}\`, which event ${event} was not given`,
      );
    }
    return String(ctx[path]);
  });
}

/** Decide every step of the job for this event, before anything runs. */
export function resolveJob(job, { event, ctx }) {
  return job.steps.map((step) => {
    const where = `step ${step.index} \`${step.name}\``;
    const falseIf = step.conditions.find((c) => !evalIf(c, ctx, where, event));
    if (falseIf !== undefined) {
      return { ...step, verdict: "skip", reason: `if: ${falseIf} is false for event ${event}` };
    }
    if (step.ruleSkip) return { ...step, verdict: "skip", reason: step.ruleSkip.reason };
    assertKnownRefs(step, where);
    return {
      ...step,
      verdict: "run",
      run: substitute(step.rawRun, ctx, where, event),
      env: Object.fromEntries(
        Object.entries(step.rawEnv).map(([k, v]) => [k, substitute(v, ctx, where, event)]),
      ),
    };
  });
}

/**
 * The history CI's own checkout step gives the steps: its `fetch-depth`, read
 * from the job (actions/checkout's default is 1). Returns a description when it
 * is 0 (full history: a shallow sandbox must be completed), else null. More than
 * one checkout step, or a fetch-depth that is not an integer: refuse.
 */
export function checkoutDepth(job) {
  const checkouts = job.steps.filter(
    (s) => typeof s.uses === "string" && /^actions\/checkout@/.test(s.uses),
  );
  if (checkouts.length === 0) return null;
  if (checkouts.length > 1) {
    throw new GateLocalError(
      `the gate job has ${checkouts.length} actions/checkout steps — cannot tell which history the steps see`,
    );
  }
  const [c] = checkouts;
  const raw = c.with?.["fetch-depth"];
  if (raw === undefined) return null;
  if (!/^\d+$/.test(String(raw))) {
    throw new GateLocalError(
      `step ${c.index} \`${c.name}\`: fetch-depth \`${raw}\` is not an integer ci:gate can reproduce`,
    );
  }
  return Number(raw) === 0 ? `step ${c.index} \`${c.name}\` (fetch-depth: 0)` : null;
}

/**
 * Put the checkout on a detached HEAD at the commit it already sits on, and
 * return what restoreCheckout needs to give it back. CI's own checkout of a PR is
 * a detached HEAD (see the CHECKOUT note in the header for what this does NOT
 * fix on its own). Same commit, so no measured content changes. A tracked file
 * with uncommitted changes refuses (exit 2): the run never puts a user change at risk.
 */
export function detachCheckout(root) {
  const dirty = git(["status", "--porcelain", "--untracked-files=no"], root).out;
  if (dirty) {
    throw new GateLocalError(
      `the working tree has uncommitted changes to tracked files — ci:gate runs the steps on a detached HEAD and will not move a dirty checkout; commit or stash first:\n${dirty}`,
    );
  }
  const sha = git(["rev-parse", "HEAD"], root).out;
  const sym = git(["symbolic-ref", "-q", "HEAD"], root, { allowFail: true });
  const branch = sym.ok ? sym.out.replace(/^refs\/heads\//, "") : null;
  if (branch !== null) git(["checkout", "-q", "--detach", sha], root);
  return { branch, sha };
}

/**
 * Put back every tracked file a step rewrote (a build regenerating a committed
 * file), so the next run in this checkout is not refused as dirty. The list is
 * complete: detachCheckout refused a dirty tree, so every tracked change since
 * is a step's. Untracked files are never touched. Returns the restored paths.
 */
export function restoreRewrittenFiles(root, saved) {
  // Worktree and index against the saved sha: a change a step only staged counts too.
  const changed = (extra) =>
    git(["diff", ...extra, "--name-only", "-z", saved.sha], root, { raw: true }).out.split("\0");
  const paths = [...new Set([...changed([]), ...changed(["--cached"])])].filter(Boolean).sort();
  if (paths.length > 0) {
    git(
      [
        "--literal-pathspecs",
        "restore",
        `--source=${saved.sha}`,
        "--staged",
        "--worktree",
        "--",
        ...paths,
      ],
      root,
    );
  }
  return paths;
}

/** Give the caller back the branch (or the detached sha) detachCheckout saw. */
export function restoreCheckout(root, saved) {
  if (saved.branch !== null) git(["checkout", "-q", saved.branch, "--"], root);
  else git(["checkout", "-q", "--detach", saved.sha], root);
}

/** The repository's own remote: `origin`, else package.json `repository`. */
export function remoteUrl(root) {
  const r = git(["remote", "get-url", "origin"], root, { allowFail: true });
  if (r.ok && r.out) return r.out;
  const pkg = resolve(root, "package.json");
  if (existsSync(pkg)) {
    const repo = JSON.parse(readFileSync(pkg, "utf8")).repository;
    const url = typeof repo === "string" ? repo : repo?.url;
    if (typeof url === "string" && url) return url.replace(/^git\+/, "");
  }
  throw new GateLocalError(
    "cannot fetch the missing history: no `origin` remote and no package.json `repository` url",
  );
}

/** What is missing for the guards to diff; [] when nothing is. */
function historyGaps(root, { base, refValues, complete }) {
  const sha = (x) => {
    const r = git(["rev-parse", "--verify", "-q", `${x}^{commit}`], root, { allowFail: true });
    return r.ok ? r.out : null;
  };
  const head = sha("HEAD");
  const gaps = [];
  const main = sha("refs/remotes/origin/main");
  if (!main) gaps.push("origin/main does not exist");
  else if (!git(["merge-base", main, head], root, { allowFail: true }).ok) {
    gaps.push(`no merge base between origin/main (${main}) and HEAD (${head})`);
  }
  if (base) {
    if (!sha(base)) gaps.push(`PR base ${base} is not in this checkout`);
    else if (!git(["merge-base", base, head], root, { allowFail: true }).ok) {
      gaps.push(`no merge base between PR base (${base}) and HEAD (${head})`);
    }
  }
  if (complete && git(["rev-parse", "--is-shallow-repository"], root).out === "true") {
    gaps.push(`the checkout is shallow, but ${complete} fetches the full history`);
  }
  for (const [value, who] of refValues) {
    if (!sha(value)) gaps.push(`\`${value}\` (${who}) does not resolve to a commit`);
  }
  return gaps;
}

/** Fetch until historyGaps is empty, or refuse naming what is still missing. */
export function ensureHistory(root, { base, refValues, complete }, log = console.log) {
  let gaps = historyGaps(root, { base, refValues, complete });
  if (gaps.length === 0) return;
  const url = remoteUrl(root);
  const head = git(["rev-parse", "HEAD"], root).out;
  const wants = [head, ...(base ? [base] : [])];
  const fetch = (args) => git(["fetch", "-q", "--no-tags", ...args], root, { allowFail: true });
  const shallow = () => git(["rev-parse", "--is-shallow-repository"], root).out === "true";
  const attempts = [];
  if (!shallow()) {
    const r = fetch([url, MAIN_REFSPEC]);
    attempts.push(`full fetch of main${r.ok ? "" : ` failed: ${r.err}`}`);
  } else {
    // A full-history checkout cannot be reached by any depth: straight to --unshallow.
    for (const depth of complete ? ["unshallow"] : [...DEPTHS, "unshallow"]) {
      if (depth === "unshallow") {
        const r = shallow()
          ? fetch(["--unshallow", url, MAIN_REFSPEC])
          : fetch([url, MAIN_REFSPEC]);
        attempts.push(`--unshallow${r.ok ? "" : ` failed: ${r.err}`}`);
      } else {
        const r = fetch([`--depth=${depth}`, url, MAIN_REFSPEC]);
        // The head and base by sha: deepens HEAD's own history too. A sha the
        // remote does not serve fails here and is named in the refusal below.
        const shas = wants.map((w) => [w, fetch([`--depth=${depth}`, url, w])]);
        attempts.push(
          `--depth=${depth}${r.ok ? "" : ` main failed: ${r.err}`}${shas
            .filter(([, s]) => !s.ok)
            .map(([w, s]) => `; ${w} failed: ${s.err}`)
            .join("")}`,
        );
      }
      gaps = historyGaps(root, { base, refValues, complete });
      if (gaps.length === 0) break;
    }
  }
  gaps = historyGaps(root, { base, refValues, complete });
  log(`HISTORY: fetched from ${url} (${attempts.join(" | ")})`);
  if (gaps.length > 0) {
    throw new GateLocalError(
      `history the guards need is still missing after fetching from ${url}: ${gaps.join("; ")}`,
    );
  }
}

function main(argv) {
  const opts = parseArgs(argv);
  const ev = eventContext(opts);
  const plan = buildPlan(readFileSync(resolve(REPO_ROOT, opts.workflow), "utf8"), {
    deferEvent: true,
    base: ev.base ?? "origin/main",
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
  const steps = resolveJob(job, ev);

  if (ev.head !== undefined) {
    const head = git(["rev-parse", "HEAD"], REPO_ROOT).out;
    if (head !== ev.head) {
      throw new GateLocalError(
        `the PR head is ${ev.head} but the checked-out HEAD is ${head} — check out the PR head first`,
      );
    }
  }
  console.log(
    `EVENT: ${ev.event} ${Object.entries(ev.ctx)
      .filter(([k]) => k !== "github.event_name")
      .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
      .join(" ")}`,
  );

  if (opts.list) {
    for (const s of steps) {
      if (s.verdict === "skip") console.log(`SKIPPED ${s.name} — ${s.reason}`);
      else console.log(`WOULD RUN STEP ${s.index} ${s.name}`);
    }
    return 0;
  }

  // Signals stop the step, not this process: the finally below restores the checkout.
  for (const sig of Object.keys(INTERRUPTS)) process.on(sig, () => {});
  const saved = detachCheckout(REPO_ROOT);
  console.log(
    `CHECKOUT: steps run on a detached HEAD at ${saved.sha} (caller's ${saved.branch === null ? "detached HEAD" : `branch ${saved.branch}`} restored at the end)`,
  );
  let code;
  try {
    code = runSteps(steps, job, ev);
  } finally {
    try {
      const rewritten = restoreRewrittenFiles(REPO_ROOT, saved);
      console.log(
        `CHECKOUT: restored ${rewritten.length} file(s) rewritten by steps: ${rewritten.length ? rewritten.join(" ") : "(none)"}`,
      );
    } catch (err) {
      console.error(
        `ci:gate COULD NOT RESTORE the tracked files the steps rewrote: ${err.message} — run \`git restore --source=${saved.sha} --staged --worktree -- $(git diff --name-only ${saved.sha})\``,
      );
      if (code === 0) code = 2;
    }
    try {
      restoreCheckout(REPO_ROOT, saved);
      console.log(`CHECKOUT: restored ${saved.branch ?? `detached HEAD ${saved.sha}`}`);
    } catch (err) {
      console.error(
        `ci:gate COULD NOT RESTORE the caller's checkout (${saved.branch ?? saved.sha}): ${err.message} — run \`git checkout ${saved.branch ?? `--detach ${saved.sha}`}\``,
      );
      if (code === 0) code = 2;
    }
  }
  return code;
}

/** History, then every step in workflow order; returns the exit code. */
function runSteps(steps, job, ev) {
  const refValues = new Map();
  for (const s of steps) {
    if (s.verdict !== "run") continue;
    for (const [k, v] of Object.entries(s.env)) {
      // DECLARED DIVERGENCE: a git ref is recognised by its env NAME (`*_REF`, the
      // guards' convention); a ref passed under another name is not checked here.
      if (k.endsWith("_REF") && !refValues.has(v)) refValues.set(v, `${k} of step ${s.index}`);
    }
  }
  ensureHistory(REPO_ROOT, { base: ev.base, refValues, complete: checkoutDepth(job) });

  let passed = 0;
  const failed = [];
  const couldNotRun = [];
  for (const step of steps) {
    if (step.verdict === "skip") {
      console.log(`SKIPPED ${step.name} — ${step.reason}`);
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
    if (r.signal in INTERRUPTS) throw new Interrupted(r.signal);
    const code = r.status ?? 1;
    console.log(`STEP ${step.index} ${step.name} exit=${code}`);
    if (code === 0) passed++;
    else failed.push(`${step.index} ${step.name}`);
  }

  console.log(`\nCI-GATE: ${passed}/${steps.length} steps passed`);
  for (const f of failed) console.log(`  FAILED: STEP ${f}`);
  for (const c of couldNotRun) console.log(`  COULD-NOT-RUN: ${c}`);
  if (failed.length > 0) return 1;
  return couldNotRun.length > 0 ? 2 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (err) {
    if (err instanceof GateLocalError) {
      console.error(`ci:gate REFUSES TO RUN — ${err.message}`);
      process.exit(2);
    }
    if (err instanceof Interrupted) {
      console.error(`ci:gate INTERRUPTED by ${err.signal}`);
      process.exit(INTERRUPTS[err.signal]);
    }
    throw err;
  }
}
