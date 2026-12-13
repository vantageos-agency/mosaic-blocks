/**
 * Guard: every repository path a comment cites must exist.
 *
 * A comment that names a file ("the GUARD lives in <that test file>")
 * is a claim of coverage. When the file moves and the comment does not, the
 * next reader trusts a test that is not where the comment says, and nothing
 * ever goes red. This test makes the claim checkable.
 *
 * Every domain below is DERIVED at run time; the header names the source of
 * each, and the test fails, naming the member, on anything it cannot read.
 *
 * 1. FILES SCANNED — `git ls-files -- src scripts .github`: the tracked tree,
 *    never the working directory (an untracked local file is not part of what
 *    ships, and a scan of it would borrow the author's environment).
 *
 * 2. COMMENT GRAMMAR, per file extension. The extensions are those of the files
 *    in (1) (`git ls-files src scripts .github | sed 's/.*\.//' | sort | uniq -c`
 *    gave css, mjs, mts, sh, ts, tsx, yml when this was written). A file whose
 *    extension has no grammar below FAILS the test, named — it is never skipped.
 *    - ts tsx mts cts js mjs cjs jsx: the comment tokens of a full TypeScript
 *      parse, read through scripts/source-tokens-shared.mjs (the package's one
 *      token reader). That covers a whole-line `//`, a trailing `//` after
 *      code, a block comment alone, trailing after code or spanning lines with
 *      or without a `*` gutter, and JSDoc. String, template and regex literals
 *      and JSX text are not comments. A `#!` line 1 is read as a comment.
 *    - snap: a Vitest snapshot file is a JavaScript module, read with the js
 *      grammar above.
 *    - css: block comments, the only comment form of CSS (CSS Syntax 3,
 *      section 4.3.2); quoted strings are skipped.
 *    - sh: `#` at the start of a word (bash(1), COMMENTS), outside single
 *      quotes, ANSI-C `$'...'` quotes, double quotes, backquotes and
 *      here-document bodies (bash(1), QUOTING and Here Documents; a `<<<`
 *      here-string is not one) — whole-line and trailing alike. Declared
 *      limit: a command substitution nested inside double quotes is read as
 *      quoted text.
 *    - yml yaml: the comment tokens of the `yaml` package's CST parser (YAML
 *      1.2: `#` at line start or after whitespace, outside quoted scalars),
 *      whole-line and trailing; plus the body of every `run:` block scalar,
 *      read with the sh grammar (GitHub Actions runs it with bash). A block
 *      scalar under any other key is refused: its language is not declared.
 *
 * 3. CITATION FORMS. A cited path is a token preceded by none of a word
 *    character, `.`, `/`, `@` or `-`, in one of these forms:
 *    - repo-relative: `<top>/...<ext>`, optional leading `./`. <top> is a
 *      top-level directory of `git ls-files` (`git ls-files | cut -d/ -f1 |
 *      sort -u`, directories only). <ext> is any `.` + letter + alphanumerics:
 *      a dead path may carry an extension no tracked file has (`.mdx`).
 *    - root file: `<stem>[.<part>]*.<ext>`, optional leading `./`, where
 *      <stem> is the part before the first `.` of a tracked root-level file
 *      and <ext> an extension some tracked file has (both from `git ls-files`;
 *      the extension is restricted here so prose such as `package.name` is
 *      not read as a path).
 *    - file-relative: `./<x>` (x neither a top-level directory nor a root
 *      stem) or `../<x>`, resolved from the citing file's directory.
 *    - wrapped: a path cut right after a `/` at the end of a comment line and
 *      continued at the start of the next line is joined, then checked.
 *    - EXTERNAL NAMESPACE: `.claude/{rules,skills,hooks,agents}/...` names
 *      the fleet doctrine, which lives outside this repository. It is treated
 *      as external ONLY while `git ls-files` lists nothing under `.claude/`;
 *      once the repository tracks a `.claude/` entry, every `.claude/` path is
 *      checked in-repo like any other. So the convention cannot hide a dead
 *      in-repo path: while it is active, no in-repo `.claude/` path exists.
 *      Any other `.claude/` path is always checked in-repo.
 *
 * Declared, not pointers: a path inside a string literal or a here-document
 * (data: fixtures inject fake paths on purpose); a token preceded by `/`, `.`,
 * `@`, `-` or a word character (a URL, another repository's path, an npm
 * package name); a token holding `*`, `<`, `[`, `{` or `$` (a glob or a
 * placeholder); a directory with no extension; a bare file name with no
 * directory and no root stem (`<name>.ts` is ambiguous); a path wrapped at any
 * character other than `/`; untracked build output (its top directory is not
 * in the tracked tree).
 *
 * FAIL-CLOSED: `git ls-files` failing, a scanned file that cannot be read, an
 * extension with no grammar, a reader refusal (parse error, unterminated
 * quote, here-document or comment), a grammar that reads zero comments over
 * the whole tree, or the scan missing the citation this very header makes to
 * scripts/docs-counts-shared.mjs — each fails the test, naming it.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { Parser } from "yaml";
import {
  JSX_TEXT_KINDS,
  SourceReadRefusal,
  loadTypeScript,
  readSourceTokens,
} from "../../scripts/source-tokens-shared.mjs";

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const ROOTS = ["src", "scripts", ".github"];
const SELF = "src/__tests__/comment-path-pointers.test.ts";

type Range = [number, number];

interface Citation {
  file: string;
  line: number;
  /** Repository-relative, normalised. */
  cited: string;
  /** In the fleet doctrine namespace while the repository tracks no `.claude/`. */
  external: boolean;
}

