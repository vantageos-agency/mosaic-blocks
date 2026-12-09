#!/usr/bin/env node
/**
 * check-docs-examples.mjs — typechecks every ```tsx fence of README.md and
 * docs/*.md against the components' exported types in src/.
 *
 * Class closed: a documentation example passes a prop the component does not
 * declare, or omits a prop the component requires. On a seed repository such
 * an example is copied into every fork and fails there at compile time.
 *
 * Method (TypeScript compiler API, nothing written to disk):
 *   - Every ```tsx fence of the scanned files becomes one VIRTUAL source file
 *     under `<repo>/.docs-examples/<doc>/`, served by an in-memory compiler
 *     host. The real `node_modules` resolves from there exactly as it would
 *     for a file of the repository.
 *   - Wrapping convention: the fence text is compiled VERBATIM, with one line
 *     appended: `export {};`. It forces module scope so two fences never share
 *     globals. Nothing else is injected: no import, no declaration, no wrapper
 *     function. Every identifier an example uses is declared in the example.
 *   - File placement: a fence whose first line is a path comment
 *     (`// app/providers.tsx`) is placed at that path inside its document's
 *     directory, so a sibling fence importing `./providers` resolves against
 *     it, as it would in the reader's app. A later fence of the same document
 *     claiming a path already taken is an alternative version of that file:
 *     it starts a new tree (`<doc>~2/`, `<doc>~3/`, ...). Any other fence is
 *     placed at `fence-L<line>.tsx`.
 *   - `@vantageos/mosaic-blocks` and its subpaths resolve to `src/` through
 *     `paths` DERIVED from package.json "exports" (`./dist/<entry>.d.ts`
 *     -> `src/<entry>.ts`); an exported entry with no matching src file fails.
 *   - Compiler options are the repository's tsconfig.json, minus the emit
 *     options and minus noUnusedLocals / noUnusedParameters: an example may
 *     list an import it does not use (a reference listing of hooks), which is
 *     lint, not a compile error in the reader's app.
 *
 * Directives, written in the fence itself and never silent:
 *   // docs-typecheck: skip — <reason of at least 10 characters>
 *       on its own line: the fence is not compiled and is listed SKIPPED.
 *   <code> // docs-typecheck: expect-error TS<code> — <reason of >= 10 chars>
 *       trailing a line: an error of exactly that code reported on exactly
 *       that line is listed EXPECTED instead of failing. It documents a known
 *       defect outside the docs (e.g. a component prop type that rejects the
 *       third-party component it is meant to receive). A directive that no
 *       error consumes fails: the defect was fixed, the directive must go.
 *
 * Output: one line per fence, `CHECKED <file>:<line> <n> error(s)` or
 * `SKIPPED <file>:<line> — <reason>`, each error mapped back to its document
 * line, then one summary line per file and a total.
 *
 * Fail-closed (exit 1): any unexpected error in a fence; any diagnostic
 * outside a fence (src, global, options); an unterminated fence; a directive
 * without a reason; an unknown `docs-typecheck:` directive; an expect-error
 * directive no error consumed; a scanned file set with zero tsx fences; an
 * inventory whose CHECKED + SKIPPED count differs from an independent count
 * of ```tsx openers.
 *
 * Usage:
 *   pnpm docs:examples
 *   node scripts/check-docs-examples.mjs [--docs-root <dir>]
 *     --docs-root reads README.md and docs/*.md from <dir> instead of the
 *     repository (used by scripts/tests/probe-docs-examples-typecheck.sh to
 *     mutate a copy). Module resolution stays anchored on the repository.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const virtualRoot = join(repoRoot, ".docs-examples");
const LANG = "tsx";
const SKIP_RE = /^\s*\/\/\s*docs-typecheck:\s*skip\s*(?:—|-{1,2})?\s*(.*)$/;
const EXPECT_RE = /\/\/\s*docs-typecheck:\s*expect-error\s+TS(\d+)\s*(?:—|-{1,2})?\s*(.*)$/;
const DIRECTIVE_RE = /\/\/\s*docs-typecheck:/;
const PATH_COMMENT_RE = /^\s*\/\/\s*((?:[\w.[\]-]+\/)*[\w.[\]-]+\.tsx?)(?:\s|$)/;
const MIN_REASON = 10;

const problems = [];

function parseArgs(argv) {
  let docsRoot = repoRoot;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--docs-root") {
      const value = argv[i + 1];
      if (!value) {
        console.error("check-docs-examples: --docs-root needs a directory");
        process.exit(2);
      }
      docsRoot = resolve(value);
      i++;
    } else {
      console.error(`check-docs-examples: unknown argument ${argv[i]}`);
      process.exit(2);
    }
  }
  return docsRoot;
}

const docsRoot = parseArgs(process.argv.slice(2));

function scannedFiles() {
  const files = ["README.md"];
  for (const name of readdirSync(join(docsRoot, "docs")).sort()) {
    if (name.endsWith(".md")) files.push(`docs/${name}`);
  }
  return files;
}

/** Extract every fence of one document; returns the tsx ones. */
function extractFences(doc) {
  const lines = readFileSync(join(docsRoot, doc), "utf8").split("\n");
  const fences = [];
  let open = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (open === null) {
      const m = /^```(\S*)\s*$/.exec(line);
      if (m) open = { lang: m[1], line: i + 1, body: [] };
    } else if (/^```\s*$/.test(line)) {
      if (open.lang === LANG) fences.push(open);
      open = null;
    } else {
      open.body.push(line);
    }
  }
  if (open !== null) {
    problems.push(`${doc}:${open.line} unterminated \`\`\`${open.lang} fence`);
  }
  const openers = lines.filter((l) => new RegExp(`^\`\`\`${LANG}\\s*$`).test(l)).length;
  return { fences, openers };
}

