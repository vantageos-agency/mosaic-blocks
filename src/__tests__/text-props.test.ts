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
 *   skipped as never a literal slot, and each own-declared one is named with its
 *   reason in OPAQUE below: an undeclared one fails, a stale entry fails).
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
const NON_TEXT: Record<string, string> = {
  accent: "styling value (class, colour), not wording",
  accentClass: "styling value (class, colour), not wording",
  accentColor: "styling value (class, colour), not wording",
  accept:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  actions:
    "control region (theme toggle, avatar, quick actions) in MosaicDashboardLayout.tsx:78 and MosaicDashboardHeader.tsx:71, host-composed buttons, not wording",
  activeId: "identifier or key, not wording",
  activeItem:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  activePath: "URL or path, not wording",
  activeProviderId: "identifier or key, not wording",
  activeThreadId: "identifier or key, not wording",
  actor:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  afterCreateOrganizationUrl: "URL or path, not wording",
  afterLeaveOrganizationUrl: "URL or path, not wording",
  afterSelectOrganizationUrl: "URL or path, not wording",
  afterSelectPersonalUrl: "URL or path, not wording",
  afterSignInUrl: "URL or path, not wording",
  afterSignOutUrl: "URL or path, not wording",
  afterSignUpUrl: "URL or path, not wording",
  agentName:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  align: "closed set of identifiers (union/enum), not wording",
  approvalLevelId: "identifier or key, not wording",
  add: "tool names stored by a role (MosaicAgentRole.add), identifiers, not wording",
  as: "closed set of identifiers (union/enum), not wording",
  assignee:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  at: "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  attachmentId: "identifier or key, not wording",
  attribute:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  author:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  avatar:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  avatarSrc: "URL or path, not wording",
  avatarUrl: "URL or path, not wording",
  bottom: "CSS length or position value, not wording",
  capture: "closed set of identifiers (union/enum), not wording",
  captureButtonVariant: "closed set of identifiers (union/enum), not wording",
  category:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  cause: "closed set of identifiers (union/enum), not wording",
  chevronPosition: "closed set of identifiers (union/enum), not wording",
  children:
    "composition content of layouts, providers and dialogs (MosaicKanbanColumn.tsx:58, MosaicAlertDialog.tsx:137, MosaicTooltip.tsx:40, MosaicMultiTenantProvider.tsx:52 and the other declaring sites); a literal JSX text child belongs to the consumer's JSX-text rule, not to a prop-value rule",
  chooseButtonVariant: "closed set of identifiers (union/enum), not wording",
  className: "styling value (class, colour), not wording",
  classification:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  collisionBoundary: "closed set of identifiers (union/enum), not wording",
  color: "styling value (class, colour), not wording",
  colors: "styling value (class, colour), not wording",
  composerValue:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  correctionProvenance:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  createdAt:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  createdBy:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  currentOrgId: "identifier or key, not wording",
  currentOrgName:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  currentUserId: "identifier or key, not wording",
  currentView:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  "data-testid":
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  dataSource:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  decision: "closed set of identifiers (union/enum), not wording",
  defaultTab:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  defaultTheme:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  defaultValue:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  density: "closed set of identifiers (union/enum), not wording",
  displayName:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  documentUrl: "URL or path, not wording",
  dueDate:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  domain: "identifier or key, not wording",
  domainId: "identifier or key, not wording",
  email:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  emptyLabelPosition: "closed set of identifiers (union/enum), not wording",
  excerpt:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  extraSections:
    "custom form sections rendered below the profile form (MosaicProfilePanel.tsx:49), host-composed blocks, not wording",
  fallback: "avatar fallback (MosaicAvatar.tsx:28): initials derived from a name, data not copy",
  fileName:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  fileUrl: "URL or path, not wording",
  forceRedirectUrl: "URL or path, not wording",
  forcedTheme:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  gap: "CSS length or position value, not wording",
  getEntryText: "accessor or callback returning a key or data value, not wording",
  getKey: "accessor or callback returning a key or data value, not wording",
  getTypeaheadLabel:
    "accessor returning the text keyboard typeahead matches against, never rendered (MosaicReorderableList.tsx), not wording",
  headerActions:
    "header control slot (MosaicKanbanColumn.tsx:56, MosaicAgentList.tsx:62, MosaicOrgPanel.tsx:876, PanneauRegistreShell.tsx:58), host-composed buttons or switchers, not wording",
  headerClassName: "styling value (class, colour), not wording",
  href: "URL or path, not wording",
  icon: "icon or emoji node (MosaicCallout.tsx:33, MosaicEmptyState.tsx:29, MosaicAppSidebar.tsx:82, MosaicSelectorModal.tsx:38 and the other declaring sites), a glyph not a word",
  iconSrc: "URL or path, not wording",
  id: "identifier or key, not wording",
  image: "URL or path, not wording",
  initialDataUrl: "URL or path, not wording",
  initialOrgId: "identifier or key, not wording",
  inputClassName: "styling value (class, colour), not wording",
  inputValue:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  instructionsValue:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  itemClassName: "styling value (class, colour), not wording",
  joinedAt:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  key: "identifier or key, not wording",
  keyValue:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  kind: "closed set of identifiers (union/enum), not wording",
  layout: "closed set of identifiers (union/enum), not wording",
  learnings:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  left: "CSS length or position value, not wording",
  locale: "identifier or key, not wording",
  timeZone: "identifier or key, not wording",
  main: "main pane content, e.g. a document preview (MosaicResizableSplitPane.tsx:106), host-composed region, not wording",
  matchState: "closed set of identifiers (union/enum), not wording",
  max: "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  media:
    "image, video or SVG slot (MosaicHeroSplit.tsx:31, MosaicFeatureCenteredMedia.tsx:27), not wording",
  messageRole: "closed set of identifiers (union/enum), not wording",
  mimeType:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  min: "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  modal: "closed set of identifiers (union/enum), not wording",
  mode: "closed set of identifiers (union/enum), not wording",
  name: "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  nameValue:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  notes:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  orderedRowIds: "identifier or key, not wording",
  orientation: "closed set of identifiers (union/enum), not wording",
  parentMessageId: "identifier or key, not wording",
  participants:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  path: "URL or path, not wording",
  position: "closed set of identifiers (union/enum), not wording",
  preview:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  previewRequires: "closed set of identifiers (union/enum), not wording",
  priority: "closed set of identifiers (union/enum), not wording",
  provider:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  publishableKey:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  query:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  remove: "tool names stored by a role (MosaicAgentRole.remove), identifiers, not wording",
  renderArguments:
    "the tool-call arguments as the host renders them (MosaicApprovalPrompt.tsx:103), data representation, not copy",
  resourceUri: "URL or path, not wording",
  resultsSlot: "host-composed search results list (MosaicMessageSearch.tsx:82), data, not copy",
  right: "CSS length or position value, not wording",
  roleValue:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  routing: "closed set of identifiers (union/enum), not wording",
  rowId: "identifier or key, not wording",
  savedKeyLastFour:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  scope: "closed set of identifiers (union/enum), not wording",
  searchSlot: "host-composed search control (MosaicMemoryDashboard.tsx:73), not wording",
  selected:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  selectedCategory:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  selectedFilter:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  selectedFilterIds: "identifier or key, not wording",
  selectedId: "identifier or key, not wording",
  sessionId: "identifier or key, not wording",
  side: "closed set of identifiers (union/enum), not wording",
  signInUrl: "URL or path, not wording",
  signUpUrl: "URL or path, not wording",
  size: "closed set of identifiers (union/enum), not wording",
  slug: "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  sortBy:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  sortOrder: "closed set of identifiers (union/enum), not wording",
  source: "closed set of identifiers (union/enum), not wording",
  stackedBelow: "closed set of identifiers (union/enum), not wording",
  src: "URL or path, not wording",
  status: "closed set of identifiers (union/enum), not wording",
  storageKey:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  suggestedTags:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  suggestions:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  tags: "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  target: "closed set of identifiers (union/enum), not wording",
  text: "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  themes: "closed set of identifiers (union/enum), not wording",
  time: "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  timestamp:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  toolIds: "identifier or key, not wording",
  toolName:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  top: "CSS length or position value, not wording",
  triggerCharacter:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  triggerIcon: "icon node of the menu trigger (MosaicQuickActionsMenu.tsx:54), a glyph not a word",
  type: "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  updatedAt:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  url: "URL or path, not wording",
  value:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
  variant: "closed set of identifiers (union/enum), not wording",
  viewAllHref: "URL or path, not wording",
  viewMode: "closed set of identifiers (union/enum), not wording",
  xAxis:
    "data value or record field (identity, content, taxonomy, timestamp), not interface wording",
};