interface RepoIndex {
  tracked: Set<string>;
  topDirs: Set<string>;
  rootStems: Set<string>;
  exts: Set<string>;
}

// ---------------------------------------------------------------- repository

function gitLsFiles(): string[] {
  let out: string;
  try {
    out = execFileSync("git", ["ls-files", "-z"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (err) {
    throw new Error(
      `comment-path-pointers: \`git ls-files\` failed in ${REPO_ROOT}, so the tracked tree cannot be derived; refusing to scan nothing (${(err as Error).message})`,
    );
  }
  const files = out.split("\0").filter(Boolean);
  if (files.length === 0)
    throw new Error(`comment-path-pointers: \`git ls-files\` listed no file in ${REPO_ROOT}`);
  return files;
}

function extOf(file: string): string | null {
  return /(?:^|\/)[^/.][^/]*\.([A-Za-z0-9]+)$/.exec(file)?.[1] ?? null;
}

function indexFrom(files: string[]): RepoIndex {
  const exts = new Set<string>();
  for (const f of files) {
    const e = extOf(f);
    if (e) exts.add(e);
  }
  return {
    tracked: new Set(files),
    topDirs: new Set(files.filter((f) => f.includes("/")).map((f) => f.split("/")[0])),
    rootStems: new Set(
      files.filter((f) => !f.includes("/") && /^[^.]+\./.test(f)).map((f) => f.split(".")[0]),
    ),
    exts,
  };
}

let realIndex: RepoIndex | undefined;
function repoIndex(): RepoIndex {
  realIndex ??= indexFrom(gitLsFiles());
  return realIndex;
}

// ---------------------------------------------------------- comment grammars

function lineAt(src: string, offset: number): number {
  let line = 1;
  for (let i = src.indexOf("\n"); i !== -1 && i < offset; i = src.indexOf("\n", i + 1)) line++;
  return line;
}

function tsComments(file: string, src: string): Range[] {
  // A `#!` interpreter line (allowed on line 1 of a script) is neither a token nor
  // a comment to the token reader: it is read here as a comment and blanked for the
  // parse, same length, so every offset stays valid.
  const shebang = /^#![^\n]*/.exec(src)?.[0].length ?? 0;
  const text = shebang ? " ".repeat(shebang) + src.slice(shebang) : src;
  const { comments } = readSourceTokens(loadTypeScript(), text, {
    fileName: file,
    ignoreKinds: JSX_TEXT_KINDS,
  });
  return shebang ? [[0, shebang], ...comments] : comments;
}

function cssComments(_file: string, src: string): Range[] {
  const out: Range[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      if (end === -1)
        throw new SourceReadRefusal(`unterminated block comment at line ${lineAt(src, i)}`);
      out.push([i, end + 2]);
      i = end + 2;
    } else if (c === '"' || c === "'") {
      // A CSS string ends at its quote, or (a bad string) at an unescaped newline.
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
      i = j + 1;
    } else {
      i++;
    }
  }
  return out;
}

const HEREDOC_RE = /^<<(-?)[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|\\?([A-Za-z_][\w-]*))/;

/** Comment ranges of shell text; `base` offsets them into an enclosing file. */
function shellComments(src: string, base = 0): Range[] {
  const out: Range[] = [];
  let mode: "code" | "single" | "ansi" | "double" | "back" = "code";
  const pending: Array<{ word: string; strip: boolean; line: number }> = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === "\n") {
      i++;
      if (mode !== "code") continue;
      while (pending.length > 0) {
        const doc = pending.shift() as { word: string; strip: boolean; line: number };
        for (;;) {
          if (i >= n)
            throw new SourceReadRefusal(
              `here-document opened at line ${doc.line} is never closed by "${doc.word}"`,
            );
          let e = src.indexOf("\n", i);
          if (e === -1) e = n;
          const body = src.slice(i, e).replace(/\r$/, "");
          i = e + 1;
          if ((doc.strip ? body.replace(/^\t+/, "") : body) === doc.word) break;
        }
      }
      continue;
    }
    if (mode !== "code") {
      if (c === "\\" && mode !== "single") i += 2;
      else {
        const close = mode === "double" ? '"' : mode === "back" ? "`" : "'";
        if (c === close) mode = "code";
        i++;
      }
      continue;
    }
    if (c === "\\") {
      i += 2;
    } else if (c === "'") {
      mode = src[i - 1] === "$" ? "ansi" : "single";
      i++;
    } else if (c === '"') {
      mode = "double";
      i++;
    } else if (c === "`") {
      mode = "back";
      i++;
    } else if (c === "#" && (i === 0 || /[\s;&|()<>]/.test(src[i - 1]))) {
      let e = src.indexOf("\n", i);
      if (e === -1) e = n;
      out.push([base + i, base + e]);
      i = e;
    } else if (c === "<" && src.startsWith("<<<", i)) {
      i += 3; // a here-string: its word is ordinary shell text
    } else if (c === "<" && src[i + 1] === "<") {
      const m = HEREDOC_RE.exec(src.slice(i, i + 256));
      if (m) {
        pending.push({
          word: m[2] ?? m[3] ?? m[4],
          strip: m[1] === "-",
          line: lineAt(src, i),
        });
        i += m[0].length;
      } else {
        i += 2; // an arithmetic shift, not a here-document
      }
    } else {
      i++;
    }
  }
  if (mode !== "code") throw new SourceReadRefusal(`unterminated ${mode} quote at end of text`);
  if (pending.length > 0)
    throw new SourceReadRefusal(
      `here-document opened at line ${pending[0].line} is never closed by "${pending[0].word}"`,
    );
  return out;
}

