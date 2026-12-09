// Unit tests for scripts/ci-gate.mjs — the event a run reproduces (pull_request or
// push), `if:` and `${{ }}` evaluation against that event, fail-closed refusals,
// and the history (origin/main + merge base) a shallow checkout lacks.
//
// Every test runs a COPY of the script (and of gate-local.mjs, whose ci.yml reader
// it reuses) inside a throwaway git repository, never against this checkout: the
// result must not depend on how this clone was made. Remotes are local bare
// repositories reached through file:// — never the network.
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SCRIPTS = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO_ROOT = resolve(SCRIPTS, "..");
const REPO_NODE_MODULES = resolve(REPO_ROOT, "node_modules");

const git = (cwd, args) => {
  const r = spawnSync(
    "git",
    [
      "-c",
      "user.name=ci-gate fixture",
      "-c",
      "user.email=fixture@invalid",
      "-c",
      "commit.gpgsign=false",
      "-c",
      "protocol.file.allow=always",
      ...args,
    ],
    { cwd, encoding: "utf8" },
  );
  if (r.status !== 0) {
    throw new Error(`fixture setup: git ${args.join(" ")} failed: ${r.stderr || r.error}`);
  }
  return r.stdout.trim();
};

const commit = (dir, file, msg) => {
  writeFileSync(join(dir, file), `${msg}\n`);
  git(dir, ["add", "-A"]);
  git(dir, ["commit", "-q", "-m", msg]);
  return git(dir, ["rev-parse", "HEAD"]);
};

// The workflow every CLI test runs: one runner-setup action, one unconditional
// step, one pull_request step that echoes what the event gave it, one push:main
// step. Same `if:` forms as .github/workflows/ci.yml.
const WORKFLOW = `
name: Fixture
on: [push, pull_request]
jobs:
  ci:
    name: Gates
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
      - name: Always
        run: echo always-ran
      - name: PR only
        if: github.event_name == 'pull_request'
        env:
          GOT_TITLE: \${{ github.event.pull_request.title }}
          GOT_BASE: \${{ github.event.pull_request.base.sha }}
          GOT_HEAD: \${{ github.event.pull_request.head.sha }}
        run: |
          echo "TITLE=[$GOT_TITLE] BASE=$GOT_BASE HEAD=$GOT_HEAD"
          git merge-base "$GOT_BASE" "$GOT_HEAD" > /dev/null
      - name: Push main only
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        env:
          PR_TITLE_GUARD_BASE_REF: HEAD^
        run: echo push-main-ran
`;

/** Copy the two scripts and link node_modules (for `yaml`) into `dir`. */
function installScripts(dir) {
  mkdirSync(join(dir, "scripts"), { recursive: true });
  copyFileSync(join(SCRIPTS, "ci-gate.mjs"), join(dir, "scripts", "ci-gate.mjs"));
  copyFileSync(join(SCRIPTS, "gate-local.mjs"), join(dir, "scripts", "gate-local.mjs"));
  if (!existsSync(join(REPO_NODE_MODULES, "yaml"))) {
    throw new Error(`fixture setup: ${REPO_NODE_MODULES}/yaml not found — install deps first`);
  }
  symlinkSync(REPO_NODE_MODULES, join(dir, "node_modules"), "dir");
}

const runIn = (dir, args, env = {}) =>
  spawnSync("node", [join(dir, "scripts", "ci-gate.mjs"), ...args], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, ...env },
  });

/**
 * A full-history repository: base commit (origin/main), then the PR head commit.
 * `workflow` is written to wf.yml (untracked). Returns { dir, baseSha, headSha, run }.
 */
function fullFixture(workflow = WORKFLOW) {
  const dir = mkdtempSync(join(tmpdir(), "ci-gate-full-"));
  installScripts(dir);
  writeFileSync(join(dir, ".gitignore"), "node_modules\nwf.yml\n");
  writeFileSync(join(dir, "wf.yml"), workflow);
  git(dir, ["init", "-q", "-b", "feature"]);
  const baseSha = commit(dir, "base.txt", "chore: fixture base");
  git(dir, ["update-ref", "refs/remotes/origin/main", baseSha]);
  const headSha = commit(dir, "change.txt", "feat(fixture): the change under test");
  expect(git(dir, ["rev-parse", "--verify", "origin/main"])).toBe(baseSha);
  return {
    dir,
    baseSha,
    headSha,
    run: (args, env) => runIn(dir, ["--workflow", "wf.yml", ...args], env),
  };
}