function classify(doc, fence) {
  const expected = [];
  let skipReason = null;
  for (let i = 0; i < fence.body.length; i++) {
    const text = fence.body[i];
    if (!DIRECTIVE_RE.test(text)) continue;
    const at = `${doc}:${fence.line + 1 + i}`;
    const skip = SKIP_RE.exec(text);
    const expect = skip ? null : EXPECT_RE.exec(text);
    const reason = (skip?.[1] ?? expect?.[2] ?? "").trim();
    if (!skip && !expect) {
      problems.push(`${at} unknown docs-typecheck directive: ${text.trim()}`);
      return { kind: "invalid" };
    }
    if (reason.length < MIN_REASON) {
      problems.push(`${at} docs-typecheck directive without a reason of >= ${MIN_REASON} chars`);
      return { kind: "invalid" };
    }
    if (skip) skipReason = reason;
    else expected.push({ docLine: fence.line + 1 + i, code: Number(expect[1]), reason, hits: 0 });
  }
  if (skipReason !== null) return { kind: "skip", reason: skipReason };
  return { kind: "check", expected };
}

/** paths for @vantageos/mosaic-blocks[/sub], derived from package.json exports. */
function derivePaths() {
  const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
  const paths = {};
  for (const [key, target] of Object.entries(pkg.exports ?? {})) {
    if (typeof target !== "object" || typeof target.types !== "string") continue;
    const m = /^\.\/dist\/(.+)\.d\.ts$/.exec(target.types);
    if (!m) {
      problems.push(`package.json exports["${key}"].types is not ./dist/<entry>.d.ts`);
      continue;
    }
    const src = join(repoRoot, "src", `${m[1]}.ts`);
    if (!existsSync(src)) {
      problems.push(
        `package.json exports["${key}"] has no source entry ${relative(repoRoot, src)}`,
      );
      continue;
    }
    const specifier = key === "." ? pkg.name : `${pkg.name}/${key.slice(2)}`;
    paths[specifier] = [src];
  }
  if (Object.keys(paths).length === 0) problems.push("no package.json export resolved to src/");
  return paths;
}

function compilerOptions(paths) {
  const configPath = join(repoRoot, "tsconfig.json");
  const read = ts.readConfigFile(configPath, ts.sys.readFile);
  if (read.error) {
    problems.push(`tsconfig.json: ${ts.flattenDiagnosticMessageText(read.error.messageText, " ")}`);
    return null;
  }
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, repoRoot);
  const options = { ...parsed.options };
  for (const key of ["outDir", "rootDir", "declarationDir", "tsBuildInfoFile"]) delete options[key];
  return {
    ...options,
    noEmit: true,
    declaration: false,
    declarationMap: false,
    sourceMap: false,
    noUnusedLocals: false,
    noUnusedParameters: false,
    paths,
  };
}

// ── 1. Inventory ─────────────────────────────────────────────────────────────
const inventory = [];
const virtualFiles = new Map();
const perFile = new Map();
let openerTotal = 0;

for (const doc of scannedFiles()) {
  const { fences, openers } = extractFences(doc);
  openerTotal += openers;
  perFile.set(doc, { fences: fences.length, checked: 0, skipped: 0, errors: 0 });
  for (const fence of fences) {
    const verdict = classify(doc, fence);
    const entry = { doc, fence, verdict, errors: [], expectedErrors: [] };
    inventory.push(entry);
    if (verdict.kind !== "check") continue;
    const pathComment = PATH_COMMENT_RE.exec(fence.body[0] ?? "");
    const rel = pathComment ? pathComment[1] : `fence-L${fence.line}.tsx`;
    const base = doc.replaceAll("/", "__");
    let tree = 1;
    let file = join(virtualRoot, base, rel);
    while (virtualFiles.has(file)) {
      tree++;
      file = join(virtualRoot, `${base}~${tree}`, rel);
    }
    entry.file = file;
    virtualFiles.set(file, `${fence.body.join("\n")}\nexport {};\n`);
  }
}