/**
 * Own-declared props whose type is `any`, `unknown` or a bare type parameter: opaque host
 * data, never a literal text slot. Each is named with its reason so none is silent.
 */
const OPAQUE: Record<string, string> = {
  entries:
    "T[] of host-typed entries (MosaicMentionInput.tsx:80), an element type the library does not know",
  items:
    "T[] of host-typed items (MosaicVirtualList.tsx:25, MosaicTemplateList.tsx:70, MosaicSessionList.tsx:49, MosaicMemoryGrid.tsx:39, MosaicMemoryList.tsx:39), an element type the library does not know",
  row: "T, one host-typed row (MosaicDocumentCriteriaPanel.tsx:51), a type the library does not know; its fields are rendered through the column model",
  rows: "T[] of host-typed rows (MosaicDataTable.tsx:64, MosaicDocumentTable.tsx:47), an element type the library does not know",
  threads:
    "T[] of host-typed threads (MosaicChatSidebar.tsx:43), an element type the library does not know",
};

class Unreadable extends Error {}

type Candidate = { name: string; where: string; type: string };

function load(entryFile: string, virtual: Record<string, string>) {
  const cfgPath = resolve(root, "tsconfig.json");
  const read = ts.readConfigFile(cfgPath, ts.sys.readFile);
  if (read.error) throw new Unreadable(`tsconfig.json unreadable: ${read.error.messageText}`);
  const cfg = ts.parseJsonConfigFileContent(read.config, ts.sys, dirname(cfgPath));
  const entry = entryFile;
  const host = ts.createCompilerHost(cfg.options);
  const realGet = host.getSourceFile.bind(host);
  const realExists = host.fileExists.bind(host);
  const realRead = host.readFile.bind(host);
  host.fileExists = (f) => f in virtual || realExists(f);
  host.readFile = (f) => virtual[f] ?? realRead(f);
  host.getSourceFile = (f, lang, onErr, shouldCreate) =>
    f in virtual
      ? ts.createSourceFile(f, virtual[f] as string, lang, true, ts.ScriptKind.TSX)
      : realGet(f, lang, onErr, shouldCreate);
  const program = ts.createProgram([entry], cfg.options, host);
  const sf = program.getSourceFile(entry);
  if (!sf) throw new Unreadable(`cannot load ${entry}`);
  return { program, checker: program.getTypeChecker(), sf };
}

