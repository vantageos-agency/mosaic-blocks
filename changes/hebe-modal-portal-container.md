# hebe-modal-portal-container — popups inside an open MosaicAdaptiveModal mount inside its dialog

**Version:** not bumped (the release-artifacts guard forbids a version bump in this PR)
**Branch:** hebe/modal-portal-container
**Task:** k17erh7vyw3nxs3d1pvarhb8qh8m09vk

## Summary

`MosaicAdaptiveModal` opens a native `<dialog>` with `showModal()`: the dialog enters the browser top layer and the rest of the document becomes inert. Every portal-rendered popup of the library mounted under `document.body`, so inside an open modal it could not be clicked. The modal now publishes its dialog element through a context, and every popup portals into it.

## Changes

- `src/components/portal-container/MosaicPortalContainer.tsx` (new): `MosaicPortalContainerProvider`, `usePortalContainer`, `MosaicPortalContainerContext` (a `Symbol.for` singleton, shared across the package's bundles). Exported from `src/index.ts`.
- `src/components/adaptive-modal/MosaicAdaptiveModal.tsx`: wraps both layouts in the provider with its `<dialog>` element (held as state); the dialog is `overflow-visible`.
- Portal container passed in: `MosaicSelect`, `MosaicToolToggleList`, `MosaicCombobox`, `MosaicModelSelector`, `MosaicDropdownMenu`, `MosaicTooltip` / `MosaicTooltipContent`, `MosaicAlertDialogPortal`, `MosaicDeleteConfirmationDialog`, `MosaicDrawer`, `MosaicAgentBuilderModal`, `MosaicEditMemoryDialog`, `ChoixColonnes` and `PanneauRegistreShell` (HeroUI, `UNSTABLE_portalContainer`; popup rendered only once the container is known).
- Sweep: `grep -rln "Portal" src --include=*.tsx | grep -v test | grep -v stories` (11 files, all changed), `grep -rn "createPortal" src` (none outside tests), HeroUI popups of `./registre` (`ChoixColonnes` Popover and `PanneauRegistreShell` Drawer, both changed).
- Tests: `src/components/adaptive-modal/MosaicAdaptiveModal.portals.test.tsx`, `src/components/portal-container/MosaicPortalContainer.test.tsx`.
- Derived: `registry.json` (`registry-json-derive.mjs`), `r/` items (`build-registry-items.mjs`), README and catalog counts (`docs-counts.mjs`).