const prArgs = (f, title = "feat(fixture): the real PR title") => [
  "--event",
  "pull_request",
  "--base",
  f.baseSha,
  "--head",
  f.headSha,
  "--title",
  title,
];

describe("ci-gate refuses to guess which run it reproduces", () => {
  it("no --event: exit 2 with a usage line naming both modes", () => {
    const f = fullFixture();
    const r = f.run([]);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/--event pull_request/);
    expect(r.stderr).toMatch(/--event push --ref/);
    expect(r.stdout).not.toMatch(/STEP \d/);
  });

  it("pull_request with an incomplete explicit form: exit 2 naming the missing flag", () => {
    const f = fullFixture();
    const r = f.run(["--event", "pull_request", "--base", f.baseSha, "--head", f.headSha]);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/--title/);
  });

  it("push without --ref: exit 2 naming --ref", () => {
    const f = fullFixture();
    const r = f.run(["--event", "push"]);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/--ref/);
  });

  it("--head that is not the checked-out HEAD: exit 2 naming both", () => {
    const f = fullFixture();
    const r = f.run([
      "--event",
      "pull_request",
      "--base",
      f.baseSha,
      "--head",
      f.baseSha,
      "--title",
      "t",
    ]);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain(f.headSha);
    expect(r.stderr).toMatch(/HEAD/);
  });
});

describe("ci-gate pull_request mode", () => {
  it("runs the PR step with the PR's real title/base/head and skips the push:main step naming its condition", () => {
    const f = fullFixture();
    const r = f.run(prArgs(f));
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(
      `TITLE=[feat(fixture): the real PR title] BASE=${f.baseSha} HEAD=${f.headSha}`,
    );
    expect(r.stdout).toMatch(/STEP 3 PR only exit=0/);
    expect(r.stdout).toContain(
      "SKIPPED Push main only — if: github.event_name == 'push' && github.ref == 'refs/heads/main' is false for event pull_request",
    );
    expect(r.stdout).not.toContain("push-main-ran");
    expect(r.stdout).toMatch(/SKIPPED Checkout — uses: actions\/checkout@v4/);
    expect(r.stdout).toMatch(/CI-GATE: 2\/4 steps passed/);
  });

  it("the title reaches the step verbatim, quotes and all (it is not the commit subject)", () => {
    const f = fullFixture();
    const title = `fix(x): it's "quoted" $HOME`;
    const r = f.run(prArgs(f, title));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`TITLE=[${title}]`);
  });

  it("--pr <n> reads head/base/title from `gh pr view` and sets github.ref to the PR merge ref", () => {
    const f = fullFixture(
      WORKFLOW.replace(
        "run: echo push-main-ran",
        "run: echo push-main-ran\n      - name: Ref echo\n        if: github.event_name == 'pull_request' && github.ref == 'refs/pull/7/merge'\n        run: echo merge-ref-seen",
      ),
    );
    const bin = mkdtempSync(join(tmpdir(), "ci-gate-gh-"));
    writeFileSync(
      join(bin, "gh"),
      `#!/usr/bin/env bash
if [ "$1 $2 $3" = "pr view 7" ]; then
  echo '{"headRefOid":"${f.headSha}","baseRefOid":"${f.baseSha}","title":"feat(fixture): title from gh"}'
  exit 0
fi
echo "unexpected gh call: $*" >&2; exit 9
`,
    );
    chmodSync(join(bin, "gh"), 0o755);
    const r = f.run(["--event", "pull_request", "--pr", "7"], {
      PATH: `${bin}:${process.env.PATH}`,
    });
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("TITLE=[feat(fixture): title from gh]");
    expect(r.stdout).toContain("merge-ref-seen");
  });
});

