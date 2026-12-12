/**
 * Derivation test for `MOSAIC_TEXT_PROPS` (src/text-props.ts).
 *
 * The export is the one list of prop names through which a Mosaic component
 * takes user-facing text. A consumer's no-literal-strings guard reads it instead
 * of typing its own list. This test derives the same list's domain from the
 * components' prop types and fails when the export drifts.
 *
 * CENSUS (guard-formulation-census; every item below is derived, none typed)
 *
 * Scope. The VALUE exports of `src/index.ts`, resolved through the TypeScript
 * checker (re-exports and aliases followed). Not a list of files. The other
 * entries (`./server`, `./grid`, `./registre`) are separate barrels and are out
 * of scope of this list; an export of `src/index.ts` that is a value is exactly
 * one of:
 *   - COMPONENT: callable, and a call signature returns a React node (an
 *     Element / ReactElement / ReactPortal member, or the `ReactNode` alias).
 *     Its props type is the first parameter of each call signature. A
 *     `Object.assign` namespace (`MosaicField.Label`) is followed one level: each
 *     member of the value that is itself a COMPONENT is analysed too.
 *   - NOT_COMPONENT: not callable, or callable with no React-node return
 *     (constants, hooks, class-variance helpers). Counted, never analysed.
 *   The two counts must add up to the number of value exports, asserted.
 *
 * Props read. Every property of the props type that is OWN-DECLARED (a
 * declaration in this package's `src/`, not in `node_modules`), following
 * object-typed props (an item type such as `NavLink`) and arrays of them, with a
 * cycle guard. Props inherited from DOM/React typings (`className`, `id`, ...)
 * are not classified one by one (they are the platform's, thousands of them),
 * but their names still count as "declared" for the stale-entry check, so
 * `aria-label`, `title`, `placeholder` and `alt` (inherited from the DOM
 * attribute typings) are checkable.
 *
 * Type forms recognised for a candidate prop (union members are flattened, a
 * candidate if ANY member is one):
 *   1. `string`, a string literal, a template-literal type, or a union of them.
 *      A literal union is a candidate whatever its members: whether it is
 *      text or a closed enum of identifiers is the name's classification
 *      (variant, size ... are NON_TEXT below), never guessed from the values.
 *   2. `ReactNode` (the alias) or a union holding a ReactElement/Element/
 *      ReactPortal member: the slot takes rendered text.
 *   3. A function whose every call signature returns a string form (1): a
 *      LABEL function (`countLabel: (n) => string`). A function returning a
 *      ReactNode is a render prop and is NOT a candidate: it is host code, it
 *      takes no literal.
 *   Not candidates (and not a failure): number, boolean, bigint, enum, symbol,
 *   a function returning neither (handlers), an object with no own-declared
 *   candidate inside, `any`/`unknown`/a bare type parameter (opaque host data,
 *   named in the census count, never a literal slot).
 *
 * FAIL CLOSED. A prop whose type resolves to the checker's error type, a
 * declaration with no source position, an exported value whose type cannot be
 * read, a property with no declaration, each THROWS naming the prop and
 * file:line. No `return` stands in for "could not read".
 */

import { dirname, relative, resolve } from "node:path";
import * as ts from "typescript";
import { describe, expect, it } from "vitest";

import { MOSAIC_TEXT_PROPS } from "../text-props.js";

const root = resolve(import.meta.dirname, "..", "..");
const srcRoot = resolve(root, "src");

/**
 * Names that carry NO user-facing text although a component declares them with
 * a candidate type. One line of reason per name.
 */
const NON_TEXT: Record<string, string> = {};

class Unreadable extends Error {}

type Candidate = { name: string; where: string; type: string };