function yamlComments(_file: string, src: string): Range[] {
  const out: Range[] = [];
  const keyOf = (k: unknown): string | null => {
    const t = k as { type?: string; source?: string } | null;
    return t && t.type === "scalar" ? (t.source ?? null) : null;
  };
  const visit = (node: unknown, key: string | null): void => {
    if (Array.isArray(node)) {
      for (const n of node) visit(n, key);
      return;
    }
    if (!node || typeof node !== "object") return;
    const t = node as Record<string, unknown> & { type?: string; offset?: number };
    if (t.type === "error")
      throw new SourceReadRefusal(
        `YAML parse error at line ${lineAt(src, t.offset ?? 0)}: ${String(t.message)}`,
      );
    if (t.type === "comment") {
      const start = t.offset as number;
      out.push([start, start + String(t.source).length]);
      return;
    }
    if (t.type === "block-scalar") {
      const props = t.props as Array<{ offset: number; source: string }>;
      visit(props, key);
      const line = lineAt(src, t.offset ?? 0);
      if (key !== "run")
        throw new SourceReadRefusal(
          `block scalar at line ${line} under key "${key ?? "(none)"}": no comment grammar is declared for its content (only \`run:\` is read, as bash)`,
        );
      const last = props[props.length - 1];
      const start = last.offset + last.source.length;
      const body = String(t.source);
      if (src.slice(start, start + body.length) !== body)
        throw new SourceReadRefusal(`cannot locate the \`run:\` block body at line ${line}`);
      out.push(...shellComments(body, start));
      return;
    }
    for (const [prop, value] of Object.entries(t)) {
      if (prop === "items" && Array.isArray(value)) {
        for (const item of value as Array<Record<string, unknown>>) {
          const k = keyOf(item.key);
          for (const [p, v] of Object.entries(item)) visit(v, p === "value" ? k : key);
        }
      } else {
        visit(value, key);
      }
    }
  };
  for (const token of new Parser().parse(src)) visit(token, null);
  return out;
}

