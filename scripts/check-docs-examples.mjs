#!/usr/bin/env node
/**
 * check-docs-examples.mjs — typechecks every tsx and ts fenced code block of
 * README.md and docs/*.md against the components' exported types in src/.
 *
 * Class closed: a documentation example passes a prop the component does not
 * declare, or omits a prop the component requires. On a seed repository such
 * an example is copied into every fork and fails there at compile time. A props
 * listing that no longer matches the component misleads its reader the same way.
 *
 * Fence census — the domain of openers is DERIVED from the CommonMark fenced
 * code block grammar (CommonMark 0.31.2, §4.5 "Fenced code blocks"), never
 * from a list of examples:
 *   - indentation: 0 to 3 spaces before the fence (4 or more is an indented
 *     code block at document level, not a fence; a tab counts as 4 columns);
 *   - fence: a run of at least 3 backticks OR at least 3 tildes (never mixed);
 *   - info string: the rest of the opener line, trimmed (leading spaces are
 *     allowed: "``` tsx"); for a backtick fence it may not contain a backtick,
 *     otherwise the line is not a fence. Its first word is the language. The
 *     language word is cut at the first character that cannot belong to a
 *     language name, so attached meta does not hide it ("tsx{2}" -> tsx,
 *     "tsx:App.tsx" -> tsx), and compared case-insensitively ("TSX" -> tsx).
 *     Any trailing meta (title="…", {2}, showLineNumbers) is ignored;
 *   - closing fence: the SAME character, a run at least as long as the
 *     opener's, 0 to 3 spaces of indentation, nothing after it but spaces or
 *     tabs. A different character or a shorter run is content;
 *   - content: the lines between; up to N leading spaces are stripped from
 *     each, N being the opener's indentation (a fence inside a list item);
 *   - an opener inside an open fence is content, whatever it says;
 *   - blockquotes (§5.1): one or more markers, each 0 to 3 spaces, ">" and one
 *     optional space, are stripped before the rules above apply. A fence keeps
 *     the depth it was opened at: that many markers are stripped from its lines,
 *     and a line with fewer ends the quote, which is reported as an
 *     unterminated fence even though a renderer would close it.
 *   The extractor reads EVERY fence (all languages) with that grammar, so a
 *   fence of another language cannot swallow or split a compiled one, and keeps
 *   those whose language is tsx, ts or typescript.
 *
 * Inventory counter — deliberately BROADER than the extractor and sharing
 * none of its code: one stateless regex per line, COUNTER_RE below.
 * It differs from the extractor in five ways, each on the over-counting side:
 * any indentation (4+ spaces, tabs: a fence in a nested list item), a PREFIX
 * match on the language ("tsx-legacy", "tsconfig" count), no info-string validity
 * rule (a backtick in the info string), any run of blockquote and list markers
 * before the fence ("- ```tsx" is not compiled), and no fence state (an opener-looking
 * line inside another fence counts). Every opener it finds must be a ts or tsx
 * fence the extractor read, and the reverse; each one missing on either side
 * is named file:line and fails. A form the extractor does not compile is
 * therefore reported, never dropped in silence.
 *
 * Method (TypeScript compiler API, nothing written to disk):
 *   - Every ts or tsx fence of the scanned files becomes one VIRTUAL source file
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
 *     placed at `fence-L<line>.tsx` (`.ts` for a ts fence).
 *   - `@vantageos/mosaic-blocks` and its subpaths resolve to `src/` through
 *     `paths` DERIVED from package.json "exports" (`./dist/<entry>.d.ts`
 *     -> `src/<entry>.ts`); an exported entry with no matching src file fails.
 *   - Compiler options are the repository's tsconfig.json, minus the emit
 *     options and minus noUnusedLocals / noUnusedParameters: an example may
 *     list an import it does not use (a reference listing of hooks), which is
 *     lint, not a compile error in the reader's app.
 *
 * Listings — a fence may restate an exported type (`interface XProps {...}`) or
 * an exported function (`declare function x(...): ...;`). One that compiles can
 * still be false, so each declaration whose name the package exports is compared
 * with the export: a missing property, an extra one, a required one shown as
 * optional or the reverse, a type that is not assignable both ways. A function
 * with a body is an example, not a listing. For a generic type only the property
 * names and their optionality are compared. A listing error has no TS code, so
 * expect-error cannot excuse it: correct the listing.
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
 * directive no error consumed; a scanned file set with zero ts or tsx fences; an
 * inventory whose CHECKED + SKIPPED count differs from the extracted
 * fences; any line where the broad counter and the extractor disagree.
 *
 * Refusal (exit 2, naming the path; never exit 1, which means "an example is
 * broken"): a bad argument; a docs root, README.md or docs/ that does not
 * exist or is not readable; a scanned file that cannot be read; any internal
 * error (nothing was verified).
 *
 * Usage:
 *   pnpm docs:examples
 *   node scripts/check-docs-examples.mjs [--docs-root <dir>]
 *     --docs-root reads README.md and docs/*.md from <dir> instead of the
 *     repository (used by scripts/tests/probe-docs-examples-typecheck.sh to
 *     mutate a copy). Module resolution stays anchored on the repository.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const virtualRoot = join(repoRoot, ".docs-examples");
/** Compiled languages, each with the extension its virtual file takes. */
const LANGS = new Map([
  ["tsx", "tsx"],
  ["ts", "ts"],
  ["typescript", "ts"],
]);
// Extractor grammar (CommonMark 0.31.2 §4.5): see the census above.
const FENCE_OPEN_RE = /^( {0,3})(`{3,}|~{3,})(.*)$/;
const QUOTE_MARKER_RE = /^ {0,3}> ?/;
const FENCE_CLOSE_RE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
const LANG_WORD_RE = /^[\w+#.-]*/;
// Broad inventory counter: stateless, independent of the grammar above.
const COUNTER_RE = /^(?:[ \t>]|[-+*][ \t]|\d{1,9}[.)][ \t])*(?:`{3,}|~{3,})[ \t]*t(?:s|ypescript)/i;
const SKIP_RE = /^\s*\/\/\s*docs-typecheck:\s*skip\s*(?:—|-{1,2})?\s*(.*)$/;
const EXPECT_RE = /\/\/\s*docs-typecheck:\s*expect-error\s+TS(\d+)\s*(?:—|-{1,2})?\s*(.*)$/;
const DIRECTIVE_RE = /\/\/\s*docs-typecheck:/;
const PATH_COMMENT_RE = /^\s*\/\/\s*((?:[\w.[\]-]+\/)*[\w.[\]-]+\.tsx?)(?:\s|$)/;
const MIN_REASON = 10;