describe("ci-gate push mode", () => {
  it("runs the push:main step and skips the pull_request step naming its condition", () => {
    const f = fullFixture();
    const r = f.run(["--event", "push", "--ref", "refs/heads/main"]);
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("push-main-ran");
    expect(r.stdout).toMatch(/STEP 4 Push main only exit=0/);
    expect(r.stdout).toContain(
      "SKIPPED PR only — if: github.event_name == 'pull_request' is false for event push",
    );
  });

  it("push to another ref skips the push:main step too", () => {
    const f = fullFixture();
    const r = f.run(["--event", "push", "--ref", "refs/heads/feature"]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(
      "SKIPPED Push main only — if: github.event_name == 'push' && github.ref == 'refs/heads/main' is false for event push",
    );
  });
});

describe("ci-gate fails closed on what it cannot evaluate", () => {
  const withStep = (step) =>
    `jobs:\n  ci:\n    runs-on: ubuntu-latest\n    steps:\n      - name: Odd\n${step}`;

  // One mutation per operator/form outside the derived grammar.
  it.each([
    ["!=", "github.event_name != 'push'"],
    ["||", "github.event_name == 'push' || github.ref == 'refs/heads/main'"],
    // `!` must sit inside `${{ }}`: a bare leading `!` is a YAML tag.
    ["!", "${{ !(github.event_name == 'push') }}"],
    ["function", "always()"],
    ["bare path", "github.event_name"],
    ["unknown context", "github.actor == 'me'"],
  ])("`if:` with %s -> exit 2 naming the step and the expression", (_form, expr) => {
    const f = fullFixture(withStep(`        if: ${expr}\n        run: echo ran\n`));
    const r = f.run(prArgs(f));
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("Odd");
    expect(r.stderr).toContain(expr);
    expect(r.stdout).not.toContain("ran");
  });

  it.each([["github.sha"], ["github.event.pull_request.number"], ["runner.os"]])(
    "unknown `${{ %s }}` in env -> exit 2 naming it",
    (ref) => {
      const f = fullFixture(
        withStep(`        env:\n          X: \${{ ${ref} }}\n        run: echo ran\n`),
      );
      const r = f.run(prArgs(f));
      expect(r.status).toBe(2);
      expect(r.stderr).toContain(ref);
      expect(r.stderr).toContain("Odd");
    },
  );

  it("unknown `${{ }}` in run -> exit 2 naming it", () => {
    const f = fullFixture(withStep(`        run: echo "\${{ github.actor }}"\n`));
    const r = f.run(prArgs(f));
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("github.actor");
  });

  it("a step gate-local's SKIP_RULES skip (a secret) stays SKIPPED with its rule reason; its references are not evaluated", () => {
    const f = fullFixture(
      withStep("        env:\n          T: ${{ secrets.NPM_TOKEN }}\n        run: echo ran\n"),
    );
    const r = f.run(prArgs(f));
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/SKIPPED Odd — needs secrets/);
  });

  it("a running step needing an input the event was not given -> exit 2 naming it", () => {
    const f = fullFixture(
      withStep(
        "        env:\n          T: ${{ github.event.pull_request.title }}\n        run: echo ran\n",
      ),
    );
    const r = f.run(["--event", "push", "--ref", "refs/heads/main"]);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("github.event.pull_request.title");
    expect(r.stderr).toMatch(/push/);
  });

  it("an `if:` needing an input the event was not given -> exit 2 naming it", () => {
    // Explicit PR form carries no PR number, so github.ref is unknown.
    const f = fullFixture(
      withStep("        if: github.ref == 'refs/heads/main'\n        run: echo ran\n"),
    );
    const r = f.run(prArgs(f));
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("github.ref");
  });

  it("the real .github/workflows/ci.yml is entirely inside the grammar (plan only)", () => {
    const f = fullFixture();
    copyFileSync(resolve(REPO_ROOT, ".github/workflows/ci.yml"), join(f.dir, "wf.yml"));
    const pr = f.run([...prArgs(f), "--list"]);
    expect(pr.stderr).toBe("");
    expect(pr.status).toBe(0);
    expect(pr.stdout).toMatch(
      /SKIPPED Merge commit title matches diff guard \(push:main\) — if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/main' is false for event pull_request/,
    );
    expect(pr.stdout).toMatch(/WOULD RUN STEP \d+ PR title matches diff guard/);
    const push = f.run(["--event", "push", "--ref", "refs/heads/main", "--list"]);
    expect(push.stderr).toBe("");
    expect(push.status).toBe(0);
    expect(push.stdout).toMatch(
      /SKIPPED PR title matches diff guard — if: github\.event_name == 'pull_request' is false for event push/,
    );
    expect(push.stdout).toMatch(/WOULD RUN STEP \d+ Merge commit title matches diff guard/);
  });
});

