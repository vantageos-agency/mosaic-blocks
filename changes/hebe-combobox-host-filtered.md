# hebe-combobox-host-filtered — MosaicCombobox host-filtered mode for a server search as the user types

**Version:** not bumped (a separate release PR derives the version)
**Branch:** hebe/combobox-host-filtered
**Task:** k17az8ea315t831wbesyx8vqx58m5rd0

## Summary

`MosaicCombobox` gains three additive, opt-in props so a host can search a server as the user types and show the results without a second, client-side filter. With none of them set, the component renders and filters exactly as before: the existing cases of `MosaicCombobox.test.tsx` are unchanged.

## Changes

- `src/components/combobox/MosaicCombobox.tsx`:
  - `onInputValueChange?: (text: string) => void` — fires whenever the input text changes (typing, clearing, or a selection filling the input), with the text alone, never base-ui's event details.
  - `hostFiltered?: boolean` (default `false`) — the popup lists `items` exactly as given. The component already renders its items itself (no `items` prop on `Combobox.Root`), so base-ui applies no filter of its own; this flag skips the component's `useFilter().contains` pass. Keyboard navigation (`autoHighlight`, arrows, Enter) and selection are unchanged.
  - `statusMessage?: React.ReactNode` — rendered above the list inside the popup, in `Combobox.Status` (a polite live region, `data-slot="combobox-status"`). No default text. While it holds content (not `null`, `false` or `""`) it replaces the empty message; `null` keeps the live region mounted with nothing in it. The name `status` was not used because `text-props.test.ts` already classifies `status` as a closed set of identifiers on other components.
- `src/text-props.ts`: `statusMessage` added to `MOSAIC_TEXT_PROPS`.
- Tests: four cases in `MosaicCombobox.test.tsx` under `host-filtered mode`.
- Derived: `r/mosaic-combobox.json` (`node scripts/build-registry-items.mjs mosaic-combobox`).