if (openerTotal === 0) problems.push(`no \`\`\`${LANG} fence found in the scanned files`);

// ── 2. Compile ───────────────────────────────────────────────────────────────
const virtualDirs = new Set();
for (const file of virtualFiles.keys()) {
  let dir = dirname(file);
  while (dir.startsWith(virtualRoot)) {
    virtualDirs.add(dir);
    dir = dirname(dir);
  }
}

const paths = derivePaths();
const options = compilerOptions(paths);
const outside = [];

if (options && virtualFiles.size > 0) {
  const host = ts.createCompilerHost(options, true);
  const { fileExists, readFile, directoryExists, getSourceFile } = host;
  host.fileExists = (f) => virtualFiles.has(f) || fileExists.call(host, f);
  host.readFile = (f) => (virtualFiles.has(f) ? virtualFiles.get(f) : readFile.call(host, f));
  host.directoryExists = (d) => virtualDirs.has(d) || directoryExists.call(host, d);
  host.getSourceFile = (f, lang, onError, create) =>
    virtualFiles.has(f)
      ? ts.createSourceFile(f, virtualFiles.get(f), lang, true, ts.ScriptKind.TSX)
      : getSourceFile.call(host, f, lang, onError, create);

  const program = ts.createProgram([...virtualFiles.keys()], options, host);
  const byFile = new Map(inventory.filter((e) => e.file).map((e) => [e.file, e]));
  for (const diag of ts.getPreEmitDiagnostics(program)) {
    const message = ts.flattenDiagnosticMessageText(diag.messageText, "\n      ");
    const entry = diag.file ? byFile.get(resolve(diag.file.fileName)) : undefined;
    if (!entry) {
      const where = diag.file
        ? `${relative(repoRoot, diag.file.fileName)}:${diag.file.getLineAndCharacterOfPosition(diag.start ?? 0).line + 1}`
        : "<global>";
      outside.push(`${where} TS${diag.code} ${message}`);
      continue;
    }
    const pos = diag.file.getLineAndCharacterOfPosition(diag.start ?? 0);
    const docLine = entry.fence.line + 1 + pos.line;
    const at = `${entry.doc}:${docLine}:${pos.character + 1} TS${diag.code}`;
    const match = entry.verdict.expected.find((x) => x.docLine === docLine && x.code === diag.code);
    if (match) {
      match.hits++;
      entry.expectedErrors.push(`${at} — ${match.reason}`);
    } else {
      entry.errors.push(`${at} ${message}`);
    }
  }
}

// ── 3. Report ────────────────────────────────────────────────────────────────
let errorTotal = 0;
let checkedTotal = 0;
let skippedTotal = 0;
for (const entry of inventory) {
  const stats = perFile.get(entry.doc);
  const at = `${entry.doc}:${entry.fence.line}`;
  if (entry.verdict.kind === "skip") {
    stats.skipped++;
    skippedTotal++;
    console.log(`SKIPPED ${at} — ${entry.verdict.reason}`);
  } else if (entry.verdict.kind === "check" && entry.file) {
    stats.checked++;
    checkedTotal++;
    stats.errors += entry.errors.length;
    errorTotal += entry.errors.length;
    const expectedNote = entry.expectedErrors.length
      ? `, ${entry.expectedErrors.length} expected`
      : "";
    console.log(`CHECKED ${at} ${entry.errors.length} error(s)${expectedNote}`);
    for (const e of entry.errors) console.log(`    ${e}`);
    for (const e of entry.expectedErrors) console.log(`    EXPECTED ${e}`);
    for (const x of entry.verdict.expected) {
      if (x.hits === 0) {
        problems.push(
          `${entry.doc}:${x.docLine} expect-error TS${x.code} consumed by no error: remove it`,
        );
      }
    }
  } else {
    console.log(`INVALID ${at} — neither checked nor skipped (see problems below)`);
  }
}

console.log("");
for (const [doc, s] of perFile) {
  if (s.fences === 0) continue;
  console.log(
    `${doc}: fences=${s.fences} checked=${s.checked} skipped=${s.skipped} errors=${s.errors}`,
  );
}

if (checkedTotal + skippedTotal !== openerTotal) {
  problems.push(
    `inventory covers ${checkedTotal + skippedTotal} fence(s) but ${openerTotal} \`\`\`${LANG} opener(s) exist`,
  );
}
for (const o of outside) problems.push(`diagnostic outside any fence: ${o}`);

console.log(
  `TOTAL: fences=${openerTotal} checked=${checkedTotal} skipped=${skippedTotal} errors=${errorTotal}`,
);
for (const p of problems) console.error(`check-docs-examples: ${p}`);

if (errorTotal > 0 || problems.length > 0) {
  console.error(
    `check-docs-examples: FAIL — ${errorTotal} error(s) in fences, ${problems.length} problem(s)`,
  );
  process.exitCode = 1;
} else {
  console.log("check-docs-examples: OK");
}