describe("ci-gate `if:` compares strings as GitHub does (case-insensitively)", () => {
  const withIf = (expr) =>
    `jobs:\n  ci:\n    runs-on: ubuntu-latest\n    steps:\n      - name: Cased\n        if: ${expr}\n        run: echo cased-ran\n`;

  // One case per spelling of the literal: GitHub evaluates every one true for event pull_request.
  it.each([
    ["Pull_Request", "github.event_name == 'Pull_Request'"],
    ["PULL_REQUEST", "github.event_name == 'PULL_REQUEST'"],
    ["${{ }}-wrapped PULL_REQUEST", "${{ github.event_name == 'PULL_REQUEST' }}"],
  ])("`if:` with %s runs under pull_request", (_form, expr) => {
    const f = fullFixture(withIf(expr));
    const r = f.run(prArgs(f));
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("cased-ran");
    expect(r.stdout).toMatch(/STEP 1 Cased exit=0/);
  });

  it("case-insensitivity never makes a different word equal: `== 'Push'` is still false under pull_request", () => {
    const f = fullFixture(withIf("github.event_name == 'Push'"));
    const r = f.run(prArgs(f));
    expect(r.status).toBe(0);
    expect(r.stdout).not.toContain("cased-ran");
    expect(r.stdout).toContain("SKIPPED Cased — if: github.event_name == 'Push' is false");
  });
});