const COMMENT_GRAMMAR: Record<string, (file: string, src: string) => Range[]> = {
  ts: tsComments,
  tsx: tsComments,
  mts: tsComments,
  cts: tsComments,
  js: tsComments,
  mjs: tsComments,
  cjs: tsComments,
  jsx: tsComments,
  // A Vitest snapshot file is a JavaScript module (a `//` header line, then
  // `exports[...] = \`...\`;` statements): read with the JavaScript grammar.
  snap: (file, src) => tsComments(`${file}.js`, src),
  css: cssComments,
  sh: (_file, src) => shellComments(src),
  yml: yamlComments,
  yaml: yamlComments,
};

function commentRanges(file: string, src: string): Range[] {
  const ext = extOf(file);
  const grammar = ext ? COMMENT_GRAMMAR[ext] : undefined;
  if (!grammar)
    throw new SourceReadRefusal(
      `no comment grammar for extension "${ext ?? "(none)"}" (known: ${Object.keys(COMMENT_GRAMMAR).join(" ")}); declare one, never skip the file`,
    );
  return grammar(file, src);
}

// ---------------------------------------------------------------- citations

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const FLEET_DOCTRINE = /^\.claude\/(?:rules|skills|hooks|agents)\//;

function pathRegex(idx: RepoIndex): RegExp {
  const tops = [...new Set([...idx.topDirs, ".claude"])].map(esc).join("|");
  const stems = [...idx.rootStems].map(esc).join("|");
  const exts = [...idx.exts].map(esc).join("|");
  const anyExt = "\\.[A-Za-z][A-Za-z0-9]*";
  const forms = [
    `(?:\\./)?(?:${tops})/[\\w./-]*${anyExt}`, // repo-relative
    `(?:\\./)?(?:${stems})(?:\\.[\\w-]+)*\\.(?:${exts})`, // root file
    `\\.\\.?/[\\w./-]*${anyExt}`, // file-relative
  ];
  return new RegExp(`(?<![\\w./@-])(${forms.join("|")})(?![\\w/$*<[{-]|\\.[A-Za-z0-9])`, "g");
}

function resolveCitation(file: string, raw: string, idx: RepoIndex): Omit<Citation, "line"> {
  const first = (p: string) => p.split("/")[0];
  const repoAnchored = (p: string) =>
    p.includes("/")
      ? idx.topDirs.has(first(p)) || first(p) === ".claude"
      : idx.rootStems.has(p.split(".")[0]);
  let p = raw;
  if (p.startsWith("./") && repoAnchored(p.slice(2))) p = p.slice(2);
  else if (p.startsWith("./") || p.startsWith("../"))
    p = path.posix.join(path.posix.dirname(file), p);
  p = path.posix.normalize(p);
  return { file, cited: p, external: !idx.topDirs.has(".claude") && FLEET_DOCTRINE.test(p) };
}

interface CommentLine {
  line: number;
  text: string;
}

