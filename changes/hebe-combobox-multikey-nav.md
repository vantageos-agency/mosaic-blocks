# hebe-combobox-multikey-nav — MosaicCombobox keyboard navigation after several keystrokes

**Version:** not bumped (a separate release PR derives the version)
**Branch:** hebe/combobox-multikey-nav
**Task:** k178218a4pa8jq99ry6gga77z58m4d82

## Summary

Typing two letters whose filtered list is unchanged ("al" over Alpha and Alpine), then ArrowDown and Enter, selected the first item instead of the second. Reproduced in real Chromium in default and `hostFiltered` modes: a real defect, not a jsdom artifact. It lives in `@base-ui/react` 1.5.0, where a pending autoHighlight request is consumed on the next list change, which ArrowDown triggers. `@base-ui/react` 1.9.0 resolves the request immediately.

## Changes

- `package.json`, `pnpm-lock.yaml`: `@base-ui/react` `^1.5.0` -> `^1.9.0`. The component source is unchanged, so `r/mosaic-combobox.json` is unchanged.
- `src/components/combobox/MosaicCombobox.test.tsx`: multi-keystroke navigation in both modes; the `statusMessage` test now waits for the open, settled popup before asserting the empty message is absent (it goes red when the replacement logic is removed).
- `src/components/combobox/MosaicCombobox.stories.tsx`: Default and HostFiltered stories.
- `e2e/combobox.spec.ts`: real-browser spec for both modes.