describe("ci-gate runs the steps on a detached HEAD and gives the caller its checkout back", () => {
  // The guard probes' setup, strict (no `|| true`): `git clone` the checkout, then
  // fetch every ref of it with --update-head-ok. The clone needs origin/main, which
  // exists only as a remote-tracking ref of a PR-branch checkout. Detaching alone
  // would not let the probes' old fetch through: `git clone` of a detached checkout
  // checks out the branch that points at the same commit, and the fetch into it is
  // refused — see "the guard probes' own fetch" below.
  const CLONE_STEP = `
jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - name: Probe clone
        run: |
          src="$PWD"
          clone="$(mktemp -d)/clone"
          git clone --quiet "$src" "$clone"
          git -C "$clone" fetch --quiet --update-head-ok "$src" '+refs/heads/*:refs/heads/*' '+refs/remotes/origin/*:refs/remotes/origin/*'
          echo "CLONE-ORIGIN-MAIN=$(git -C "$clone" rev-parse --verify origin/main)"
          if git symbolic-ref -q HEAD >/dev/null; then echo STEP-SAW-BRANCH; else echo STEP-SAW-DETACHED; fi
`;

  it("a checkout on a non-main branch: a step that clones it and needs origin/main passes; the branch is restored", () => {
    const f = fullFixture(CLONE_STEP);
    // Landing asserted: the checkout is on a branch other than main, and has no local main.
    expect(git(f.dir, ["rev-parse", "--abbrev-ref", "HEAD"])).toBe("feature");
    expect(
      spawnSync("git", ["rev-parse", "--verify", "-q", "refs/heads/main"], { cwd: f.dir }).status,
    ).not.toBe(0);
    const r = f.run(prArgs(f));
    expect(r.stdout).toContain(`CLONE-ORIGIN-MAIN=${f.baseSha}`);
    expect(r.stdout).toContain("STEP-SAW-DETACHED");
    expect(r.stdout).toMatch(/STEP 1 Probe clone exit=0/);
    expect(r.status).toBe(0);
    expect(git(f.dir, ["rev-parse", "--abbrev-ref", "HEAD"])).toBe("feature");
    expect(git(f.dir, ["rev-parse", "HEAD"])).toBe(f.headSha);
  });

  it("a failing step: the caller's branch is still restored", () => {
    const f = fullFixture(
      "jobs:\n  ci:\n    runs-on: ubuntu-latest\n    steps:\n      - name: Fails\n        run: exit 3\n",
    );
    const r = f.run(prArgs(f));
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/STEP 1 Fails exit=3/);
    expect(git(f.dir, ["rev-parse", "--abbrev-ref", "HEAD"])).toBe("feature");
  });

  it("a caller already on a detached HEAD stays detached at the same commit", () => {
    const f = fullFixture();
    git(f.dir, ["checkout", "-q", "--detach", f.headSha]);
    const r = f.run(prArgs(f));
    expect(r.status).toBe(0);
    expect(git(f.dir, ["rev-parse", "--abbrev-ref", "HEAD"])).toBe("HEAD");
    expect(git(f.dir, ["rev-parse", "HEAD"])).toBe(f.headSha);
  });

  it("a dirty working tree: exit 2 naming the changed file, no step runs, the change and the branch are kept", () => {
    const f = fullFixture();
    writeFileSync(join(f.dir, "change.txt"), "an uncommitted user edit\n");
    const r = f.run(prArgs(f));
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/dirty|uncommitted/i);
    expect(r.stderr).toContain("change.txt");
    expect(r.stdout).not.toMatch(/STEP \d/);
    expect(readFileSync(join(f.dir, "change.txt"), "utf8")).toBe("an uncommitted user edit\n");
    expect(git(f.dir, ["rev-parse", "--abbrev-ref", "HEAD"])).toBe("feature");
  });

  it("a step that rewrites a tracked file: the file is restored, so a second run in the same checkout is not refused; untracked files are left alone", () => {
    const f = fullFixture(
      "jobs:\n  ci:\n    runs-on: ubuntu-latest\n    steps:\n      - name: Rewrites\n        run: |\n          echo regenerated > change.txt\n          echo built > step-output.txt\n",
    );
    const headContent = readFileSync(join(f.dir, "change.txt"), "utf8");
    for (const run of [1, 2]) {
      const r = f.run(prArgs(f));
      expect(r.stderr, `run ${run}`).not.toMatch(/uncommitted changes|COULD NOT RESTORE/);
      expect(r.status, `run ${run}`).toBe(0);
      expect(r.stdout).toMatch(/STEP 1 Rewrites exit=0/);
      expect(r.stdout).toContain("CHECKOUT: restored 1 file(s) rewritten by steps: change.txt");
      expect(readFileSync(join(f.dir, "change.txt"), "utf8")).toBe(headContent);
      expect(git(f.dir, ["status", "--porcelain", "--untracked-files=no"])).toBe("");
      expect(git(f.dir, ["rev-parse", "--abbrev-ref", "HEAD"])).toBe("feature");
      expect(readFileSync(join(f.dir, "step-output.txt"), "utf8")).toBe("built\n");
      expect(git(f.dir, ["status", "--porcelain", "--", "step-output.txt"])).toBe(
        "?? step-output.txt",
      );
    }
  });

  it("no step rewrites a tracked file: the restore line still says 0", () => {
    const f = fullFixture();
    const r = f.run(prArgs(f));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("CHECKOUT: restored 0 file(s) rewritten by steps: (none)");
  });
});