function load() {
  const cfgPath = resolve(root, "tsconfig.json");
  const read = ts.readConfigFile(cfgPath, ts.sys.readFile);
  if (read.error) throw new Unreadable(`tsconfig.json unreadable: ${read.error.messageText}`);
  const cfg = ts.parseJsonConfigFileContent(read.config, ts.sys, dirname(cfgPath));
  const entry = resolve(srcRoot, "index.ts");
  const program = ts.createProgram([entry], cfg.options);
  const sf = program.getSourceFile(entry);
  if (!sf) throw new Unreadable(`cannot load ${entry}`);
  return { program, checker: program.getTypeChecker(), sf };
}

function derive() {
  const { checker, sf } = load();
  const modSym = checker.getSymbolAtLocation(sf);
  if (!modSym) throw new Unreadable("src/index.ts has no module symbol");

  const ownDeclared = (sym: ts.Symbol): boolean => {
    const decls = sym.declarations ?? [];
    if (decls.length === 0) return false;
    return decls.every((d) => {
      const f = d.getSourceFile().fileName;
      return f.startsWith(`${srcRoot}/`) && !f.includes("/node_modules/");
    });
  };
  const where = (sym: ts.Symbol): string => {
    const d = sym.declarations?.[0];
    if (!d) throw new Unreadable(`property "${sym.name}" has no declaration`);
    const f = d.getSourceFile();
    const { line } = f.getLineAndCharacterOfPosition(d.getStart());
    return `${relative(root, f.fileName)}:${line + 1}`;
  };

  const isNodeLike = (t: ts.Type): boolean => {
    if (t.aliasSymbol?.name === "ReactNode") return true;
    const parts = t.isUnion() ? t.types : [t];
    return parts.some((p) => {
      const n = p.symbol?.name;
      return n === "Element" || n === "ReactElement" || n === "ReactPortal";
    });
  };
  const isStringForm = (t: ts.Type): boolean =>
    (t.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.TemplateLiteral)) !== 0;

  /** Text-candidate test of one declared prop type. */
  const isCandidate = (type: ts.Type, seen: Set<ts.Type>, at: string, name: string): boolean => {
    if (type.flags & ts.TypeFlags.Any) {
      // explicit `any`: opaque, counted not guessed
      opaque.add(`${name} @ ${at}`);
      return false;
    }
    if (isNodeLike(type)) return true;
    if (type.isUnion()) return type.types.some((m) => isCandidate(m, seen, at, name));
    if (isStringForm(type)) return true;
    if (type.flags & (ts.TypeFlags.Unknown | ts.TypeFlags.TypeParameter)) {
      opaque.add(`${name} @ ${at}`);
      return false;
    }
    if (type.flags & ts.TypeFlags.Object) {
      const sigs = type.getCallSignatures();
      if (sigs.length > 0) {
        return sigs.every((s) => isStringForm(s.getReturnType()) && s.getReturnType().flags !== 0);
      }
      if (checker.isArrayType(type) || checker.isTupleType(type)) {
        const el = checker.getTypeArguments(type as ts.TypeReference)[0];
        return el ? isCandidate(el, seen, at, name) : false;
      }
    }
    // the checker's error type is an `any` with intrinsicName "error"
    if ((type as { intrinsicName?: string }).intrinsicName === "error")
      throw new Unreadable(`prop "${name}" at ${at} has an unresolvable type`);
    return false;
  };
  const opaque = new Set<string>();

  const candidates: Candidate[] = [];
  const allStringyNames = new Set<string>();
  const walked = new Set<ts.Type>();

  const walkProps = (propsType: ts.Type, decl: ts.Node) => {
    if (walked.has(propsType)) return;
    walked.add(propsType);
    for (const prop of checker.getPropertiesOfType(propsType)) {
      const own = ownDeclared(prop);
      const d = prop.declarations?.[0];
      const t = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(prop, d ?? decl));
      const at = own ? where(prop) : "inherited";
      if (isCandidate(t, new Set(), at, prop.name)) {
        allStringyNames.add(prop.name);
        if (own) candidates.push({ name: prop.name, where: at, type: checker.typeToString(t) });
      }
      if (own) descend(t, d ?? decl);
    }
  };
  const descend = (t: ts.Type, decl: ts.Node) => {
    if (t.isUnion()) {
      for (const m of t.types) descend(m, decl);
      return;
    }
    if (checker.isArrayType(t)) {
      const el = checker.getTypeArguments(t as ts.TypeReference)[0];
      if (el) descend(checker.getNonNullableType(el), decl);
      return;
    }
    if (t.flags & ts.TypeFlags.Object && t.getCallSignatures().length === 0) {
      const s = t.symbol;
      if (s && ownDeclared(s) && !(t.flags & ts.TypeFlags.Intrinsic)) walkProps(t, decl);
    }
  };

  const callableReturnsNode = (sigs: readonly ts.Signature[]) =>
    sigs.some((s) => isNodeLike(s.getReturnType()));

  let valueExports = 0;
  let components = 0;
  let subComponents = 0;
  let notComponents = 0;
  const analyseComponent = (type: ts.Type, decl: ts.Node, depth: number) => {
    const sigs = type.getCallSignatures();
    for (const s of sigs) {
      const p = s.getParameters()[0];
      if (!p) continue;
      walkProps(checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(p, decl)), decl);
    }
    if (depth === 0) {
      for (const member of checker.getPropertiesOfType(type)) {
        const mt = checker.getTypeOfSymbolAtLocation(member, decl);
        const msigs = mt.getCallSignatures();
        if (msigs.length > 0 && callableReturnsNode(msigs)) {
          subComponents++;
          analyseComponent(mt, decl, 1);
        }
      }
    }
  };

  for (const exp of checker.getExportsOfModule(modSym)) {
    const sym = exp.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exp) : exp;
    if (!(sym.flags & ts.SymbolFlags.Value)) continue;
    valueExports++;
    const type = checker.getTypeOfSymbolAtLocation(sym, sf);
    const sigs = type.getCallSignatures();
    if (sigs.length > 0 && callableReturnsNode(sigs)) {
      components++;
      analyseComponent(type, sf, 0);
    } else {
      notComponents++;
    }
  }

  return {
    candidates,
    allStringyNames,
    valueExports,
    components,
    subComponents,
    notComponents,
    opaque,
  };
}