const problems = [];

/** Exit 2: the docs could not be read, so nothing was verified. */
function refuse(message) {
  console.error(`check-docs-examples: REFUSED — ${message}; nothing was verified`);
  process.exit(2);
}

process.on("uncaughtException", (err) => {
  refuse(`internal error: ${err?.message ?? String(err)}`);
});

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

function isDirectory(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** The scanned documents, each read once; any unreadable path refuses (exit 2). */
function readScannedFiles() {
  if (!isDirectory(docsRoot)) refuse(`docs root ${docsRoot} does not exist or is not a directory`);
  const readme = join(docsRoot, "README.md");
  if (!existsSync(readme)) refuse(`${readme} does not exist`);
  const docsDir = join(docsRoot, "docs");
  if (!isDirectory(docsDir)) refuse(`${docsDir} does not exist or is not a directory`);
  let names;
  try {
    names = readdirSync(docsDir).sort();
  } catch (err) {
    refuse(`${docsDir} cannot be listed (${err.code ?? err.message})`);
  }
  const files = ["README.md", ...names.filter((n) => n.endsWith(".md")).map((n) => `docs/${n}`)];
  return files.map((doc) => {
    const path = join(docsRoot, doc);
    try {
      return { doc, text: readFileSync(path, "utf8") };
    } catch (err) {
      return refuse(`${path} cannot be read (${err.code ?? err.message})`);
    }
  });
}

/** Parse one opener line per the census; null when the line opens no fence. */
function parseOpener(line) {
  const m = FENCE_OPEN_RE.exec(line);
  if (!m) return null;
  const [, indent, run, rest] = m;
  if (run[0] === "`" && rest.includes("`")) return null;
  const info = rest.trim();
  const lang = LANG_WORD_RE.exec(info)[0].toLowerCase();
  return { indent: indent.length, char: run[0], size: run.length, lang, info };
}

function isCloser(line, open) {
  const m = FENCE_CLOSE_RE.exec(line);
  return m !== null && m[1][0] === open.char && m[1].length >= open.size;
}

/** Strip up to `n` leading spaces (CommonMark: the opener's indentation). */
function stripIndent(line, n) {
  let i = 0;
  while (i < n && line[i] === " ") i++;
  return line.slice(i);
}

/** Strip up to `max` blockquote markers; `depth` is how many were there. */
function stripQuotes(line, max = Number.POSITIVE_INFINITY) {
  let text = line;
  let depth = 0;
  while (depth < max && QUOTE_MARKER_RE.test(text)) {
    text = text.replace(QUOTE_MARKER_RE, "");
    depth++;
  }
  return { text, depth };
}

/** Extract every fence of one document (all languages); returns the compiled ones. */
function extractFences(doc, lines) {
  const fences = [];
  let open = null;
  const reportUnterminated = () =>
    problems.push(
      `${doc}:${open.line} unterminated ${open.char.repeat(open.size)}${open.info} fence`,
    );
  for (let i = 0; i < lines.length; i++) {
    if (open !== null) {
      const { text, depth } = stripQuotes(lines[i], open.depth);
      if (depth === open.depth) {
        if (!isCloser(text, open)) {
          open.body.push(stripIndent(text, open.indent));
          continue;
        }
        if (LANGS.has(open.lang)) fences.push(open);
        open = null;
        continue;
      }
      // The blockquote ended inside the fence: this line is read afresh.
      reportUnterminated();
      open = null;
    }
    const { text, depth } = stripQuotes(lines[i]);
    const opener = parseOpener(text);
    if (opener) open = { ...opener, depth, line: i + 1, body: [] };
  }
  if (open !== null) reportUnterminated();
  return fences;
}

/** Broad counter: line numbers of every ts-looking opener, no fence state. */
function countOpeners(lines) {
  const found = [];
  for (let i = 0; i < lines.length; i++) if (COUNTER_RE.test(lines[i])) found.push(i + 1);
  return found;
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

/** Every name the package exports, aliases resolved; the first entry wins. */
function exportedSymbols(program, checker, entries) {
  const exported = new Map();
  for (const file of entries) {
    const source = program.getSourceFile(file);
    const module = source && checker.getSymbolAtLocation(source);
    if (!module) {
      problems.push(`${relative(repoRoot, file)} exports could not be read: listings not compared`);
      continue;
    }
    for (const symbol of checker.getExportsOfModule(module)) {
      if (exported.has(symbol.name)) continue;
      const aliased = symbol.flags & ts.SymbolFlags.Alias;
      exported.set(symbol.name, aliased ? checker.getAliasedSymbol(symbol) : symbol);
    }
  }
  return exported;
}

/** Compares each type or bodiless function a fence declares with the export of that name. */
function compareListings(program, entries) {
  const checker = program.getTypeChecker();
  const exported = exportedSymbols(program, checker, entries);
  const same = (a, b) => checker.isTypeAssignableTo(a, b) && checker.isTypeAssignableTo(b, a);
  const isOptional = (symbol) => (symbol.flags & ts.SymbolFlags.Optional) !== 0;

  for (const entry of inventory) {
    if (!entry.file) continue;
    const source = program.getSourceFile(entry.file);
    const report = (node, message) => {
      const pos = source.getLineAndCharacterOfPosition(node.getStart(source));
      const docLine = entry.fence.line + 1 + pos.line;
      entry.errors.push(`${entry.doc}:${docLine}:${pos.character + 1} LISTING ${message}`);
    };

    for (const node of source.statements) {
      const isType = ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node);
      const isSignature = ts.isFunctionDeclaration(node) && !node.body;
      if ((!isType && !isSignature) || !node.name) continue;
      const name = node.name.text;
      const real = exported.get(name);
      if (!real || !(real.flags & (isType ? ts.SymbolFlags.Type : ts.SymbolFlags.Value))) continue;

      const local = checker.getSymbolAtLocation(node.name);
      const read = (symbol) =>
        isType ? checker.getDeclaredTypeOfSymbol(symbol) : checker.getTypeOfSymbol(symbol);
      const shown = read(local);
      const actual = read(real);
      const before = entry.errors.length;
      const generic = isType && node.typeParameters !== undefined;

      if (isType) {
        const shownProps = new Map(checker.getPropertiesOfType(shown).map((p) => [p.name, p]));
        for (const prop of checker.getPropertiesOfType(actual)) {
          const label = `${name}.${prop.name}`;
          const listed = shownProps.get(prop.name);
          shownProps.delete(prop.name);
          if (!listed) {
            report(node, `${label} is missing from the listing`);
            continue;
          }
          const at = listed.valueDeclaration ?? node;
          if (isOptional(prop) !== isOptional(listed)) {
            const [is, says] = isOptional(prop)
              ? ["optional", "required"]
              : ["required", "optional"];
            report(at, `${label} is ${is}, the listing shows it ${says}`);
            continue;
          }
          const [actualType, shownType] = [prop, listed].map((p) => checker.getTypeOfSymbol(p));
          if (!generic && !same(actualType, shownType)) {
            const [is, says] = [actualType, shownType].map((t) => checker.typeToString(t));
            report(at, `${label} is ${is}, the listing says ${says}`);
          }
        }
        for (const extra of shownProps.values()) {
          report(extra.valueDeclaration ?? node, `${name}.${extra.name} does not exist`);
        }
      }
      if (entry.errors.length === before && !generic && !same(shown, actual)) {
        report(node, `${name} does not match the export: ${checker.typeToString(actual)}`);
      }
    }
  }
}

// ── 1. Inventory ─────────────────────────────────────────────────────────────
const inventory = [];
const virtualFiles = new Map();
const perFile = new Map();
let fenceTotal = 0;
let counterTotal = 0;

for (const { doc, text } of readScannedFiles()) {
  const lines = text.split(/\r?\n/);
  const fences = extractFences(doc, lines);
  const counted = countOpeners(lines);
  fenceTotal += fences.length;
  counterTotal += counted.length;
  const extractedLines = new Set(fences.map((f) => f.line));
  const countedLines = new Set(counted);
  for (const n of counted) {
    if (!extractedLines.has(n)) {
      problems.push(
        `${doc}:${n} ts/tsx opener not compiled: "${lines[n - 1].trim()}" is not read as a ts or tsx fence by the CommonMark 0.31.2 §4.5 extractor (rewrite it as a top-level \`\`\`tsx or \`\`\`ts fence, indented 0-3 spaces)`,
      );
    }
  }
  for (const n of extractedLines) {
    if (!countedLines.has(n)) {
      problems.push(`${doc}:${n} fence extracted but missed by the inventory counter`);
    }
  }
  perFile.set(doc, { fences: fences.length, checked: 0, skipped: 0, errors: 0 });
  for (const fence of fences) {
    const verdict = classify(doc, fence);
    const entry = { doc, fence, verdict, errors: [], expectedErrors: [] };
    inventory.push(entry);
    if (verdict.kind !== "check") continue;
    const pathComment = PATH_COMMENT_RE.exec(fence.body[0] ?? "");
    const rel = pathComment ? pathComment[1] : `fence-L${fence.line}.${LANGS.get(fence.lang)}`;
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

if (fenceTotal === 0) problems.push("no ts or tsx fence found in the scanned files");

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
      ? ts.createSourceFile(f, virtualFiles.get(f), lang, true)
      : getSourceFile.call(host, f, lang, onError, create);

  const entries = Object.values(paths).flat();
  const program = ts.createProgram([...virtualFiles.keys(), ...entries], options, host);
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
  compareListings(program, entries);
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

if (checkedTotal + skippedTotal !== fenceTotal) {
  problems.push(
    `inventory covers ${checkedTotal + skippedTotal} fence(s) but ${fenceTotal} fence(s) were extracted`,
  );
}
for (const o of outside) problems.push(`diagnostic outside any fence: ${o}`);

console.log(`INVENTORY: broad ts/tsx-opener count=${counterTotal} extracted fences=${fenceTotal}`);
console.log(
  `TOTAL: fences=${fenceTotal} checked=${checkedTotal} skipped=${skippedTotal} errors=${errorTotal}`,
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