describe("ci-gate ensures the history the guards diff against", () => {
  /**
   * A bare "remote" whose main is c1-c2-c3 and whose branch `feat` is f1 on c2,
   * then a --depth 1 clone of `feat`: HEAD has no parent and no origin/main —
   * the shallow sandbox checkout.
   */
  function shallowFixture() {
    const root = mkdtempSync(join(tmpdir(), "ci-gate-shallow-"));
    const src = join(root, "src");
    mkdirSync(src);
    installScripts(src);
    writeFileSync(join(src, ".gitignore"), "node_modules\n");
    writeFileSync(join(src, "wf.yml"), WORKFLOW);
    git(src, ["init", "-q", "-b", "main"]);
    commit(src, "c1.txt", "chore: c1");
    const c2 = commit(src, "c2.txt", "chore: c2");
    const c3 = commit(src, "c3.txt", "chore: c3");
    git(src, ["checkout", "-q", "-b", "feat", c2]);
    const f1 = commit(src, "f1.txt", "feat(fixture): f1");
    const bare = join(root, "remote.git");
    git(root, ["clone", "-q", "--bare", src, bare]);
    const work = join(root, "work");
    git(root, ["clone", "-q", "--depth", "1", "--branch", "feat", `file://${bare}`, work]);
    symlinkSync(REPO_NODE_MODULES, join(work, "node_modules"), "dir");
    // Landing asserted: shallow, and no origin/main.
    expect(git(work, ["rev-parse", "--is-shallow-repository"])).toBe("true");
    expect(
      spawnSync("git", ["rev-parse", "--verify", "-q", "origin/main"], { cwd: work }).status,
    ).not.toBe(0);
    const args = [
      "--workflow",
      "wf.yml",
      "--event",
      "pull_request",
      "--base",
      c3,
      "--head",
      f1,
      "--title",
      "feat(fixture): f1",
    ];
    return { root, src, bare, work, c2, c3, f1, args };
  }

  it("shallow, no origin/main: fetches from the origin remote until the merge base exists", () => {
    const s = shallowFixture();
    const r = runIn(s.work, s.args);
    expect(r.stderr).not.toMatch(/no merge base/);
    expect(r.status).toBe(0);
    expect(git(s.work, ["rev-parse", "origin/main"])).toBe(s.c3);
    expect(git(s.work, ["merge-base", "origin/main", "HEAD"])).toBe(s.c2);
    expect(r.stdout).toMatch(/STEP 3 PR only exit=0/);
    expect(git(s.work, ["rev-parse", "--abbrev-ref", "HEAD"])).toBe("feat");
  });

  it("no remote at all: fetches from package.json's repository field", () => {
    const s = shallowFixture();
    git(s.work, ["remote", "remove", "origin"]);
    writeFileSync(
      join(s.work, "package.json"),
      JSON.stringify({ repository: { type: "git", url: `git+file://${s.bare}` } }),
    );
    const r = runIn(s.work, s.args);
    expect(r.status).toBe(0);
    expect(git(s.work, ["merge-base", "origin/main", "HEAD"])).toBe(s.c2);
  });

  it("a Checkout step with fetch-depth: 0: the shallow checkout is completed (CI's steps see the full history)", () => {
    const s = shallowFixture();
    const full = WORKFLOW.replace(
      "uses: actions/checkout@v4",
      "uses: actions/checkout@v4\n        with:\n          fetch-depth: 0",
    );
    expect(full).toContain("fetch-depth: 0");
    writeFileSync(join(s.work, "wf-full.yml"), full);
    const r = runIn(
      s.work,
      s.args.map((a) => (a === "wf.yml" ? "wf-full.yml" : a)),
    );
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/HISTORY: .*--unshallow/);
    expect(git(s.work, ["rev-parse", "--is-shallow-repository"])).toBe("false");
  });

  it("a remote whose main shares no history with HEAD: exit 2 naming the refs, no step runs", () => {
    const s = shallowFixture();
    const other = join(s.root, "other");
    mkdirSync(other);
    git(other, ["init", "-q", "-b", "main"]);
    const u = commit(other, "u.txt", "chore: unrelated root");
    const otherBare = join(s.root, "other.git");
    git(s.root, ["clone", "-q", "--bare", other, otherBare]);
    git(s.work, ["remote", "set-url", "origin", `file://${otherBare}`]);
    const args = s.args.map((a) => (a === s.c3 ? u : a));
    const r = runIn(s.work, args);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/merge base/);
    expect(r.stderr).toContain(s.f1);
    expect(r.stdout).not.toMatch(/STEP \d/);
    // The refusal comes after the gate detached HEAD: the branch is given back.
    expect(git(s.work, ["rev-parse", "--abbrev-ref", "HEAD"])).toBe("feat");
  });
});