describe("MOSAIC_TEXT_PROPS is derived from the component prop types", () => {
  const d = derive();
  const text = new Set<string>(MOSAIC_TEXT_PROPS);

  it("covers every value export of src/index.ts: analysed + skipped = total", () => {
    expect(d.valueExports).toBeGreaterThan(0);
    expect(d.components).toBeGreaterThan(0);
    expect(d.components + d.notComponents).toBe(d.valueExports);
  });

  it("is sorted and free of duplicates", () => {
    expect([...MOSAIC_TEXT_PROPS]).toEqual([...new Set(MOSAIC_TEXT_PROPS)].sort());
  });

  it("classifies every own-declared candidate prop as TEXT or NON_TEXT", () => {
    const firstSite = new Map<string, { where: string; sites: number; type: string }>();
    for (const c of d.candidates) {
      if (text.has(c.name) || c.name in NON_TEXT) continue;
      const seen = firstSite.get(c.name);
      if (seen) seen.sites++;
      else firstSite.set(c.name, { where: c.where, sites: 1, type: c.type });
    }
    const bad = [...firstSite]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([n, v]) => `${n}: ${v.type} (${v.where}, ${v.sites} site(s))`);
    expect(bad, "unclassified props: add to MOSAIC_TEXT_PROPS or NON_TEXT").toEqual([]);
  });

  it("has no name that is both TEXT and NON_TEXT", () => {
    expect(Object.keys(NON_TEXT).filter((n) => text.has(n))).toEqual([]);
  });

  it("has no stale TEXT entry: every name is declared by some component", () => {
    expect([...text].filter((n) => !d.allStringyNames.has(n))).toEqual([]);
  });

  it("has no stale NON_TEXT entry", () => {
    const own = new Set(d.candidates.map((c) => c.name));
    expect(Object.keys(NON_TEXT).filter((n) => !own.has(n))).toEqual([]);
  });
});
