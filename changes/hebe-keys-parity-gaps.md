# hebe-keys-parity-gaps — opt-in extensions so the keys app matches its prototype without className overrides

**Version:** not bumped (a separate release PR derives the version)
**Branch:** hebe/keys-parity-gaps
**Task:** k171ghv4fvzxxt46yqp7h1j0th8m1xmh

## Summary

Six existing blocks gain additive, opt-in props. With none of them set, each block renders byte-identically to before: `src/__tests__/default-render/default-render-snapshots.test.tsx` holds 12 snapshots recorded against the unmodified components and left untouched.

## Changes

- `src/components/stats-grid/MosaicStatsGrid.tsx`: `variant?: "grid" | "cards"` (default `"grid"`). `"cards"` renders one rounded tile per stat (`data-slot="stats-grid-card"`). `StatItem.accent?: string | true` draws a coloured corner (`data-slot="stats-grid-accent"`, cards only): a CSS value such as `var(--color-chart-1)`, or `true` for the `--mosaic-stats-grid-accent` theme token, falling back to `--color-primary`. No colour is hardcoded.
- `src/components/data-table/MosaicDataTable.tsx`: `stackedBelow?: "sm" | "md" | "lg"`. Below that breakpoint each row renders as a card and each cell is preceded by its column header (`data-slot="data-table-cell-label"`); the header row is hidden there. Pure CSS (breakpoint-prefixed classes, one static set per breakpoint), so SSR-safe.
- `src/components/adaptive-modal/MosaicAdaptiveModal.tsx`: `headerClassName?: string` on the header of both layouts; `closeLabel?: string` turns the close control into a text button named by its label; `showCloseOnMobile?: boolean` renders the close control in the phone (bottom-sheet) header too.
- `src/components/button/Button.tsx`, `src/components/select/MosaicSelect.tsx`: the consumer `className` is merged with tailwind-merge, so a consumer class wins over the base class it conflicts with without `!`. Base classes are never merged among themselves, and with no `className` the string is unchanged. The repository had no `cn`/twMerge helper (each file carries a plain concatenating `cn`), so **`tailwind-merge@^3.7.3` is added as a dependency** (root and sandbox lockfiles refreshed).
- `src/components/document-upload/MosaicDocumentUpload.tsx`, `document-upload-variants.ts`: in `mode="buttons"`, `captureButtonVariant?` and `chooseButtonVariant?` (`"primary" | "outline"`) render that trigger as a pill reusing MosaicButton's `buttonVariants` (`default` filled, `outline` outlined, `rounded-full`); `emptyLabelPosition?: "above" | "below"` (default `"below"`) places the empty-state line above the buttons.
- `src/__tests__/text-props.test.ts`: `captureButtonVariant`, `chooseButtonVariant`, `emptyLabelPosition`, `stackedBelow` and `headerClassName` classified in `NON_TEXT`. The only new text prop, `closeLabel`, was already listed in `MOSAIC_TEXT_PROPS`.
- `src/__tests__/comment-path-pointers.test.ts`: declares the comment grammar of `.snap` files (a Vitest snapshot is a JavaScript module, read with the js grammar); the scan refuses an extension it has no grammar for, and the default-render snapshot is the first `.snap` file under `src/`.
- Tests: `*.parity.test.tsx` next to each of the six components (25 cases) and the default-render snapshots.
- Derived: `registry.json` (`tailwind-merge` in the button, select and document-upload dependencies) and `r/mosaic-{stats-grid,data-table,adaptive-modal,button,select,document-upload}.json`.
