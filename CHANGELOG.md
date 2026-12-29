# Changelog

All notable changes to `@vantageos/mosaic-blocks` are documented here.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Versioning: [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Fixed — the documentation's type listings match the components (unreleased)

- **`docs/auth.md`**: `MosaicOrgSwitcherProps` left out two required labels, `triggerAriaLabel` and `noOrgSelectedLabel`, and showed `createOrgLabel` as optional. The listings of `MosaicSignInLayoutProps`, `MosaicSignUpLayoutProps` and `MosaicClerkOrgSwitcherProps` lacked optional props. All now match.
- **`MosaicAgentComposerOrchestratorProps`**, the props type of `MosaicAgentComposer`, is exported from the root entry.
- **README**: the package does not ship bilingual text. Every text is a prop you supply; `@vantageos/mosaic-i18n` is a separate, optional package.
- `pnpm docs:examples` now also compiles `ts` and `typescript` blocks, and compares each listing of an exported type or function with the export.

### Fixed — the action menus of six blocks work from the keyboard (unreleased)

- **`MosaicAgentCard`**, **`MosaicMemoryCard`**, **`MosaicMessageCard`**, **`MosaicModuleLibrary`**, **`MosaicMemberList`** (in `MosaicOrgPanel`) and **`MosaicOrgSwitcher`**: their dropdown menu had no keyboard navigation. They now behave like `MosaicQuickActionsMenu`: opening moves focus to the first item, Up/Down move and wrap, Home/End jump to the ends, typing a character jumps to the next item whose label starts with it, Escape closes and returns focus to the trigger, and Tab closes the menu and moves on. A disabled item is passed over.
- When an item is activated, focus returns to the trigger before the host callback is called, so it is not lost, and a dialog the callback opens can give it back. Callbacks and their arguments are unchanged.
- **`MosaicOrgSwitcher`**: the "create organization" action is now a `menuitem` of the menu, and the avatar beside each name is hidden from assistive technology, so an item is named by the organization's name alone.
- The triggers of all six carry `aria-haspopup="menu"` and `aria-expanded`.
- **`MosaicQuickActionsMenu`** shares the same code: Tab now closes its menu, activating a button item returns focus to the trigger, and Escape no longer reaches a key listener around the menu (before, a surrounding panel that closes on Escape received it too).
- **Controls revealed by hover** now show from the keyboard too: the item-actions trigger of **`MosaicModuleLibrary`** shows when focused and while its menu is open, and always on touch screens; the remove button of **`MosaicQuickAgentSelector`** shows when focused. With a hovering pointer nothing changes at rest.
- Tests: real-browser spec `e2e/action-menus.spec.ts`.
- Registry (shadcn install): the shared menu code ships with the `mosaic-dropdown-menu` item, which these items now depend on. No public prop or export changes.

### Fixed — the keyboard is no longer trapped in `MosaicDocumentTable` (unreleased)

- **`MosaicDocumentTable`**, and **`GrilleRegistre`** with `suppressCellFocus`: Tab stayed on the current row's button, so a keyboard user could not reach the next row nor leave the table forwards. From the page, Tab went round the column headers and never reached a row. Tab now goes from the headers to the first row, from one row's button to the next, through the links and buttons inside the cells, then out of the table. Shift+Tab from the page after the table enters by its last row. With `pagination`, the paging panel comes after the rows, both ways.

### Added — a badge or a link in the cells of `MosaicDocumentTable` (unreleased)

- **`ReviewColumn`**: new optional `render(row)`, the same shape as `MosaicDataTableColumn.render`. `MosaicDocumentTable` shows what it returns in place of the accessor's text. A click on a link or a button inside such a cell does not select the row. The first visible column keeps the accessor's text, since its cell is the button that opens the row. `accessor` stays required: the criteria panel reads it.

### Fixed — `MosaicStepPipeline` keeps every name inside a 320 px screen (unreleased)

- **`MosaicStepPipeline`** (horizontal): in a dialog on a 320 px phone, the name of the last of four steps went past the edge. Under 360 px wide the lines may now get shorter and the names use the small text size. Nothing changes from 360 px up, nor in `vertical` and `segments`.

### Fixed — `MosaicStepPipeline` labels are under their circles (unreleased)

- **`MosaicStepPipeline`** (horizontal): the label of the first and of the last step was centred in its cell while the circle sat at the edge of it. Every step now keeps the same room on both sides of its circle, so each label is centred under it. The line starts half a cell in from each end. `vertical` and `segments` do not change.

### Added — `MosaicSignaturePad` takes back the drawing it gave (unreleased)

- **`MosaicSignaturePad`**: new optional `initialDataUrl`, the PNG data URL the pad reported through `onChange`. It is drawn when the pad mounts, so a signature survives a dialog that changes form when a phone is turned. The pad is then not empty, `clear` is enabled and `onChange` is not called. A value that is not an image data URL, or cannot be decoded, leaves the pad empty and calls `onChange(null)`. Without the prop nothing changes.

### Fixed — sandbox lockfile (unreleased)

- `sandbox/pnpm-lock.yaml` is regenerated from the current root manifest: it still resolved `@base-ui/react` 1.5.0 while the package asks for `^1.9.0`.

### Fixed — a row dragged in a scrolled windowed `MosaicReorderableList` is saved where it is dropped (unreleased)

- **`MosaicReorderableList`** with `virtualize`: a pointer drop in a scrolled list saved the row near the top of the whole order, because the drag counted only the rows in the DOM. `onReorder` now receives the position shown under the pointer.
- A key pressed in a text field inside a row stays in that field: it no longer picks the row up, moves it or moves the focus.
- The documentation of `getTypeaheadLabel` says that Space picks the row up and so cannot be part of the typed text.

FR — **`MosaicReorderableList`** avec `virtualize` : une ligne déposée à la souris dans une liste défilée était enregistrée près du début de l'ordre complet, car le glisser ne comptait que les lignes présentes dans le DOM. `onReorder` reçoit maintenant la position montrée sous le pointeur. Une touche tapée dans un champ de texte placé dans une ligne reste dans ce champ. La documentation de `getTypeaheadLabel` précise qu'Espace saisit la ligne et ne peut donc pas faire partie du texte tapé.

### Tests — Storybook compiles Tailwind (unreleased)

- Storybook loaded the block styles without Tailwind, so every utility class was inert and no browser test could measure a layout. It now imports Tailwind like a consumer does (`@tailwindcss/postcss`, development only, already in the version catalog). New browser tests: `e2e/step-pipeline.spec.ts`, `e2e/signature-pad.spec.ts`.
- The hardcoded-words probe builds its two `MosaicCardTitle` mutations again: they still closed an `h3`, which became `Tag` when the title gained `as`.

### Fixed — a toast in `MosaicToastProvider` can be clicked (unreleased)

- **`MosaicToast`** / **`MosaicToastProvider`**: the provider is `pointer-events-none` and nothing under it took pointer events back, so the dismiss button and any `action` got no click. The toast card and every direct child of the provider now receive them. The container itself still lets the page beneath be clicked.

### Fixed — `MosaicToast` warning and error toasts are readable over a page (unreleased)

- **`MosaicToast`**: the `error` and `warning` surfaces were 5% opaque, so the page's own text showed through the toast's. They now use the card surface like the other two, and keep their coloured border. The warning title goes from `amber-600` (2.9:1 measured in Chromium on a light page) to `amber-700`, 5:1 on a white card.

### Added — `MosaicHistoryTimeline` shows its times in a given time zone (unreleased)

- **`MosaicHistoryTimeline`**: new optional `timeZone` (IANA name, e.g. `Europe/Paris`). Every event time is shown in that zone, whatever the zone of the machine that renders, so an office's history reads the same everywhere. The `datetime` attribute stays the UTC instant. Without it nothing changes.

### Added — `MosaicCombobox` free-text mode: a picked item or any typed text (unreleased)

- **`MosaicCombobox`**: new opt-in `freeText`. Text the user typed that matches no item stays in the input when the popup closes (Escape, blur), instead of reverting to the selected label or going blank; picking an item still fills the input with its label and calls `onValueChange`. In this mode the block never rewrites the text on its own, so a host holding a selected `value` clears it when it receives an `"input"` change.
- **`inputValue`** controls the input text, so a host can prefill a hand-typed value on edit with `value` undefined (honoured in every mode; the block reports changes through `onInputValueChange` and the host passes the text back).
- **`onInputValueChange(text, reason)`** now receives a second argument, the exported closed union `InputChangeReason` = `"input" | "pick" | "revert" | "clear"`, so a host tells a keystroke from the block's own rewrite. Mapping from the `@base-ui/react` change-event reason: `input-change`/`input-paste` to `"input"`, `item-press` to `"pick"`, `input-clear`/`clear-press` to `"clear"`, `none` and any other to `"revert"`. One-argument handlers keep working; without `freeText` the behaviour is unchanged.
- Tests: free-text and reason cases in `MosaicCombobox.test.tsx`.

### Tests — `MosaicCombobox` selected-label rules pinned (unreleased)

- Two tests pin rules that held without a test: a value found in `items` shows that item's label even when a different `selectedLabel` is passed, and a pick keeps its label after the host replaces `items` with a list that no longer contains it and passes no `selectedLabel` (the label cache). No behaviour change.

### Fixed — `MosaicCombobox` shows the selected item's label in the input, not its raw value (unreleased)

- **`MosaicCombobox`**: after a pick, and for a controlled `value` passed in (editing a saved record), the input showed the raw value (`copro:C001`) because the root was given no way to turn a value into a label. It now shows the matching item's label, in default and `hostFiltered` mode. New optional `selectedLabel` supplies the label of the selected value when it is not among the current `items` (a host searching a server replaces `items` as the user types). Resolution order: matching item, `selectedLabel`, the label last seen for that value, then the raw value (the previous behaviour, now only a last resort). Without a selection, or with every value found in `items`, nothing changes.
- **`MOSAIC_TEXT_PROPS`** lists `selectedLabel`.

### Fixed — `MosaicCombobox` keyboard navigation after several keystrokes (unreleased)

- **`MosaicCombobox`**: with a filtered list that did not change between keystrokes (typing "al" over Alpha and Alpine), ArrowDown moved the highlight and the next list update snapped it back to the first item, so Enter selected Alpha instead of Alpine. Confirmed in real Chromium, in default and `hostFiltered` modes; the cause is in `@base-ui/react` 1.5.0 (a pending autoHighlight request is only resolved on the next list change). `@base-ui/react` is raised to `^1.9.0`, which resolves the request at once. No change to the component source.
- Tests: multi-keystroke navigation in both modes (`MosaicCombobox.test.tsx`), a real-browser spec (`e2e/combobox.spec.ts`) over new `MosaicCombobox` Storybook stories, and the host-supplied `statusMessage` test now waits for the settled popup so deleting the replacement logic turns it red.

### Added — `MosaicCombobox` host-filtered mode: the host searches a server as the user types (unreleased)

- **`MosaicCombobox`**: `onInputValueChange(text)` fires whenever the input text changes, with the text alone. `hostFiltered` lists `items` exactly as given, with no internal "contains" filtering, so results the host already searched are never filtered twice; arrow keys, Enter and click still select. `statusMessage` (a node, no default text) renders host-supplied status such as loading or "directory unavailable" above the list inside the popup, in a `Combobox.Status` polite live region (`data-slot="combobox-status"`); while it holds content it replaces the empty message. With none of these props set, the rendered output is unchanged.
- **`MOSAIC_TEXT_PROPS`** lists `statusMessage`.

### Added — keys parity: opt-in extensions of six blocks, default renders unchanged (unreleased)

- **`MosaicStatsGrid`**: `variant="cards"` renders rounded tiles; `StatItem.accent` (a CSS colour value or `true` for the `--mosaic-stats-grid-accent` theme token) draws a coloured corner on a tile.
- **`MosaicDataTable`**: `stackedBelow="sm" | "md" | "lg"` renders rows as cards below that breakpoint, each cell labelled with its column header.
- **`MosaicAdaptiveModal`**: `headerClassName` styles the header; `closeLabel` makes the close control a text button; `showCloseOnMobile` shows the close control on the phone layout too.
- **`MosaicButton`, `MosaicSelect`**: the consumer `className` is merged with tailwind-merge, so a conflicting consumer class wins without `!`. New dependency: `tailwind-merge`.
- **`MosaicDocumentUpload`** (`mode="buttons"`): `captureButtonVariant` / `chooseButtonVariant` (`"primary" | "outline"`) render a trigger as a filled or outlined pill from MosaicButton's variants; `emptyLabelPosition="above"` places the empty-state line above the buttons.

### Added — `MosaicArtifactChart` horizontal stacked bars, row totals, dot legend, hidden header, sizing prop (unreleased)

- **`MosaicArtifactChart`**: `config.layout: "horizontal"` (bar charts) draws one row per category with the category value at the left; `config.stacked` stacks the series of a category into one bar of segments sized by value against the largest row total (on the default vertical bar chart it gives every `Bar` one shared `stackId`); `config.totals` shows each row's total at the end of the row, formatted by the optional `labels.totalLabel`; `config.legend` in that layout is a dot legend above the rows. The horizontal layout is content-sized and renders without the `recharts` peer. `hideHeader` hides the title and both badges. `height` (pixels) gives the chart area a definite height so the bar/line/pie charts are not empty inside a parent with no fixed height. Every option is opt-in: the default markup is pinned by two snapshots recorded on main 9b41e27.
- **`MOSAIC_TEXT_PROPS`** lists `totalLabel`.

### Added — `MosaicDocumentUpload` two-button trigger: take a photo / choose a file (unreleased)

- **`MosaicDocumentUpload`**: optional `mode="buttons"` replaces the drop zone with a camera-capture button (`<input accept="image/*" capture>`, rear camera unless `capture="user"`) and a choose-a-file button (honours `accept` and `multiple`), plus an empty-state line while `files` is empty. In that mode `captureButtonLabel`, `chooseButtonLabel` and `emptyLabel` are required and the drop-zone labels are not. Without `mode`, behaviour and required props are unchanged. New exported types: `MosaicDocumentUploadBaseProps`, `MosaicDocumentUploadDropZoneProps`, `MosaicDocumentUploadButtonsProps`.
- **`MOSAIC_TEXT_PROPS`** lists `captureButtonLabel`, `chooseButtonLabel` and `emptyLabel`, and 20 text props its deriver had missed because they are declared on one member of a union props type: `approveButtonLabel`, `badgeLabel`, `decisionMessage`, `denyButtonLabel`, `exitAriaLabel`, `exitLabel`, `imageAlt`, `loadingMessage`, `openLinkAriaLabel`, `progressAriaLabel`, `removeButtonLabel`, `resetButtonLabel`, `restoreAriaLabel`, `restoreLabel`, `savedKeyHintLabel`, `scrapingLabel`, `stopButtonAriaLabel`, `switchAriaLabel`, `tagline`, `validatingLabel`. A host guard reading the list now sees them.

### Fixed — popups inside an open `MosaicAdaptiveModal` are reachable: they mount inside its `<dialog>`, not under `document.body` (unreleased)

`MosaicAdaptiveModal` opens a native `<dialog>` with `showModal()`, which puts it in the browser top layer and makes the rest of the document inert. Every portal-rendered popup of the library mounted under `document.body`, so inside an open modal its list sat under the top layer, in the inert part of the page, and could not be clicked (measured in a consumer: no option of any select inside a modal could be chosen).

- **New exports** `MosaicPortalContainerProvider`, `usePortalContainer`, `MosaicPortalContainerContext` and the types `MosaicPortalContainer`, `MosaicPortalContainerProviderProps` (`src/components/portal-container/MosaicPortalContainer.tsx`). `usePortalContainer()` returns `undefined` with no modal above (keep the default container), `null` while the modal's element is not mounted yet (base-ui Portals wait), or the element to portal into. The context is a process-wide singleton (`Symbol.for`), so the `./registre` bundle sees the modal of the root bundle. Hosts pass the hook's value to their own portals the same way.
- **`MosaicAdaptiveModal`** publishes its `<dialog>` element through `MosaicPortalContainerProvider` (desktop and mobile layouts). The dialog is now `overflow-visible`, so a popup placed past its edge is not clipped; the panel keeps its own scroll. The dialog element is held as state, so the `showModal` and `cancel` effects re-run when a new `<dialog>` mounts.
- **Every portal-rendered popup** passes that container to its Portal: `MosaicSelect`, `MosaicToolToggleList` (approval-level select), `MosaicCombobox`, `MosaicModelSelector`, `MosaicDropdownMenu`, `MosaicTooltip` and `MosaicTooltipContent`, `MosaicAlertDialogPortal` (a `container` passed by the caller still wins), `MosaicDeleteConfirmationDialog`, `MosaicDrawer`, `MosaicAgentBuilderModal`, `MosaicEditMemoryDialog`, and, in `./registre`, `ChoixColonnes` (HeroUI Popover) and `PanneauRegistreShell` (HeroUI Drawer) through react-aria's `UNSTABLE_portalContainer`; react-aria has no wait state for its container, so these two render their popup only once the modal's element is known. Outside a modal each keeps its current container.
- A popup in a modal nested in another modal mounts in the inner dialog. `MosaicPopover` already renders in the top layer itself and is unchanged.

Tests: `src/components/adaptive-modal/MosaicAdaptiveModal.portals.test.tsx` (one case per popup kind, the nested modal, and the no-modal fallback) and `src/components/portal-container/MosaicPortalContainer.test.tsx`. `registry.json`, `r/` items, README and catalog counts regenerated by their derivers.

### Fixed — keys blocks review corrections: signature pad role and size reset, date-only timeline `at`, JPEG re-encoding loss (unreleased)

- **`MosaicSignaturePad`**: the canvas now has `role="img"` so its `ariaLabel` is exposed. Changing `width` or `height` after drawing clears the canvas, so the pad now resets to empty and emits `onChange(null)` instead of leaving the host holding a stale signature.
- **`MosaicHistoryTimeline`**: the JSDoc of `at` says to pass epoch milliseconds or a full ISO date-time with an offset; a date-only string parses as UTC midnight and shows the previous day west of UTC.
- **`MosaicDocumentUpload`**: the JSDoc of `imageMaxDimension` and `imageQuality` names that JPEG re-encoding loses PNG transparency and GIF animation.

### Added — `MosaicSignaturePad`, `MosaicDateField`, `MosaicDateTimeField`, `MosaicHistoryTimeline`, and camera capture + downscaling on `MosaicDocumentUpload` (unreleased)

Four new blocks and one backward-compatible extension, every user-facing string a required host prop (no default wording).

- **`MosaicSignaturePad`**: freehand canvas capture with pointer events (mouse, touch, pen). `onChange(dataUrl | null)` reports a PNG data URL when a stroke ends and `null` when cleared; `data-empty` exposes the same state. When the host sets `showValidation` and the pad is empty, the required `emptyMessage` is shown and the canvas is `aria-invalid`. Required: `onChange`, `ariaLabel`, `clearLabel`, `emptyMessage`. The stroke takes the canvas's computed text colour, so there is no colour literal.
- **`MosaicDateField` / `MosaicDateTimeField`**: native `date` / `datetime-local` inputs with `MosaicInput` styling. Mosaic has no locale provider, so `locale` (BCP-47) is required; it sets `lang` and drives the formatted readout through `Intl.DateTimeFormat(locale)`. Values go in and out as `YYYY-MM-DD` and local `YYYY-MM-DDTHH:mm`. Props: `label`, `locale`, `value`, `onChange`, `min?`, `max?`, `required?`, `disabled?`, `errorMessage?`.
- **`MosaicHistoryTimeline`**: a semantic `<ol>` of `{ id, actor, at, label, description? }` events in the order given, with `<time>` formatted by `Intl.DateTimeFormat(locale)`. Required: `events`, `locale`, `heading`, `ariaLabel`, `emptyMessage`.
- **`MosaicDocumentUpload`**: optional `capture` (`"user" | "environment"`) sets the file input's `capture` attribute to open the camera on mobile; optional `imageMaxDimension` and `imageQuality` re-encode image files to JPEG, never upscaled, before `onFilesSelected`. A file that cannot be decoded reaches the host unchanged. With none of these props set, behaviour is identical to before.

`src/__tests__/text-props.test.ts` gains five `NON_TEXT` entries (`at`, `capture`, `locale`, `min`, `max`); `MOSAIC_TEXT_PROPS` gains none, because every text prop of these blocks was already listed.

### Fixed — `text-props.test.ts` counts own `unknown` and type-parameter props as opaque (unreleased)

The opaque count read each prop's type after `getNonNullableType`, which turns `unknown` into `{}` and `T` into `T & {}`, so an own-declared `unknown` or bare type-parameter prop escaped it silently while `any` was counted. The flags are now read on the raw type. The fix surfaced one real escape, `row: T` on `MosaicDocumentCriteriaPanelProps` (MosaicDocumentCriteriaPanel.tsx:51), now declared in `OPAQUE` with its reason. Test-only, no package change.

### Fixed — `MosaicArtifactChart.theme.test.tsx` reads the shipped stylesheet from its own location (unreleased)

The theme test resolved the repo root with `process.cwd()`, so run from any directory other than the repo root it failed with `ENOENT <cwd>/src/styles.css` and skipped its 13 tests. It now resolves the root from `import.meta.url`. Class sweep: no other test under `src/` or `scripts/__tests__/` reads a path from `process.cwd()` or from a cwd-relative literal. Test-only, no package change.

### Fixed — the README phantom-name guard accepts type-only exports, like the catalog guard (unreleased)

`src/__tests__/derived/readme-matches-exports.test.ts` checked every `Mosaic*` name cited in `README.md` against the VALUE exports only, so the adaptive-grid example's `type MosaicAgentData` (a real type export of `src/index.ts`) was reported as a phantom and the derived-docs suite stood at 1 failed / 10 on `main`. The README check now uses the same surface as the catalog check in the same file (value exports plus type exports); a name that is neither still fails, naming it. Test-only, no package change.

### Added — `MOSAIC_TEXT_PROPS`, the list of props that carry user-facing text (unreleased)

Components take every user-facing word through a prop (`title`, `emptyMessage`, `aria-label`, `placeholder`, the `*Label` family ...) but no list of them was published, so each host's no-literal-strings guard typed its own and missed some. The root entry now exports `MOSAIC_TEXT_PROPS` (a sorted, readonly array of prop names) and its type `MosaicTextProp`. `src/__tests__/text-props.test.ts` derives the domain with the TypeScript compiler API from the props of every value exported by `src/index.ts` (props of type `string`, a string-literal union, `ReactNode`, or a function returning a string; item types and arrays of them followed) and fails, naming the prop and `file:line`, when a prop is neither in `MOSAIC_TEXT_PROPS` nor named in the test's `NON_TEXT` list with a reason, when a name is in both, or when an entry in either list is declared by no component. A type the checker cannot resolve throws instead of being skipped. No component changes.

### Fixed — `MosaicCardTitle` takes its heading level and no longer leaks unknown props to the DOM (unreleased)

`MosaicCardTitle` always rendered an `<h3>`, so a host could not give a card title the right place in its page's heading hierarchy, and a caller passing `render` (not a prop of this component) got `render="[object Object]"` as an HTML attribute. New prop `as?: "h1" | "h2" | "h3" | "h4" | "h5" | "h6"` (default `"h3"`, so every current usage renders the same tag, `data-slot` and classes), following the `as` convention of `MosaicAnimatedList`. `as` is consumed, never forwarded to the DOM. `render` is a TypeScript error like any prop outside `React.HTMLAttributes<HTMLHeadingElement>`, and a `render` that an untyped caller still passes is dropped before the spread, so it never reaches the DOM. No export is added or removed.

### Added — `MosaicReorderableList` keyboard typeahead, opt-in through `getTypeaheadLabel` (unreleased)

`MosaicReorderableList` takes a new optional prop, `getTypeaheadLabel?: (item: ReorderableItem) => string`. When it is set, typing printable characters on a focused row moves focus to the next row whose label starts with the typed text, ignoring case, and the search wraps past the end. Pressing the same letter again steps through the rows that start with it. The behaviour is the SDK's `createTypeahead`, wired in `reorderable-list.primitive.ts` the same way `MosaicQuickActionsMenu` wires it. Space and Enter still pick up and drop, and the arrows still move. While an item is picked up, typed characters neither move focus nor reorder. The search covers the whole list: with `virtualize`, a row outside the window is scrolled in with the virtualizer's `scrollToIndex`, then focused. Without the prop, the list behaves exactly as before.

**Fixed in the same change — a picked-up row under `virtualize`.** Before, pressing End, Home or many arrows while a row was picked up in a windowed list carried it outside the rendered window: the row unmounted, focus fell to the page and the closing Space never fired `onReorder`. The picked-up row and the row holding the Tab stop now stay mounted wherever they are (the virtualizer's `keep`), and the picked-up row is scrolled into view after each move (`scrollToIndex`). The root part's render state gains `moving` and `focused` (row ids or `null`). Tests: two unit cases (End, 30 ArrowDown) and a real-browser spec, `e2e/reorderable-list-virtualized.spec.ts` (End, Home, 30 ArrowDown, typeahead to an unmounted row), on the new Storybook story `VirtualizedWithTypeahead`.

FR — `MosaicReorderableList` reçoit une nouvelle prop optionnelle, `getTypeaheadLabel?: (item: ReorderableItem) => string`. Quand elle est fournie, taper des caractères sur une ligne focalisée déplace le focus vers la ligne suivante dont le libellé commence par le texte tapé, sans tenir compte de la casse, et la recherche reprend au début après la fin. Répéter la même lettre parcourt les lignes qui commencent par elle. Le comportement est le `createTypeahead` du SDK, câblé dans `reorderable-list.primitive.ts` comme dans `MosaicQuickActionsMenu`. Espace et Entrée saisissent et déposent toujours, les flèches déplacent toujours. Pendant qu'un élément est saisi, les caractères tapés ne déplacent ni le focus ni l'élément. La recherche couvre toute la liste : avec `virtualize`, une ligne hors de la fenêtre y est amenée par le `scrollToIndex` du virtualiseur, puis reçoit le focus. Sans la prop, la liste se comporte exactement comme avant.

**Corrigé dans le même changement — une ligne saisie sous `virtualize`.** Avant, appuyer sur Fin, Début ou de nombreuses flèches pendant qu'une ligne était saisie dans une liste fenêtrée l'emmenait hors de la fenêtre rendue : la ligne était démontée, le focus tombait sur la page et l'Espace final ne déclenchait jamais `onReorder`. La ligne saisie et la ligne qui détient l'arrêt de tabulation restent désormais montées où qu'elles soient (le `keep` du virtualiseur), et la ligne saisie est ramenée dans la vue après chaque déplacement (`scrollToIndex`). L'état de rendu de la racine gagne `moving` et `focused` (identifiants de ligne ou `null`). Tests : deux cas unitaires (Fin, 30 flèches bas) et un test en navigateur réel, `e2e/reorderable-list-virtualized.spec.ts` (Fin, Début, 30 flèches bas, typeahead vers une ligne non montée), sur la nouvelle story Storybook `VirtualizedWithTypeahead`.

### Added — UI SDK wave 2: keyboard menu navigation, `MosaicVirtualList`, `MosaicPopover` on the UI SDK popup (unreleased)

Three more behaviours come from `@ui-sdk/core` `0.1.0-beta.24`, each behind one mosaic file, and every existing prop API is unchanged.

- **`MosaicQuickActionsMenu` keyboard** (`menu-navigation.primitive.ts`: `createRovingFocus` + `createTypeahead`). Before, the menu could not be used from the keyboard. Now opening it moves focus to the first item and the items share one Tab stop. Up/Down move between items and wrap past either end, Home/End jump to the ends, and typing a character jumps to the next item whose label starts with it. Escape closes the menu and returns focus to the trigger. `href` items and `renderLink` elements are `role="menuitem"` and join the group.
- **`MosaicVirtualList`** (new export, with the `MosaicVirtualListProps` type). It is built on `createVirtualizer` (`use-virtual-rows.ts`). Only the rows in view plus the SDK's overscan are mounted: 5000 rows mount fewer than 100, and scrolling moves the window. Rows have a fixed height (`rowHeight`). `aria-setsize` and `aria-posinset` stay true to the full list. Props: `items`, `getKey`, `renderItem`, `rowHeight`, `height`, `overscan?`, `onEndReached?`, `aria-label` (from the host, no default), `className?`, `itemClassName?`. There is a Storybook story.
- **`MosaicPopover`** now runs on `createPopup` with `popoverPreset` (`popover.primitive.ts`) instead of `@base-ui/react/popover`. The popup element places itself beside the host's `anchor`: it sets `data-side` / `data-align`, keeps `sideOffset` at 4px, and flips to the other side when there is no room. The popup renders where the component renders and goes into the browser top layer, not a `document.body` portal. The separate `[data-slot="popover-positioner"]` wrapper is gone, and `[data-slot="popover"]` is the placed element. `initialFocus={false}` maps to the SDK's `"none"`, `true` to `"auto"`, and a ref to that element. Hosts testing in jsdom need an `Element.prototype.getAnimations` stub in the suites that render it (see `src/__tests__/helpers/stub-get-animations.ts`), because the SDK waits on a closing popup's animations. The stub is scoped per suite, not global, because `@base-ui/react` unmounts asynchronously when the method exists.

### Fixed — the theme tests of the 11 themed blocks catch every form of a colour literal, not only `oklch(` (unreleased)

The theme tests of `MosaicBlurredOrb`, `MosaicFallingPattern`, `MosaicIntegrationsBadge`, `MosaicFeatureCenteredMedia`, `MosaicFooterSimple`, `MosaicHeroSplit`, `MosaicLogosGrid`, `MosaicNavbar`, `MosaicPricingCard`, `MosaicStatsGrid` and `MosaicTestimonialsGrid` asserted only the absence of `oklch(`, so a hex (`bg-[#1a1a1a]`), an `rgb(`/`hsl(` value or a named colour passed them. The 11 copies of the check are replaced by one shared scanner, `src/__tests__/helpers/colour-literals.ts`, whose domain is the CSS Color 4 `<color>` grammar: the colour functions (`rgb`, `rgba`, `hsl`, `hsla`, `hwb`, `lab`, `lch`, `oklab`, `oklch`, `color`, plus `color-mix`), hex with 3/4/6/8 digits, the named colours read at run time from `csstype`'s `NamedColor` (through `@types/react`), and Tailwind palette utilities (`bg-red-500`, `text-white`) read from `tailwindcss/colors`. It reads class tokens after their variants (`-[…]` values and `[prop:value]`), `style` attributes and SVG colour attributes. `transparent`, `currentcolor` and theme references (`var(--…)`, `bg-(--x)`, token utilities) are not literals. A bracket value in a colour utility that is neither a literal nor a reference nor a dimension is reported as unrecognised and fails the test. The five kept literals (the two BlurredOrb default stops, the IntegrationsBadge and Navbar shadows) stay allowed only in the tests that render them. `src/__tests__/colour-literals.test.ts` holds one case per form.

### Fixed — the words guard classifies inline CSS declaration lists in a style position (unreleased)

`scripts/no-hardcoded-words-guard.mjs` failed on `main` on `MosaicReorderableList`'s `style: "touch-action:none;user-select:none"` ("unclassified shape"). New PASS D passes a literal only when BOTH hold: it is the value of an inline style (an object `style` property, `.style.cssText =`, `.style =`, or `setAttribute("style", …)`), and it is `prop:value(;prop:value)*` with every property in csstype's `PropertiesHyphen` (the set `React.CSSProperties` is typed against, read from the installed `csstype`, never typed in the guard) and every value token lowercase. "Note: delete" or "Status: none" as text, `title="Width:auto"`, a CSS-looking string outside a style position, an unknown property or a word value stay red. If `csstype` cannot be read the guard exits 2. Probe: `scripts/tests/probe-no-hardcoded-words-guard.sh` (PASS D section).

### Fixed — `pnpm ci:gate` reproduces one named CI event, with its history (unreleased)

`ci:gate` ran every event-conditional step of `ci.yml` at once and supplied none of the event's values: on a PR it also ran the push:main merge-commit guard, the PR-title guard checked a default instead of the PR's title, and in a shallow sandbox checkout four guards failed on "no merge base". It now takes the event: `--event pull_request --pr <n>` (values from `gh pr view`), `--event pull_request --base <sha> --head <sha> --title <str>`, or `--event push --ref refs/heads/main`; no `--event` exits 2. Each step's `if:` is evaluated against that event (a false one prints `SKIPPED <name> — if: <expr> is false for event <e>`) and its `${{ github.event.pull_request.* }}` env values are substituted from it. The grammar is the set `ci.yml`'s gate job uses (`<path> == '<literal>'` joined by `&&`, five context paths, listed in the script header); anything else, or an input the event was not given, exits 2 naming the step. Before any step runs, a missing `origin/main`, PR base or merge base is fetched from the repository's own remote (`origin`, else package.json `repository`) at depth 50/200/1000/5000 then `--unshallow`, and, because ci.yml's Checkout step sets `fetch-depth: 0` (the guard probes read historical commits far behind the merge base), a shallow checkout is completed with `--unshallow`; still missing exits 2 naming the refs. `--head` must be the checked-out HEAD; `--list` prints the plan. `gate-local`'s `buildPlan` gains `deferEvent` and exposes each step's raw `if:`/run/env; its own behaviour is unchanged. The steps run on a detached HEAD at `--head` (as CI's checkout of a PR is) and the caller's branch or detached sha is restored at the end, after a failing step, a refusal or SIGINT/SIGTERM/SIGHUP; a tracked file with uncommitted changes refuses (exit 2) before anything moves. From a checkout of the PR branch (detached or not: `git clone` of a detached checkout still checks out the branch at that commit), the four guard probes that clone the checkout (`probe-no-hardcoded-words-guard.sh`, `probe-pr-title-matches-diff.sh`, `probe-release-artifacts-guard.sh`, `probe-skills-standard-guard.sh`) had their `+refs/heads/*:refs/heads/*` fetch refused ("refusing to fetch into branch ... checked out"), silenced by `2>/dev/null || true`, so `origin/main` never reached the clone and they exited 1 "no base commit resolvable": they now fetch with `--update-head-ok`, unsilenced, and a fetch that fails or a base that does not resolve exits 2 (could not judge), never 1. `if:` `==` compares ignoring case, as GitHub's expressions do (`github.event_name == 'PULL_REQUEST'` is true for pull_request). Tests: `scripts/__tests__/ci-gate.test.mjs` (local bare repositories, no network), including a PR-branch checkout whose step clones it and needs `origin/main`, and each probe's own fetch run from a clone of a branch checkout.

Before the branch is put back, every tracked file a step rewrote (the Sandbox build regenerates `sandbox/next-env.d.ts`) is restored to `--head` with `git restore --staged --worktree` and listed (`CHECKOUT: restored N file(s) rewritten by steps: <paths>`, N=0 included), so a second `ci:gate` run in the same checkout is no longer refused as dirty; untracked files are left alone, and a restore that fails never reads as exit 0 and prints the command that finishes it.

### Added — `pnpm ci:gate`, the review gate command (unreleased)

`scripts/ci-gate.mjs` runs every step of the `ci` job of `.github/workflows/ci.yml` in order, reading the steps through `gate-local`'s `buildPlan` (no step list in the script, so it cannot drift from the workflow). One `STEP <n> <name> exit=<code>` or `SKIPPED <name> — <reason>` line per step, then `CI-GATE: <passed>/<total> steps passed`; exit 1 if a step failed, 2 if a step could not run for a missing host prerequisite. Documented in `docs/CONTRIBUTING.md` as the gate reviewers run in Boat.

### Fixed — every tsx example in README.md and docs/*.md compiles against the exported Props types; `pnpm docs:examples` keeps it so (unreleased)

The examples passed props the components do not declare (`MosaicAgentComposer` `name` / `onNameChange` / `onRoleSelect`…, `MosaicMultiTenantProvider` `workspaceId`, `MosaicAgentCard` `compact`) and omitted required ones (the host-owned labels of `MosaicAdaptiveNavigation`, `MosaicAdaptiveModal`, `MosaicDashboardLayout`, `MosaicAppSidebar`, `MosaicAgentComposer`, `MosaicAgentCard`, `MosaicOrgRoleBadge`, `MosaicMatchInput`), or used names they never declared. Each is rewritten to the exported types; prose prop lists follow. `scripts/check-docs-examples.mjs` (CI step "Docs examples typecheck") compiles every fence against `src/` and prints one CHECKED or SKIPPED line per fence. Known component defect, marked in place with an `expect-error` directive rather than hidden: the `clerkProvider` / `clerkSignIn` / `clerkSignUp` prop types reject the `@clerk/nextjs` 7 components they are meant to receive.

### Fixed — the comment-path guard reads every comment form and every citation form; five dead or misleading pointers corrected (unreleased)

`src/__tests__/comment-path-pointers.test.ts` failed only on a few comment shapes, so a dead path cited in another shape passed: a `./`-prefixed path, a block comment trailing code or spanning lines without a `*` gutter, a root file with no directory (`tsup.config.*.ts`), a `.css` or `.mdx` path, a trailing `#` comment in YAML or shell, and a `.claude/` path. It now reads comments with each language's grammar (the TypeScript parse already used by `scripts/source-tokens-shared.mjs` for TS/JS, block comments for CSS, word-start `#` outside quotes and here-documents for shell, the `yaml` CST plus every `run:` block for workflows) and derives the citation forms from `git ls-files` (top-level directories, root-file stems, extensions) instead of typed lists. `.claude/{rules,skills,hooks,agents}/…` is read as the external fleet-doctrine namespace only while the repository tracks no `.claude/` entry. A scanned file it cannot read, an extension with no grammar, or a reader refusal fails the test, named. Pointers fixed: `src/styles.css` cited an `analysis/` inventory that was never committed (now names commit f9e03b9); `scripts/tests/probe-release-artifacts-guard.sh` cited `./.git` and `./non-shipped.mjs` relative to another file; `scripts/build-registry-items.mjs` and `src/__tests__/release-artifacts-guard-r.test.ts` wrote example or fixture paths as if they were repository paths. No shipped component changes.

### Fixed — 11 shipped blocks follow the light/dark theme instead of painting literal OKLCH colours (unreleased)

`MosaicFeatureCenteredMedia`, `MosaicFooterSimple`, `MosaicHeroSplit`, `MosaicIntegrationsBadge`, `MosaicLogosGrid`, `MosaicNavbar`, `MosaicPricingCard`, `MosaicStatsGrid` and `MosaicTestimonialsGrid` wrote arbitrary `[oklch(...)]` values in their classNames, so they rendered their light look in both themes. Each literal is replaced by the wired token with the same role in both themes: `text-foreground` / `text-muted-foreground` for text, `border-border` for separators, `border-input` for outline-button edges, `bg-primary` + `text-primary-foreground` (+ `hover:bg-primary/90`) for the filled CTA, `hover:bg-accent` for ghost hovers, `bg-card` / `bg-background` / `bg-popover` for surfaces, `bg-secondary` for pills and initials avatars, `text-success-700` for the pricing check mark, `outline-ring` for the badge focus ring. The highlighted pricing card uses `border-primary/50 bg-accent`. `MosaicFallingPattern`'s default `color` is now `var(--border)` (was `oklch(0.85 0.005 250)`); the grid dot reads it through `style.fill`. Kept on purpose, with the reason in the code: the two drop-shadow tints (black in both themes, no shadow utility is wired) and `MosaicBlurredOrb`'s default chromatic gradient stops (no wired token carries a decorative glow; hosts pass `colors`).
### Fixed — the `MosaicClerkWebhookHandler` tests run the real svix; the sandbox lockfile can no longer go stale; README states the svix peer as declared (unreleased)

- **Tests against the real svix contract.** `MosaicClerkWebhookHandler.test.ts` no longer mocks `svix`: every request is signed with the installed svix (`Webhook.sign`) and verified through the handler. New poles: `Webhook.verify()` returns the parsed event (the `type` and `data` the handler reads), a foreign secret throws, a tampered body and a foreign secret each give `400` with no callback called. With `verify()` patched to return `undefined` (the svix 2.x shape named in `peerDependenciesMeta.svix.reason`), 7 of the 11 tests turn red; the former mocked suite stayed green under the same patch. The handler source is unchanged.
- **Sandbox lockfile checked against the root manifest.** `sandbox/pnpm-lock.yaml` records the root package's dependencies and peers for its `file:..` dependency, but a frozen install in `sandbox/` compares only the sandbox's own specifiers, so a root `package.json` change left it stale while the install still passed (it still pinned `@vantageos/mosaic-tokens` 0.7.0 and lacked `@ui-sdk/*`). It is regenerated, and `scripts/check-sandbox-lockfile.mjs` re-resolves it with pnpm in a scratch copy and compares byte for byte (exit 0 equal / 1 drift / 2 cannot judge). New scripts: `pnpm sandbox:install` (the check, then the frozen install; used by the CI sandbox step), `pnpm sandbox:lock` (regenerate, in the same commit as any root manifest change), `pnpm check:sandbox-lockfile`. Probe: `scripts/tests/probe-sandbox-lockfile-drift.sh`.
- **README.** The svix section said `svix` was a regular `dependencies` entry installed for every consumer. `package.json` declares it as an optional peer (`peerDependencies.svix: ^1.0.0`, `peerDependenciesMeta.svix.optional: true`); the README now says so: install `svix` yourself only if you use `MosaicClerkWebhookHandler`.

### Added — ui-sdk behaviours: `MosaicReorderableList`, `GrilleRegistre` row selection, `@ui-sdk/core` layer styles (unreleased)

Built on `@ui-sdk/core` + `@ui-sdk/react`, both `dependencies`, **pinned exact** (no `^`, no `~`) at `0.1.0-beta.24` — a pre-1.0 beta whose API can change between releases, so a bump is its own reviewed change, never a range drift.

- **`MosaicReorderableList`** (root entry): a listbox whose items reorder by pointer drag AND by keyboard (Space/Enter picks up, arrows/Home/End move, Space/Enter drops, Escape cancels). `onReorder(orderedIds)` fires once per drop; the order is controlled (`items`). Roving focus gives it one Tab stop. Every word (list name, role descriptions, keyboard instructions, screen-reader messages) comes from the host through `labels` — the library ships none. Optional windowing: `virtualize={{ threshold, rowHeight, viewportHeight }}` renders only the visible rows once `items.length` exceeds `threshold` (`createVirtualizer`); `aria-setsize` / `aria-posinset` stay true to the full list. No number is hard-coded: all three are props. Under windowing a pointer drag reorders among the rendered rows; keyboard moves reach the whole list.
- **`GrilleRegistre` row selection** (`/grid` entry), on `createSelection`: new, backward-compatible props `selectedIds?: readonly string[]` (controlled) and `onSelectionChanged?: (ids: string[]) => void`. A click selects one row, Ctrl/Cmd-click adds or removes one, Shift-click selects the range from the anchor in the grid's current sort/filter order, Ctrl/Cmd+A selects all then clears. Neither prop given: no row selection, exactly the previous behaviour. A click on a button, link or input inside a cell is left to that control.
- **Styles**: `src/styles.css` imports `@ui-sdk/core/layer.css` (the small cascade layer the behaviours need). `@ui-sdk/core/web.css` is deliberately NOT imported: its global rules (`a { color; text-decoration }`, `color-scheme`, `[data-slot] { box-sizing }`) would restyle every host. Colours stay mosaic-tokens.

### Fixed — `check:lucide-peer` and `check:recharts-peer` work when the temp directory is on another filesystem than the pnpm store (unreleased)

Both scripts copy the tree and its `node_modules` to `mktemp -d "${TMPDIR:-/tmp}/…"` and run `pnpm add` there. When that directory sits on another filesystem than the pnpm store (a tmpfs `/tmp`), pnpm picked a store next to it and refused with `ERR_PNPM_UNEXPECTED_STORE`; the output went to `/dev/null`, so the script exited 1 with no message. The store is now read from `node_modules/.modules.yaml` (the record pnpm checks) and passed as `--store-dir`; a missing record fails with exit 5 naming the file. A failing `pnpm add` now prints its full output on stderr and exits 6 naming the package spec. The version assertion, `tsc`, tests, range check and negative controls are unchanged.

### Fixed — the optional peer `lucide-react` admits 1.x: `^0.511.0 || ^1.0.0` (unreleased)

Up to `0.5.40-alpha` the optional peer was `lucide-react: ^0.511.0`, so a host on lucide-react 1.x could not install the package with npm (`ERESOLVE … Could not resolve dependency: peerOptional lucide-react@"^0.511.0" from @vantageos/mosaic-blocks`). The range is now `^0.511.0 || ^1.0.0`. The `./registre` entry imports five icons (`ChevronDown`, `ChevronUp`, `Maximize2`, `Minimize2`, `Pencil`), all exported by both majors. New committed check `pnpm check:lucide-peer` (`scripts/check-lucide-peer.sh`): in a throwaway copy it installs `lucide-react@^1`, runs `tsc` and the `./registre` tests, then asserts the declared peer range admits the installed version (fails naming the range otherwise; `LUCIDE_SPEC=0.400.0` is its negative control). Nothing else changes; a host on 0.511.x is unaffected.

### Fixed — `MosaicCreateOrgDialog.slugPlaceholder` is optional again (unreleased)

`slugPlaceholder` was added as a REQUIRED prop in `0.5.29-alpha` (#100, when the hardcoded `"acme-inc"` example was removed), so every caller written before it failed to type-check (`TS2741: Property 'slugPlaceholder' is missing`). It is now optional. Omitted, the slug field renders no placeholder: the library still ships no example word of its own, and the field keeps its visible label (`slugFieldLabel`) as its accessible name. Passing it is unchanged. Test: `MosaicOrgPanel.test.tsx` ("renders without slugPlaceholder (optional)"). The other required string props of the dialog are unchanged.

### Changed (BREAKING) — AG Grid components move to `@vantageos/mosaic-blocks/grid`, registry-screen blocks to `@vantageos/mosaic-blocks/registre`; the root entry no longer imports AG Grid, HeroUI or lucide (unreleased)

Since `0.5.39-alpha` the root entry (`dist/index.js`, `dist/index.cjs`) imported `ag-grid-community`, `ag-grid-react`, `@heroui/react` and `lucide-react` eagerly and declared all four required peers, so every host had to install them: a host that renders none of those components failed its production build (`Rollup failed to resolve import "ag-grid-community" from "@vantageos/mosaic-blocks/dist/index.js"`, then the same for `@heroui/react`). The components that need them now live behind their own entries:

- `./grid` (`src/grid.ts`, `dist/grid.*`) — AG Grid: `GrilleRegistre` (+ `GrilleRegistreProps`), `registreGridTheme`, `fitGridWidthStrategy`, `refitColumns`, `MosaicDocumentTable` (+ `MosaicDocumentTableProps`, `MosaicDocumentTableRowContext`).
- `./registre` (`src/registre.ts`, `dist/registre.*`) — HeroUI + lucide: `RegistreEcran`, `PanneauRegistreShell`, `RegistreLigneDetail`, `ChoixColonnes`, `estVisible`, and the types `RegistreEcranLabels`, `RegistreEcranProps`, `PanneauRegistreShellLabels`, `PanneauRegistreShellProps`, `CorrectionChamp`, `RegistreLigneDetailLabels`, `RegistreLigneDetailProps`, `ChoixColonnesLabels`, `ChoixColonnesProps`, `ColonneChoisie`, `ColonneRegistre`, `EtatVisibilite`, `TypeColonneRegistre`.

The root entry imports none of these, and `ag-grid-community`, `ag-grid-react`, `@heroui/react` and `lucide-react` are optional peers (`peerDependenciesMeta`). HeroUI stays the library the registry-screen blocks are built on; nothing is rewritten off it. Every other export, including `MosaicDocumentCriteriaPanel` and the document-review logic, stays at the root.

**Migration:**
- `import { GrilleRegistre, MosaicDocumentTable } from "@vantageos/mosaic-blocks"` becomes `import { GrilleRegistre, MosaicDocumentTable } from "@vantageos/mosaic-blocks/grid"` (same for `registreGridTheme`, `fitGridWidthStrategy`, `refitColumns` and their types), with `ag-grid-community` and `ag-grid-react` installed.
- `import { RegistreEcran, PanneauRegistreShell, RegistreLigneDetail, ChoixColonnes, estVisible } from "@vantageos/mosaic-blocks"` becomes the same import from `"@vantageos/mosaic-blocks/registre"` (and the `ColonneRegistre`/labels/props types), with `@heroui/react` and `lucide-react` installed. A known host importing `RegistreEcran` from the root (pujol-reporting) changes that import path.
- A host that renders none of them changes nothing and installs none of the four packages.

- Proof: `e2e/root-without-grid/run.sh` packs the package and builds three consumers with `vite build`, peer auto-install off: one of the root entry with none of the four packages installed (asserted absent), one of `./registre` with HeroUI and lucide, one of `./grid` with AG Grid. `e2e/root-without-grid/census.mjs` lists, from a TypeScript parse of every built entry, the packages each loads; it fails when the root loads any of the four or any package that is neither a dependency nor a required peer, when `./grid` loads HeroUI or lucide, or when `./registre` loads AG Grid.
- The component surface is the set of component entries in package.json `exports` (`componentBarrels` in `scripts/docs-counts-shared.mjs`: `src/index.ts`, `src/grid.ts`, `src/registre.ts`; `./server` declared out in `NON_COMPONENT_ENTRIES`). docs-counts, the README guard, the prop-contract coverage test and `registry-json-derive` read every barrel, so the moved exports stay counted, checked and published as registry items: the README and catalog counts and `registry.json` are unchanged (`node scripts/registry-json-derive.mjs --stdout | cmp - registry.json`). `registry-json-derive` pins the primary of `registre` and `document-review` (`PINNED_PRIMARY_DIRS`) so the item names do not depend on barrel order. The no-hardcoded-words guard scans every client bundle (`dist/index.cjs`, `dist/grid.cjs`, `dist/registre.cjs`), its ratchet counted across them; `prepend-use-client` adds the directive to every component entry.
- The version is not bumped here: the release-artifacts guard forbids it, the bot derives it after merge.

### Fixed — the DropdownMenu and Combobox arrow-key tests check that the active item moves (unreleased)

`MosaicDropdownMenu.test.tsx` ("navigates items with ArrowDown / ArrowUp keys") and `MosaicCombobox.test.tsx` ("navigates items with ArrowDown", now "… / ArrowUp keys") pressed the arrow keys and asserted nothing afterwards, so they passed with keyboard navigation disabled. Each now checks after every key that exactly one item carries `data-highlighted`, that it is the expected item, and that it holds DOM focus (Menu) or is the input's `aria-activedescendant` (Combobox). Test-only change.

### Fixed — `extractRealExports` masks comments itself: an `export { X }` inside a comment is no longer counted (unreleased)

`extractRealExports` (`scripts/docs-counts-shared.mjs`) ran its regexes over the text it was given. `scripts/docs-counts.mjs` and two tests passed the raw `src/index.ts`, so `// export { X } from "./x";`, a block comment or a JSDoc example was counted as a real export and the README counts moved; `registry-json-derive.mjs` alone masked first. The class is closed at the function: it now masks comments, regex literals and string content (`maskCommentsAndStrings(src, false, "src/index.ts")`; the specifier text is never read) before matching, so every caller reads the same count. Masking is length-preserving, so the fail-closed errors keep their line numbers; masking already-masked text is a no-op. `registry-json-derive.mjs` drops its now-redundant caller-side mask (output unchanged, probe green). Tests: `src/__tests__/docs-counts-export-domain.test.ts` (one mutation per comment form on the real `src/index.ts`, positive pole, idempotence, line number). Scripts and tests only; no shipped code changes. Task k17bbzm6t33ardm0bc7vwsy3918jtbx7.

### Fixed — the theme-tokens guard and `maskCommentsAndStrings` read tokens from the shared parse, never pair quotes (unreleased)

Three more hand-written quote scanners carried the defect the no-hardcoded-words guard just lost: a quote inside a comment or a regex literal is not a delimiter, yet it paired with the next quote below it and formed a fake string over real code. The parse-based token reader moves out of `scripts/no-hardcoded-words-guard.mjs` into **`scripts/source-tokens-shared.mjs`** (`readSourceTokens`, `blankRanges`, `loadTypeScript`, `SourceReadRefusal`; typed by `source-tokens-shared.d.mts`), and the guard imports it with its behaviour unchanged.

- **`scripts/theme-tokens-declared-guard.mjs`** — FORM 1 (`extractClassStringCandidates`) paired quotes over the whole file, comments included: an apostrophe in `// the column's width` swallowed the real string below it and an undeclared utility went unnamed. FORM 2 (`extractStringLiteralsSkippingComments`) skipped comments but not regex literals: a quote in `/'/` did the same. Both now read the string tokens of a parse of the file (by its extension, `.ts` / `.tsx`); the offsets they return and the static-text-with-U+0000 form of a template are unchanged. A file that does not parse, or a text-bearing token kind outside the census, refuses the run (exit 2, file named). JSX text is declared ignorable at the call site (this guard judges string literals only).
- **`scripts/docs-counts-shared.mjs` `maskCommentsAndStrings(src, keepStrings, fileName)`** (callers: `scanExportStatements`, `registry-json-derive.mjs` `specifiersIn` and its barrel cross-check) — it skipped comments but not regex literals, so an `import` or `export` line below `const re = /'/;` was masked as string content and its statement vanished; the output was also a different length from the input. It now blanks comments, regex literals and JSX text, keeps string and template delimiters, blanks string content unless `keepStrings`, and keeps the code inside a template's substitutions visible. Output length and line breaks equal the input's. Unparseable input throws `SourceReadRefusal` naming the file (`registry-json-derive` maps it to exit 2).
- Tests: `src/__tests__/source-tokens-shared.test.ts`, `docs-counts-mask-comments.test.ts`, `theme-tokens-declared-guard-forms.test.ts`, three cases in `registry-json-derive-dependencies.test.ts`; `scripts/tests/probe-theme-tokens-declared-guard.sh` gains section D1 (one mutation per hiding form on three real components chosen by a stated rule). `probe-no-hardcoded-words-guard.sh` and `probe-release-artifacts-guard.sh` install the shared module into their clones.
- Not moved, stated at its site: the cursor `skipLiteral` of the children walker in `no-hardcoded-words-guard.mjs` (it runs only on text the token reader already stripped of comments and regex literals, and fails closed). Scripts and tests only; no shipped code changes. The version is not bumped here.

### Fixed — the no-hardcoded-words guard reads string tokens from a parse, never pairs quotes across comments (unreleased)

**`scripts/no-hardcoded-words-guard.mjs`** (the SIN-01 guard on `dist/index.cjs`) paired quote characters across the raw text, so an apostrophe in a comment (`// the column's width`) paired with the next single quote below it and formed a fake string: a false positive, and a real word between two comment apostrophes was swallowed into that fake pair and never named (a false negative). It now reads text only from the tokens of a full `typescript` parse (already a devDependency): `StringLiteral`, `NoSubstitutionTemplateLiteral`, and the static segments of a template (`TemplateHead` / `TemplateMiddle` / `TemplateTail`). Comments and regex literals contribute no text and pair nothing. The guard refuses to judge (exit 2) on a parse error, on a text-bearing token kind it does not classify, or on any character that is neither a token nor a comment. Every existing form (PASS A, B, C, the exemptions, the BASELINE ratchet) is unchanged. `pnpm build` output: zero offenders before and after. Probe `scripts/tests/probe-no-hardcoded-words-guard.sh` gains: one mutation per comment form (`//`, `/* */`, JSDoc), each with an apostrophe beside a new single-quoted CSS-selector string, injected into real component files derived by rule (the first three with a string argument inside a multi-line `cn(` call), landing asserted in the built bundle, guard required to add no offender; one mutation per token kind on real bundle lines (string, template, template with substitution, words hidden between comment apostrophes, regex quotes); a census check against `ts.SyntaxKind`; refusals for an unparseable bundle and for a `JsxText` token. Its injected subjects are `zq` nonces proven absent by the shared `subject_sites` predicate. The version is not bumped here.

### Fixed — `pnpm gate:local` is a usable self-gate: the words-guard probe controls its subjects, the real-browser step names what it lacks (unreleased)

**`scripts/tests/probe-no-hardcoded-words-guard.sh`** (gate step "Probe — no hardcoded words guard bites") — the 22 PASS C member forms injected typed words; `"print"` already existed in `src/components/registre/GrilleRegistre.tsx`, so the probe declared itself invalid and the step was red on every run. Each slot's word is now derived at run time: the preferred word is kept only when one shared predicate (`subject_sites`) proves it absent as a string literal from the clone's `src` and from the clean baseline bundle, and not taken by another slot; otherwise the first reserve word that passes. A slot no candidate passes refuses the probe, naming the slot and each rejected candidate with its site. An independent check re-proves every injected word absent and names the collision if the derivation is bypassed. The PASS C `zq*` nonces, whose expected offender count also assumed their absence, go through the same predicate.

**`scripts/gate-local.mjs`** — a step that runs `playwright test` (directly or through a package script) is checked before it runs: Playwright's own `--dry-run` of the job's install line names the browser directories; a missing one, or a system library a present browser cannot load (`ldd`, Linux), reports the step `COULD-NOT-RUN` with the missing items and how to provision them (`pnpm gate:local --install-browsers`, no root; `sudo … install-deps` for libraries). Such a step is never executed into a generic red and never counted as passed; a run with no failure but a could-not-run step exits 2. Scripts only; no shipped code changes.

### Fixed — registry-json-derive tells a refusal from a violation by exit code (unreleased)

**`scripts/registry-json-derive.mjs`** — three exit states. `0` clean; `1` a violation found in artifacts it fully read (an item missing or stale, saved dependencies that drifted from the imports, an import of a package `package.json` does not declare — the `DerivationViolation` class, the only one mapped to 1); `2` with `REFUSING TO JUDGE: <what>` when it could not read something it needs (an unreadable, absent or malformed file, an export form or a non-literal `import()`/`require()` it cannot read, a declared exception it cannot apply, `--check` with `--stdout`). Any other error also maps to 2 (fail-closed). `non-shipped.mjs` is now imported inside the handler, so a missing `tsconfig.test.json` or `.storybook/main.ts` also refuses with 2 instead of ending the process with 1. Script and test only; no shipped code changes.

### Fixed — MosaicSelect and MosaicToolToggleList tests wait for an interactive popup (unreleased)

`MosaicSelect.test.tsx` ("closes popup on Escape key", "selects an item and calls onValueChange") and `MosaicToolToggleList.test.tsx` (option click) sent Escape or an option click as soon as the option text was in the DOM. base-ui opens the Select inside `requestAnimationFrame`; at that instant the document-level Escape listener (a passive effect) is not attached yet and the positioner still carries `pointer-events: none`, so the interaction was dropped and the test failed under load. The tests now wait until focus is inside the popup, which base-ui sets in a later frame. Test-only change.

### Added — GrilleRegistre pagination and localeText (unreleased)

**GrilleRegistre** (`src/components/registre/`) gains four optional props forwarded to AG Grid: `pagination?: boolean`, `paginationPageSize?: number`, `paginationPageSizeSelector?: number[] | boolean` and `localeText?: Record<string, string>` (grid UI text keyed by AG Grid locale key; the host owns the language). Omitted, each stays at AG Grid's own default, so existing hosts are unchanged: the `GrilleRegistreProps` declaration in `dist/index.d.ts` gains these four members and nothing else. The version is not bumped here: the release-artifacts guard forbids it, the bot derives it after merge.

### Fixed — registry items carry the dependencies their files import (unreleased)

**`scripts/registry-json-derive.mjs`** — an item's `dependencies` is now always the derivation from the real import statements of its files (comments and string literals masked), for every item; the saved list of an existing item is no longer preserved. Before this fix, 52 of 140 items in `registry.json` on `origin/main` @ e735ce0 carried a list that differed from their imports (measured by the new test in `src/__tests__/registry-json-derive-dependencies.test.ts`, which compares every item's saved list with `dependenciesOfFiles` over its files): 44 omitted `class-variance-authority`, `mosaic-document-table` omitted `ag-grid-community`, and 7 listed `@clerk/nextjs`, `@vantageos/cloud-identity` or `next-themes`, packages named only in their comments. A host installing those items from the registry got the wrong packages. `title`, `description` and `type` stay curated. `pnpm registry:derive --check` now also names every item whose saved `dependencies` differs from the derivation (probe `scripts/tests/probe-registry-json-derive.sh` mutates one real item per drift form: a missing package and an extra one). `registry.json` and the 52 affected `r/*.json` files are regenerated by `pnpm registry:derive` and `pnpm build:registry-items`; only their `dependencies` fields change, so `pnpm check:registry-items-drift` stays at 0. The version is not bumped here.

### Fixed — MosaicToolToggleList test no longer races the Select open (unreleased)

`MosaicToolToggleList.test.tsx` queried the approval option with a synchronous `getByRole` right after clicking the trigger, but base-ui Select opens on `mousedown` inside `requestAnimationFrame`, so under load the query ran before the popup mounted. Both option queries now `await screen.findByRole("option", …)`. Test-only change.

### Changed — MosaicDocumentTable renders through GrilleRegistre (unreleased)

**MosaicDocumentTable** (`src/components/document-review/`) — rebuilt as a composition of `GrilleRegistre` (AG Grid) instead of `MosaicDataTable`, so a document-review screen and a registry screen render through one table component. The public API is unchanged: `MosaicDocumentTableProps<T>`, `MosaicDocumentTableRowContext` and the function signature are identical in `dist/index.d.ts`. Behaviour kept: the column model and its visibility, the first column's real `<button>` (each row's keyboard stop — grid cells take no focus of their own), controlled or internal selection, `renderPanel` with `orderedRowIds`, the host's row order (no sort, no filter), `emptyMessage` (now the grid's no-rows overlay). One timing difference: a click is resolved through AG Grid's `cellClicked`, which AG Grid dispatches asynchronously, so `onSelectedRowChange` fires on the next task rather than inside the click handler. `MosaicDataTable` itself is unchanged. **GrilleRegistre** gains an optional `messageVide?: string` — the text of the grid's no-rows overlay (AG Grid's provided overlay, `overlayComponentParams.noRows.overlayText`); omitted, AG Grid's default stays. The version is not bumped here: the release-artifacts guard forbids it, the bot derives it after merge.

### Added — registry-screen blocks (unreleased)

**GrilleRegistre / RegistreEcran / PanneauRegistreShell / RegistreLigneDetail + `ChoixColonnes`** (`src/components/registre/`) — moved from the first host application so every registry screen mounts one grid, one chrome and one row panel. `GrilleRegistre<T>`: AG Grid Community from the caller's `columnDefs`, `getRowId`, global quick filter, every column sortable/filterable (floating filter)/resizable; optional `theme` (default `registreGridTheme`, HeroUI variables). `RegistreEcran`: fullscreen section (Escape leaves, body scroll locked, an open overlay takes Escape first), controlled global search and column chooser, toolbar slots. `PanneauRegistreShell`: HeroUI Drawer, left-edge resize, ArrowUp/ArrowDown row navigation (ignored inside an editable field — reuses `isEditableTarget`), prev/next footer, `forceWidthRatio`. `RegistreLigneDetail`: per-field detail driven by `ColonneRegistre` (pencil on editable fields, computed label otherwise, correction line), one write path `onSaveField(champ, saisie)`. Every word is a required `labels` prop; amounts, numbers and the edit decimal separator are required host formatters. New peer dependencies: `@heroui/react ^3.2.5`, `ag-grid-community ^36.1.0`, `ag-grid-react ^36.1.0`, `lucide-react ^0.511.0`. Test setup polyfills `CSS.escape` (react-aria reads it on mount). The version is not bumped here: the release-artifacts guard forbids it, the bot derives it after merge.

### Added — document review (unreleased)

**MosaicDocumentTable / MosaicDocumentCriteriaPanel + `src/lib/document-review/`** — generic, vocabulary-free parts for a document-review screen. `MosaicDocumentTable<T>` composes `MosaicDataTable`: rows and a column model from props, column visibility from the model (`defaultVisible`, or a `columnVisibility` override), row selection (click, or the first cell's real button) opens `renderPanel`. `MosaicDocumentCriteriaPanel<T>` composes `MosaicTabs` + `MosaicResizableSplitPane` + `MosaicPdfViewer` + `MosaicEditableCell`: it opens on **Compare** (document left, fields right) with no interaction; each field is editable and shows a host-supplied provenance label; an edit reports `{ rowId, field, input, by, provenance }` to `onCorrect`; prev/next walk the host's row order. Every word is a prop (`labels`, column labels): required, no default. Stack-free logic: `ReviewPanelTab` / `INITIAL_REVIEW_PANEL_TAB`, `neighbourRowId`, `applyFieldCorrection` (validate, write, keep the first original + corrected + who/when/provenance, failed write returns the row from before, an unechoed write is `confirmed: false`), `ReviewColumn` model with `visibleColumns` / `toggleColumnVisibility`. Declared: `./lib/document-review/index.js` joins `NON_REGISTRY_SOURCES` in `scripts/registry-json-derive.mjs` (same status as `./hooks/useMediaQuery.js`). The version is not bumped here: the release-artifacts guard forbids it, the bot derives it after merge.

### Changed

**BREAKING (per component) — nine hardcoded English unit words removed; each is now a REQUIRED host-supplied formatter prop (no default, no fallback).** The library ships zero user-facing words of its own for these sites.

- **MosaicAgentComposer / MosaicAgentComposerDesktop / MosaicAgentComposerMobile** — new required `formatContextWindow: (tokens: number) => string` on the shared `MosaicAgentComposerProps` (replaces `"{n} context"`). Hosts own number formatting, unit word and word order.
- **MosaicAdaptiveNavigation** — new required `formatDuration: (seconds: number) => string` (replaces `"{n}s"` in both the mobile accordion and the desktop tab strip).
- **MosaicTemplateGallery / MosaicTemplateCard** — new required `formatAgentCount: (count: number) => string` (replaces `"{n} agents"`) and `formatUsageCount: (count: number) => string` (replaces `"{n} uses"`); the gallery forwards both to every card.
- **MosaicActivityFeed / MosaicActivityItem** — new required `formatMessageCount: (count: number) => string` (replaces `"{n} messages"`); the feed forwards it to every row.
- **MosaicMultiOrgIndicator** (`org-panel`) — new required `formatOrgCount: (count: number) => string` (replaces `"{n} orgs"`, both the button and the badge variants).

**no-hardcoded-words guard (PASS C) — a word in a `children` expression is judged wherever the walk reaches it.** Every string or template literal inside a rendered JSX `children` value is rendered by default: spread elements (`[...["a"]]`), call arguments (`Array.of("a")`, `String("a")`, `.concat(["a"])`), nested arrays, conditionals and template interpolations are walked. A call whose callee the walk cannot classify (`fmt("a")`, a computed callee, `createElement`, a callback-taking member) exits 2 naming the call; only calls proven not to return their arguments, element constructors (`jsx`/`jsxs`) and statements of a function body outside `return` are exempted, each stated in the guard header. The probe pins its own pnpm from `package.json` and names the failing setup step.

**no-hardcoded-words guard — the rendered-child position is judged before the `KeyboardEvent.key` exemption.** A key-set word (`Delete`, `Home`, `End`, `Enter`, `Tab`, ...) rendered as a JSX child (`{display}Delete`) used to pass unjudged because the key-set exemption ran first. PASS C now decides first; the exemption keeps only the non-rendered positions (`.key ===` operand, array / `Set([...])` member, `case` label of a `switch` on `.key`), stated in the guard header. Tooling only, no version bump.

### Added — 0.5.18-alpha

**MosaicTagInput** (`src/components/tag-input/`) — presentational tag/chip input with optional autocomplete. Fully controlled: `tags: string[]`, `onAddTag`, `onRemoveTag`, required `placeholder` + `removeTagAriaLabel` (per-tag, no default). `Enter` commits the trimmed typed value (rejecting empty/duplicate); `Backspace` on an empty field removes the last tag. `maxTags?` refuses loudly — the input exposes `aria-disabled="true"` + `data-max-reached="true"`, never a silent no-op. `suggestions?` filtered with `@base-ui/react/combobox`'s `useFilter({ sensitivity: "base" }).contains`, excluding already-selected tags. 10 TDD tests.

### Added — 0.5.17-alpha

**MosaicResizableSplitPane** (`src/components/resizable-split-pane/`) — presentational resizable two-pane content layout. Forms a pair with `MosaicPdfViewer`: replaces the modal document-preview pattern (see document OR edit fields, never both) with a draggable side-by-side split. Props: `main`, `side` (both `React.ReactNode`), `sideWidth?`/`onSideWidthChange?` (host-controlled percentage), `isSideCollapsed?`/`onToggleSideCollapsed?`, required `collapseButtonAriaLabel` + `resizeHandleAriaLabel` (no default). Resize via pointer drag on the handle or `ArrowLeft`/`ArrowRight` on the keyboard-focusable `role="separator"` handle (`aria-orientation="vertical"`, `aria-valuenow`/`aria-valuemin`/`aria-valuemax`). No split-pane library dependency. 17 TDD tests, including a mutation-proven `pointermove`/`pointerup` listener-cleanup-on-unmount test.

### Changed — Tech Debt (DETTE A + B)

**DETTE A — react-doctor allow-list for 3 cva/compound false-positives (config only)**
Added `react-doctor.config.json` with an `ignore.overrides` entry that scopes the `react-doctor/only-export-components` rule to three files that legitimately export non-component utilities alongside components:
- `src/components/button/Button.tsx` — `buttonVariants` (cva helper, public API)
- `src/components/badge/MosaicBadge.tsx` — `badgeVariants` (cva helper, public API)
- `src/components/field/MosaicField.tsx` — `MosaicField` compound via `Object.assign`

These are deliberate library patterns, not fast-refresh violations. The config uses the per-file, per-rule `ignore.overrides` mechanism (see react-doctor config schema). Zero component source files were edited; zero other rules or files were suppressed. Full-scan `only-export-components` errors: 3 → 0.

**DETTE B — MosaicField ref-forwarding test**
Added one unit test to `src/components/field/MosaicField.test.tsx` proving the React-19 ref-as-prop pattern forwards a ref through `MosaicField` (root) to the underlying `<div>` DOM element. Mirrors the ref-forwarding test style from `Button.test.tsx` and `MosaicInput.test.tsx`. Test count: 167 → 168.

### Added — T4 (rescoped Option A)

Two net-new deliverables landing in this wave. Four additional patterns (MosaicNavbar, MosaicStatsGrid, MosaicLogosGrid-static, MosaicPricingCard) were already shipped in Batch A and are subsumed here by reference.

**MosaicFeature3Col** (`src/components/feature-3col/`) — new 3-column feature grid section, distinct from the existing `MosaicFeatureCenteredMedia` (which is a single centered layout with media slot). Props: `heading?`, `subtext?`, `features: Feature3ColItem[]` (each item: `id`, `title`, `body`, `icon?`). Responsive: 1 column on mobile, 3 columns at `md+`. Optional icon slot per cell. `data-slot="feature-3col"` on root `<section>`, `data-slot="feature-3col-item"` on each cell. React-19 ref-as-prop. OKLCH semantic tokens only. 8 TDD tests.

**MosaicLogosGrid stagger-motion variant** — opt-in `stagger?: boolean | number` prop added to the existing `MosaicLogosGrid` (DRY, no new component). When truthy, logos animate in with a CSS keyframe staggered reveal (`mosaic-logo-in`), applying per-item `animation-delay` increasing by `stagger` ms (or 80ms default when `true`). Fully backward-compatible: existing behavior is preserved when `stagger` is omitted. Respects `prefers-reduced-motion: reduce` — no animation or delay applied when set. Same keyframe injection pattern as `MosaicAnimatedList`. 4 new TDD tests.

### Changed

- **MosaicLogosGrid stagger keyframe** (`mosaic-logo-in`) now ships statically in `styles.css` instead of runtime injection (cleaner SSR, no runtime `<style>` insertion). Stagger requires importing `@vantageos/mosaic-blocks/styles.css` (already required for theming).
- **MosaicFeature3Col** icon-slot now uses `size-10` Tailwind shorthand instead of separate `h-10 w-10`. Behavior identical.
- Added MIT LICENSE file (backs package.json license:MIT); corrected package description (no longer "not yet published"). Ships in next publish — 0.1.0-alpha.1 already live, no republish.

## [0.1.0-alpha.1] — 2026-06-15

### Added

- Shippable `@vantageos/mosaic-blocks/styles.css` default OKLCH token set: 19 semantic tokens (`background`, `foreground`, `card`, `card-foreground`, `popover`, `popover-foreground`, `primary`, `primary-foreground`, `secondary`, `secondary-foreground`, `muted`, `muted-foreground`, `accent`, `accent-foreground`, `destructive`, `destructive-foreground`, `border`, `input`, `ring`), light `:root` block + dark `[data-theme="dark"]` block, `@theme inline` Tailwind v4 mapping for all 19 tokens, branding-swappable via var override per Rule #2.
- npm publish wiring: `"private": true` removed, `"license": "MIT"`, `"publishConfig": { "access": "public" }`, `repository` + `homepage` fields, `"./styles.css": "./dist/styles.css"` export entry.
- `scripts/copy-assets.mjs`: copies `src/styles.css` → `dist/styles.css` as part of the `build` script.
- Sandbox (`sandbox/src/app/globals.css`) now imports `@vantageos/mosaic-blocks/styles.css` — export exercised by `sandbox:build`.

### Added — T3-C Batch C: 10 base-ui atoms (2026-06-15)

Ten interactive/static atoms ported onto `@base-ui/react@1.5.0` primitives, completing the
11-atom Batch C set (MosaicButton shipped in T0-ARCH). All props-driven, OKLCH theme-reactive,
branding-swappable, `data-slot` API. RED-first TDD: 82 new tests across 10 files, 100% passing.

| Atom | Primitive | Notes |
|------|-----------|-------|
| `MosaicCard` (+Header/Title/Description/Content/Footer) | style-only | composable surface |
| `MosaicBadge` | style-only | cva: default/secondary/destructive/outline |
| `MosaicAvatar` | `@base-ui/react/avatar` | image + fallback |
| `MosaicInput` | `@base-ui/react/input` | ref → native input |
| `MosaicInputGroup` | composition | prefix/suffix addons |
| `MosaicField` (+Label/Control/Description/Error) | `@base-ui/react/field` | wired a11y associations |
| `MosaicSwitch` | `@base-ui/react/switch` | controlled + uncontrolled, role=switch |
| `MosaicSelect` | `@base-ui/react/select` | items[] API, keyboard nav |
| `MosaicCombobox` | `@base-ui/react/combobox` | useFilter "contains", native in 1.5.0 |
| `MosaicDropdownMenu` | `@base-ui/react/menu` | trigger + items[], keyboard nav |

**base-ui 1.5.0 API notes:** `onValueChange` receives `(value, eventDetails)` (value can be `null`);
`Field.Error` renders `<div>` with `match` prop; `Select.Value` needs a render child for label mapping;
`Menu.Trigger` uses `render` prop (not `asChild`); `Switch.Root` dispatches PointerEvent (tests use keyboard).

**Gates (all green):** test 98/98 (13 files) · typecheck 0 · biome 0 · tsup ESM+CJS+DTS · sandbox:build static (Rule #19).

### Added — T3-A Batch A: 8 landing-section blocks (2026-06-15)

Eight production-ready landing page section blocks ported from heyfabrika/styleui (MIT).
All blocks are fully props-driven — zero hardcoded branding, colors, copy, or logos.
OKLCH CSS tokens throughout (no pure `#000`/`#fff`).
RED-first TDD: 35 new tests (8 new test files), 100% passing.

| Block | Props API (key props) |
|-------|-----------------------|
| `MosaicNavbar` | `logo`, `links[]`, `cta?` — scroll-aware hide-on-scroll-down, mobile menu |
| `MosaicHeroSplit` | `title`, `subtitle`, `eyebrow?`, `cta?`, `ctaSecondary?`, `media?` |
| `MosaicFeatureCenteredMedia` | `title`, `body`, `features[]?`, `media?` |
| `MosaicStatsGrid` | `stats[] {label, value}`, `heading?`, `subtext?` |
| `MosaicPricingCard` | `tier`, `price`, `features[]`, `cta`, `highlighted?` |
| `MosaicLogosGrid` | `logos[] {name, src, width?, height?}`, `heading?` |
| `MosaicTestimonialsGrid` | `testimonials[] {id, quote, author, role, avatar?, logo?}`, `heading?` |
| `MosaicFooterSimple` | `columns[] {id, heading, links[]}`, `legal`, `logo?`, `social[]?` |

**New dependencies:** none — motion/react intentionally excluded (CSS transitions used
instead for bundle budget). Native `<img>` used (lib-portable; wrap with `next/image`
at consumer level).

**Gates (all green):**
- `pnpm test`: 38/38 (10 files)
- `pnpm typecheck`: 0 errors
- `pnpm lint` (biome): 0 errors
- `pnpm build` (tsup ESM+CJS+DTS): success
- `pnpm sandbox:build` (Next.js 16): static / 0 errors

### Added — Documentation (2026-06-15)

- `docs/ARCHITECTURE.md` — library layers, @base-ui/react foundation, OKLCH theme system (consumer-provided semantic tokens, `data-theme` dark mode, planned `styles.css` export), distribution model.
- `docs/USAGE.md` — npm + shadcn-registry consumption, required theme setup, full component catalog.
- `docs/CONTRIBUTING.md` — TDD RED-first workflow, local + CI gates, naming/theming conventions, docs-sync obligation.
- `README.md` — added Documentation index (relative links), Install section, and a component Catalog table with per-batch ship status.

### Added — T3-B Batch B: 6 utility blocks + useMediaQuery (2026-06-15)

6 utility blocks + 1 hook ported from heyfabrika/styleui (MIT). All theme-reactive via OKLCH CSS vars. Zero hardcoded branding. Zero new runtime dependencies.

- `MosaicCounter` — animated metric count-up via requestAnimationFrame (easeOutExpo). Props: `value`, `duration?`, `format?`. Respects `prefers-reduced-motion`.
- `MosaicThemeToggle` — light/dark/system theme toggle. Flips `data-theme` on `document.documentElement`. Props: `themes?`, `onChange?`, `label?`.
- `MosaicBlurredOrb` — decorative blurred gradient orb. Pure CSS (`filter: blur`). Props: `colors?`, `size?`, `position?`, `blur?`, `opacity?`. `aria-hidden`.
- `MosaicAnimatedList` — staggered reveal list via CSS keyframe + inline `animation-delay`. Props: `stagger?`, `children`, `as?`. Respects `prefers-reduced-motion`.
- `MosaicIntegrationsBadge` — integration pill badge. Renders as `<a>` when `href` provided. Props: `label`, `logo?`, `href?`, `target?`.
- `MosaicFallingPattern` — animated dot-grid background (SVG pattern + CSS falling dot animation). Props: `density?`, `color?`, `animationDuration?`. `aria-hidden`.
- `useMediaQuery(query): boolean` — SSR-safe media query hook; subscribes via `addEventListener("change")` in effect only.

**Bundle decision:** `motion` (framer-motion) evaluated and rejected — all animations achievable with native rAF + CSS keyframes. 0 new runtime deps. Registry: 6 blocks added. Tests: RED-first, 25 new.

### Added — T1.5 CI Workflow (2026-06-15)

Hard-failing GitHub Actions CI workflow (`.github/workflows/ci.yml`) — all 7 gates, no `continue-on-error`. Runs on every PR and push to `main`.

**Gates:**
1. Lint — Biome, 0 warnings.
2. Typecheck — `tsc --noEmit`, 0 errors.
3. Tests — Vitest, all green.
4. Parse guard — `scripts/parse-guard.mjs` via TypeScript compiler API `parseDiagnostics`. Exits non-zero on any syntax/parse error. Mirrors vantage-immo #89 bundleGuard pattern (fix-pattern m978csm3).
5. Build — tsup ESM+CJS+DTS.
6. Sandbox build — `next build` inside `sandbox/` (Rule #19).
7. React-doctor — `react-doctor@0.2.11` (pinned, NEVER @latest) with `--diff origin/main --fail-on error --annotations`. Dimension 12 in CI.

**Scripts added:** `pnpm parse-guard` (`node scripts/parse-guard.mjs`).

**Action pins:** `actions/checkout@v4`, `pnpm/action-setup@v4`, `actions/setup-node@v4`. pnpm store cached via `setup-node` built-in cache.

### Added — T0-ARCH: @base-ui/react adoption + MosaicButton spike

- **ADR-0001** (`docs/adr/0001-base-ui-vs-radix.md`): Architecture Decision Record adopting `@base-ui/react` as the headless primitive layer for Batch C interactive atoms. Documents rationale, per-primitive availability across all 11 Batch C atoms, risks, and consequences.
- **MosaicButton** (`src/components/button/Button.tsx`): First production interactive atom. Built on `@base-ui/react/button`. Six variants (default, secondary, ghost, destructive, outline, link), six sizes (default, sm, lg, icon, icon-sm, icon-lg). `data-slot="button"`, forwardRef, accessible by default.
- **MosaicButton test suite** (`src/components/button/Button.test.tsx`): 10 RED-first TDD tests. Covers render, variant classes, click handler, ref forwarding, disabled state, `data-slot` attribute.
- **registry.json**: Added `mosaic-button` entry in shadcn registry format.
- **sandbox/src/app/page.tsx**: Renders MosaicButton variants/sizes/states so `sandbox:build` exercises the component (Rule #19).
- **class-variance-authority** (`^0.7.1`): Added as production dependency for variant management.
- **@testing-library/user-event**: Added as dev dependency for click interaction tests.
- `src/versions.ts`: Added `class-variance-authority` version entry.

### Changed

- `README.md`: Added MosaicButton usage, @base-ui/react rationale, ADR-0001 link, CI badge + gates table, Batch A blocks section.

---

## [0.1.0-alpha.0] — 2026-06-10

### Added

- T1 bootstrap: build infra (tsup ESM+CJS+DTS), vitest test harness, Next.js 16 sandbox, biome linter, versions.ts catalog, sync-versions script, versions drift guard.
- `src/versions.ts` — pinned-dependency catalog (pattern from awslabs/nx-plugin-for-aws, Apache 2.0).
- `scripts/sync-versions.mjs` — propagates catalog to all package.json files.
- `src/versions.test.ts` — drift guard (CI catches package.json drift).
- `Placeholder` component (scaffold — removed when T3 lands real blocks).

---

Orchestrator: Gamma — VantageOS Team | 2026-06-15
