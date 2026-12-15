# hebe-combobox-selected-label — MosaicCombobox shows the selected item's label, not its raw value

**Version:** not bumped (a separate release PR derives the version)
**Branch:** hebe/combobox-selected-label
**Task:** k17775vsnyn8ttj3gzc9yncb8h8m5cad

## Summary

`MosaicCombobox` mounted `Combobox.Root` with no `itemToStringLabel`, so after a selection, and for a controlled `value` passed in, base-ui rendered the raw value (for example `copro:C001`) in the input. The input now shows the item's label, in default and `hostFiltered` mode, including when the selected value is not among the current `items`.

## Changes

- `src/components/combobox/MosaicCombobox.tsx`:
  - `itemToStringLabel` passed to `Combobox.Root`: the matching item's label, then `selectedLabel` (applied to the selected value only), then the label last seen for that value in an earlier `items`, then the raw value.
  - `selectedLabel?: string` — host-supplied label of the selected value, shown when that value is not found in `items`.
  - The selected value is tracked (controlled `value`, or the internal selection) so `selectedLabel` is never applied to another value.
- `src/text-props.ts`: `selectedLabel` added to `MOSAIC_TEXT_PROPS` (host-supplied UI text).
- Tests: five cases in `MosaicCombobox.test.tsx` under `selected label in the input` (click pick, controlled initial value, host-filtered pick then items replaced, `selectedLabel` for a value outside items, raw-value fallback).
- Derived: `r/mosaic-combobox.json` (`node scripts/build-registry-items.mjs mosaic-combobox`).