function derive(
  entryFile: string = resolve(srcRoot, "index.ts"),
  virtual: Record<string, string> = {},
) {
  const { checker, sf } = load(entryFile, virtual);
  const modSym = checker.getSymbolAtLocation(sf);
  if (!modSym) throw new Unreadable(`${entryFile} has no module symbol`);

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
    // the checker's error type is an `any` with intrinsicName "error": it must be
    // tested BEFORE the Any branch or an unresolved type would read as opaque
    if ((type as { intrinsicName?: string }).intrinsicName === "error")
      throw new Unreadable(`prop "${name}" at ${at} has an unresolvable type`);
    if (type.flags & ts.TypeFlags.Any) {
      // explicit `any`: opaque, counted not guessed
      if (at !== "inherited") opaque.add(name);
      return false;
    }
    if (isNodeLike(type)) return true;
    if (type.isUnion()) return type.types.some((m) => isCandidate(m, seen, at, name));
    if (isStringForm(type)) return true;
    if (type.flags & (ts.TypeFlags.Unknown | ts.TypeFlags.TypeParameter)) {
      if (at !== "inherited") opaque.add(name);
      return false;
    }
    if (type.flags & ts.TypeFlags.Object) {
      const sigs = type.getCallSignatures();
      if (sigs.length > 0) {
        return sigs.every((s) => isStringForm(s.getReturnType()));
      }
      if (checker.isArrayType(type) || checker.isTupleType(type)) {
        const el = checker.getTypeArguments(type as ts.TypeReference)[0];
        return el ? isCandidate(el, seen, at, name) : false;
      }
    }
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
      const raw = checker.getTypeOfSymbolAtLocation(prop, d ?? decl);
      const t = checker.getNonNullableType(raw);
      const at = own ? where(prop) : "inherited";
      // `unknown` and a bare type parameter are read on the RAW type: getNonNullableType
      // turns `unknown` into `{}` and `T` into `T & {}`, and neither carries the flag after.
      const rawParts = raw.isUnion() ? raw.types : [raw];
      if (
        own &&
        rawParts.some((p) => p.flags & (ts.TypeFlags.Unknown | ts.TypeFlags.TypeParameter))
      )
        opaque.add(prop.name);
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
      if (s && ownDeclared(s)) walkProps(t, decl);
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
      // A union props type (`DropZoneProps | ButtonsProps`) is walked member by
      // member, as `descend` already does for a nested union: the checker's
      // properties of a union are only the COMMON ones, so a prop declared on
      // one member alone was neither classified nor counted as declared.
      const propsType = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(p, decl));
      for (const member of propsType.isUnion() ? propsType.types : [propsType])
        walkProps(member, decl);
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

  it("lists the ReactNode slots that can carry wording (column heading, caption, unit, CTA)", () => {
    for (const n of [
      "header",
      "footer",
      "footerSlot",
      "trigger",
      "action",
      "prefix",
      "suffix",
      "loadingFallback",
      "logo",
      "logoSlot",
    ])
      expect(text.has(n), `${n} is a ReactNode slot that can hold wording`).toBe(true);
  });

  it("counts opaque props against a declared list: none undeclared, none stale", () => {
    const found = [...d.opaque].sort();
    expect(found.filter((n) => !(n in OPAQUE))).toEqual([]);
    expect(Object.keys(OPAQUE).filter((n) => !d.opaque.has(n))).toEqual([]);
  });

  it("throws, naming the prop and file:line, on a prop type the checker cannot resolve", () => {
    const file = resolve(srcRoot, "__virtual__", "zz.tsx");
    const source = [
      'import type * as React from "react";',
      "export interface ZzProps {",
      "  zzCaption?: ZzNotAType;",
      "}",
      "export function Zz(_props: ZzProps): React.ReactElement {",
      "  return null as never;",
      "}",
    ].join("\n");
    expect(() => derive(file, { [file]: source })).toThrow(/zzCaption.*__virtual__\/zz\.tsx:3/);
  });

  it("counts own `unknown` and type-parameter props as opaque, as it counts `any`", () => {
    const file = resolve(srcRoot, "__virtual__", "zz-opaque.tsx");
    const source = [
      'import type * as React from "react";',
      "export interface ZzOpaqueProps<T> {",
      "  zzAnyPayload: any;",
      "  zzUnknownPayload: unknown;",
      "  zzOptionalUnknown?: unknown;",
      "  zzGenericValue: T;",
      "  zzOptionalGeneric?: T;",
      "}",
      "export function ZzOpaque<T>(_props: ZzOpaqueProps<T>): React.ReactElement {",
      "  return null as never;",
      "}",
    ].join("\n");
    const got = derive(file, { [file]: source }).opaque;
    for (const n of [
      "zzAnyPayload",
      "zzUnknownPayload",
      "zzOptionalUnknown",
      "zzGenericValue",
      "zzOptionalGeneric",
    ])
      expect(got.has(n), `${n} must be counted opaque`).toBe(true);
  });

  it("has no stale NON_TEXT entry", () => {
    const own = new Set(d.candidates.map((c) => c.name));
    expect(Object.keys(NON_TEXT).filter((n) => !own.has(n))).toEqual([]);
  });
});