function commentLines(src: string, ranges: Range[]): CommentLine[] {
  const lines: CommentLine[] = [];
  for (const [s, e] of [...ranges].sort((a, b) => a[0] - b[0])) {
    let pos = s;
    let line = lineAt(src, s);
    while (pos < e) {
      let end = src.indexOf("\n", pos);
      if (end === -1 || end > e) end = e;
      const text = src
        .slice(pos, end)
        .replace(/\*+\/\s*$/, "")
        .replace(/^\s*(?:\/\/+|\/\*+|\*+|#+)/, " ");
      lines.push({ line, text });
      pos = end + 1;
      line++;
    }
  }
  return lines;
}

function collectCitations(file: string, source: string, idx: RepoIndex = repoIndex()): Citation[] {
  const re = pathRegex(idx);
  const lines = commentLines(source, commentRanges(file, source));
  const out: Citation[] = [];
  lines.forEach((cl, k) => {
    for (const m of cl.text.matchAll(re))
      out.push({ line: cl.line, ...resolveCitation(file, m[1], idx) });
    // wrapped: the line ends inside a path, right after a `/`
    const next = lines[k + 1];
    const head = cl.text.trimEnd();
    if (!next || next.line !== cl.line + 1 || !/[\w.-]\/$/.test(head)) return;
    const joined = head + next.text.trimStart();
    for (const m of joined.matchAll(re)) {
      const at = (m.index ?? 0) + m[0].indexOf(m[1]);
      if (at < head.length && at + m[1].length > head.length)
        out.push({ line: cl.line, ...resolveCitation(file, m[1], idx) });
    }
  });
  return out;
}

function deadCitations(citations: Citation[], idx: RepoIndex = repoIndex()): Citation[] {
  return citations.filter((c) => !c.external && !idx.tracked.has(c.cited));
}

function scannedFiles(idx: RepoIndex = repoIndex()): string[] {
  return [...idx.tracked].filter((f) => ROOTS.some((r) => f.startsWith(`${r}/`))).sort();
}

function scanFiles(files: string[], idx: RepoIndex = repoIndex()) {
  const citations: Citation[] = [];
  const refusals: string[] = [];
  const commentsPerExt = new Map<string, number>();
  for (const f of files) {
    try {
      const src = readFileSync(path.join(REPO_ROOT, f), "utf-8");
      const ext = extOf(f) ?? "(none)";
      commentsPerExt.set(ext, (commentsPerExt.get(ext) ?? 0) + commentRanges(f, src).length);
      citations.push(...collectCitations(f, src, idx));
    } catch (err) {
      refusals.push(`${f}: ${(err as Error).message}`);
    }
  }
  return { citations, refusals, commentsPerExt };
}

// -------------------------------------------------------------------- tests

describe("comment path pointers", () => {
  it("every path cited in a comment of src/, scripts/ or .github/ exists", () => {
    const files = scannedFiles();
    const { citations, refusals, commentsPerExt } = scanFiles(files);

    // Fail-closed: a file this scan could not read is named, never skipped.
    expect(refusals).toEqual([]);
    // Positive controls: each grammar in use reads comments, or its zero proves nothing.
    for (const ext of new Set(files.map((f) => extOf(f) ?? "(none)")))
      expect({ ext, comments: commentsPerExt.get(ext) ?? 0 }).not.toEqual({ ext, comments: 0 });
    expect(
      citations.some((c) => c.file === SELF && c.cited === "scripts/docs-counts-shared.mjs"),
    ).toBe(true);

    const dead = deadCitations(citations).map((c) => `${c.file}:${c.line} -> ${c.cited}`);
    expect(dead).toEqual([]);
  });

  describe("one MUST_BLOCK case per comment form", () => {
    const missing = "src/__tests__/no-such-file.test.ts";
    const cases: Array<[string, string]> = [
      ["line comment", `// see ${missing}`],
      ["block comment opener", `/* see ${missing} */`],
      ["JSDoc continuation", `/**\n * see ${missing}\n */`],
      ["hash comment", `# see ${missing}`],
      ["trailing comment", `const x = 1; // see ${missing}`],
    ];
    for (const [form, line] of cases) {
      it(`${form}: a dead path is reported`, () => {
        const file = form === "hash comment" ? "probe.sh" : "probe.ts";
        const found = collectCitations(file, line);
        expect(found.map((c) => c.cited)).toEqual([missing]);
        expect(deadCitations(found)).toHaveLength(1);
      });
    }
  });

  // RED cases (task k1737nweeryk5va76nkta0f25d8gyhj2): one per citation form the
  // scanner above does not read. Each fixture is a string literal, never a pointer.
  describe("one MUST_BLOCK case per form the first scanner did not read", () => {
    const cases: Array<[string, string, string, string]> = [
      [
        "`./`-prefixed path",
        "probe.ts",
        "// see ./src/lib/no-such-file.ts",
        "src/lib/no-such-file.ts",
      ],
      [
        "trailing block comment after code",
        "probe.ts",
        "const a = 1; /* see src/lib/no-such-file.ts */",
        "src/lib/no-such-file.ts",
      ],
      [
        "block comment line with no `*` gutter",
        "probe.ts",
        "/*\n   see src/lib/no-such-file.ts\n*/",
        "src/lib/no-such-file.ts",
      ],
      [
        "root file with no directory prefix",
        "probe.ts",
        "// see tsup.config.no-such.ts",
        "tsup.config.no-such.ts",
      ],
      ["`.css` path", "probe.ts", "// see src/no-such-file.css", "src/no-such-file.css"],
      ["`.mdx` path", "probe.ts", "// see docs/no-such-file.mdx", "docs/no-such-file.mdx"],
      [
        "YAML trailing `#` comment",
        "probe.yml",
        "runs-on: x # see scripts/no-such-file.sh",
        "scripts/no-such-file.sh",
      ],
      [
        "shell trailing `#` comment",
        "probe.sh",
        "echo hi # see scripts/no-such-file.sh",
        "scripts/no-such-file.sh",
      ],
      [
        "`.claude/` path outside the fleet doctrine kinds",
        "probe.ts",
        "// see .claude/no-such-kind/x.md",
        ".claude/no-such-kind/x.md",
      ],
    ];
    for (const [form, file, source, cited] of cases) {
      it(`${form}: a dead path is reported`, () => {
        const found = collectCitations(file, source);
        expect(found.map((c) => c.cited)).toEqual([cited]);
        expect(deadCitations(found)).toHaveLength(1);
      });
    }

    it("a `.css` file in src/ is scanned", () => {
      expect(scannedFiles()).toContain("src/styles.css");
    });
  });

  describe("MUST_BLOCK — the other forms of the derived domain", () => {
    const cases: Array<[string, string, string, string]> = [
      [
        "CSS block comment",
        "probe.css",
        "a { color: red; } /* see src/no-such.ts */",
        "src/no-such.ts",
      ],
      [
        "YAML whole-line comment",
        "probe.yml",
        "jobs:\n  # see scripts/no-such.sh\n  x: 1",
        "scripts/no-such.sh",
      ],
      [
        "comment inside a YAML `run:` block",
        "probe.yml",
        "steps:\n  - run: |\n      echo hi # see scripts/no-such.sh\n",
        "scripts/no-such.sh",
      ],
      ["`//` glued to the path", "probe.ts", "//src/no-such.ts", "src/no-such.ts"],
      ["block comment closed on the path", "probe.ts", "/* see src/no-such.ts*/", "src/no-such.ts"],
      ["file-relative `../`", "scripts/probe.mjs", "// see ../src/no-such.ts", "src/no-such.ts"],
      ["file-relative `./`", "src/lib/probe.ts", "// see ./no-such.ts", "src/lib/no-such.ts"],
      [
        "path wrapped after a `/`",
        "probe.ts",
        "/* see src/lib/\n * no-such-file.ts */",
        "src/lib/no-such-file.ts",
      ],
      ["`.` at the end of a sentence", "probe.ts", "// see src/no-such.ts.", "src/no-such.ts"],
      ["`:line` suffix", "probe.ts", "// see src/no-such.ts:12", "src/no-such.ts"],
    ];
    for (const [form, file, source, cited] of cases) {
      it(`${form}: a dead path is reported`, () => {
        const found = collectCitations(file, source);
        expect(found.map((c) => c.cited)).toEqual([cited]);
        expect(deadCitations(found)).toHaveLength(1);
      });
    }

    it("the `.claude/` namespace is checked in-repo once the repository tracks `.claude/`", () => {
      const idx = indexFrom(["src/index.ts", ".claude/rules/other.md"]);
      const found = collectCitations("probe.ts", "// see .claude/rules/no-such.md", idx);
      expect(found.map((c) => [c.cited, c.external])).toEqual([
        [".claude/rules/no-such.md", false],
      ]);
      expect(deadCitations(found, idx)).toHaveLength(1);
    });
  });

  describe("FAIL-CLOSED — what the scan cannot read is named", () => {
    it("a file that cannot be read", () => {
      const { refusals } = scanFiles(["src/no-such-dir/no-such-file.ts"]);
      expect(refusals).toHaveLength(1);
      expect(refusals[0]).toMatch(/^src\/no-such-dir\/no-such-file\.ts: /);
    });

    it("an extension with no comment grammar", () => {
      expect(() => collectCitations("probe.rb", "# see src/no-such.ts")).toThrow(
        /no comment grammar for extension "rb"/,
      );
    });

    it("an unterminated shell quote or here-document", () => {
      expect(() => collectCitations("probe.sh", "echo 'open\n# see src/no-such.ts")).toThrow(
        /unterminated single quote/,
      );
      expect(() => collectCitations("probe.sh", "cat <<EOF\n# see src/no-such.ts\n")).toThrow(
        /never closed by "EOF"/,
      );
    });

    it("an unterminated CSS comment, a TS parse error, a YAML block of unknown language", () => {
      expect(() => collectCitations("probe.css", "/* see src/no-such.ts")).toThrow(/unterminated/);
      expect(() => collectCitations("probe.ts", "const = ;")).toThrow(SourceReadRefusal);
      expect(() => collectCitations("probe.yml", "script: |\n  # x\n")).toThrow(/key "script"/);
    });
  });

  describe("MUST_PASS", () => {
    it("a live path in a comment is not reported", () => {
      const found = collectCitations("probe.ts", "// see scripts/docs-counts-shared.mjs");
      expect(found).toHaveLength(1);
      expect(deadCitations(found)).toEqual([]);
    });

    it("a live root file and a live `./` path are not reported", () => {
      const found = collectCitations("probe.ts", "// see package.json and ./src/index.ts");
      expect(found.map((c) => c.cited)).toEqual(["package.json", "src/index.ts"]);
      expect(deadCitations(found)).toEqual([]);
    });

    it("the fleet doctrine namespace is external while the repository tracks no `.claude/`", () => {
      const found = collectCitations("probe.ts", "// see .claude/rules/no-such-rule.md");
      expect(found.map((c) => [c.cited, c.external])).toEqual([
        [".claude/rules/no-such-rule.md", true],
      ]);
      expect(deadCitations(found)).toEqual([]);
    });

    const none: Array<[string, string, string]> = [
      ["string literal", "probe.ts", 'const f = "src/a/A.ts";'],
      ["template literal", "probe.ts", "const t = `// see src/no-such.ts`;"],
      ["JSX text", "probe.tsx", "const x = <p>see src/no-such.ts</p>;"],
      ["shell single quotes", "probe.sh", "printf '%s\\n' '# see scripts/no-such.sh'"],
      ["shell double quotes", "probe.sh", 'echo "a # see scripts/no-such.sh"'],
      ["shell here-document", "probe.sh", "cat > f <<'EOF'\n# see scripts/no-such.sh\nEOF\n"],
      ["shell `<<-` here-document", "probe.sh", "cat <<-EOF\n\t# see src/no-such.ts\n\tEOF\n"],
      ["shell `$#` and `${#x}`", "probe.sh", "echo $# ${#x} src/no-such.ts"],
      ["shell here-string", "probe.sh", 'read -r a <<< "$x # see src/no-such.ts"'],
      ["script `#!` line", "probe.mjs", "#!/usr/bin/env node\nconst a = 1;"],
      ["YAML quoted scalar", "probe.yml", 'name: "a # see scripts/no-such.sh"'],
      ["CSS string", "probe.css", 'a::after { content: "/* see src/no-such.ts */"; }'],
      ["URL", "probe.ts", "// https://github.com/o/r/blob/main/src/no-such.ts"],
      [
        "package name",
        "probe.ts",
        "// from @scope/x.js or @vantageos/mosaic-blocks/src/no-such.ts",
      ],
      [
        "prose with dots",
        "probe.ts",
        "// e.g. foo.bar, package.name, vitest.fn, v1.2.3, i.e. done.",
      ],
      ["glob", "probe.ts", "// src/components/*.tsx"],
      ["placeholder", "probe.ts", "// src/components/<name>/X.tsx"],
      ["another repository's path", "probe.ts", "// other-workspace/.claude/rules/x.md"],
    ];
    for (const [form, file, source] of none) {
      it(`${form}: not a pointer`, () => {
        expect(collectCitations(file, source)).toEqual([]);
      });
    }
  });
});