describe("the guard probes' own fetch, run from a clone of a checkout on a branch", () => {
  // Every probe that clones the checkout and fetches its refs, derived from the
  // tree (`git grep` below), never listed by hand. Each probe's fetch command is
  // run verbatim against a source repository sitting on a non-main branch with
  // only origin/main (a CI pull_request checkout, or a reviewer's PR-branch
  // clone): it must succeed and land origin/main, and it must not be silenced.
  const FETCH = /git -C "\$CLONE" fetch [^;\n]*/g;
  const probes = spawnSync(
    "git",
    ["grep", "-l", "-E", 'git -C "\\$CLONE" fetch', "--", "scripts/tests/"],
    { cwd: REPO_ROOT, encoding: "utf8" },
  )
    .stdout.split("\n")
    .filter(Boolean);

  it("the sweep finds the probes (positive control)", () => {
    expect(probes.length).toBeGreaterThanOrEqual(4);
  });

  it.each(probes.map((p) => [p]))("%s: every clone fetch succeeds and is never silenced", (p) => {
    const text = readFileSync(resolve(REPO_ROOT, p), "utf8");
    const lines = text.split("\n").filter((l) => /git -C "\$CLONE" fetch/.test(l));
    for (const l of lines) expect(l).not.toMatch(/\|\|\s*true|2>\s*\/dev\/null/);
    const cmds = [...text.matchAll(FETCH)].map((m) => m[0].trim());
    expect(cmds.length).toBe(lines.length);

    const root = mkdtempSync(join(tmpdir(), "ci-gate-probe-fetch-"));
    const src = join(root, "src");
    mkdirSync(src);
    git(src, ["init", "-q", "-b", "feature"]);
    const base = commit(src, "a.txt", "chore: base");
    git(src, ["update-ref", "refs/remotes/origin/main", base]);
    commit(src, "b.txt", "feat: on the branch");
    const clone = join(root, "clone");
    git(root, ["clone", "-q", src, clone]);
    for (const cmd of cmds) {
      const r = spawnSync("bash", ["-c", cmd], {
        encoding: "utf8",
        env: { ...process.env, CLONE: clone, SOURCE_REPO: join(src, ".git") },
      });
      expect(`${cmd} -> exit ${r.status} ${r.stderr}`).toBe(`${cmd} -> exit 0 `);
    }
    expect(git(clone, ["rev-parse", "--verify", "origin/main"])).toBe(base);
  });

  it("why the probes carry the fix: the old fetch is refused from a clone of a branch checkout, and from a clone of a DETACHED one too", () => {
    const OLD = `git -C "$CLONE" fetch --quiet "$SOURCE_REPO" '+refs/heads/*:refs/heads/*' '+refs/remotes/origin/*:refs/remotes/origin/*'`;
    const root = mkdtempSync(join(tmpdir(), "ci-gate-probe-old-fetch-"));
    const src = join(root, "src");
    mkdirSync(src);
    git(src, ["init", "-q", "-b", "feature"]);
    git(src, ["update-ref", "refs/remotes/origin/main", commit(src, "a.txt", "chore: base")]);
    const head = commit(src, "b.txt", "feat: on the branch");
    for (const detached of [false, true]) {
      if (detached) git(src, ["checkout", "-q", "--detach", head]);
      const clone = join(root, `clone-${detached}`);
      git(root, ["clone", "-q", src, clone]);
      const r = spawnSync("bash", ["-c", OLD], {
        encoding: "utf8",
        env: { ...process.env, CLONE: clone, SOURCE_REPO: join(src, ".git") },
      });
      expect(r.status).not.toBe(0);
      expect(r.stderr).toMatch(/refusing to fetch into branch/);
    }
  });
});
