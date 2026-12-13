# hebe-document-upload-capture-buttons — `MosaicDocumentUpload` gains a two-button trigger (take a photo / choose a file)

**Version:** not bumped (a separate release PR derives the version)
**Branch:** hebe/document-upload-capture-buttons
**Task:** k17184rg537bxanvjxevghdgx18m0m3j

## Summary

`MosaicDocumentUpload` offered only a drag-and-drop zone. A phone or tablet form needs a "take a photo" button that opens the camera and a "choose a file" button, with an empty-state line while nothing is attached. The block now has an opt-in `mode="buttons"` mode; the default drop-zone mode is unchanged.

## Changes

- `src/components/document-upload/MosaicDocumentUpload.tsx`: `MosaicDocumentUploadProps` is now the union `MosaicDocumentUploadDropZoneProps | MosaicDocumentUploadButtonsProps`, both extending `MosaicDocumentUploadBaseProps`. Default member: `mode?: "dropzone"` with the existing required drop-zone labels. New member: `mode: "buttons"` with required `captureButtonLabel`, `chooseButtonLabel`, `emptyLabel` (strings, no default). The capture button drives an `<input type="file" accept="image/*" capture>` (`capture` prop, `"environment"` when omitted, one photo); the choose button drives a plain file input honouring `accept` and `multiple`. Both go through the same `onFilesSelected` path, downscaling included. The file rows are rendered by one shared list for both modes.
- `src/components/document-upload/document-upload-variants.ts`: `documentUploadTriggerButtonVariants`.
- `src/index.ts`: exports the types `MosaicDocumentUploadBaseProps`, `MosaicDocumentUploadDropZoneProps`, `MosaicDocumentUploadButtonsProps`.
- `src/text-props.ts`: `MOSAIC_TEXT_PROPS` lists `captureButtonLabel`, `chooseButtonLabel`, `emptyLabel`.
- `src/__tests__/text-props.test.ts`: a union props type is walked member by member (the checker's properties of a union are the common ones only, so the drop-zone labels, now on one member, read as undeclared). Walking the members surfaced 24 props declared on one member of another component's union props and classified nowhere: 20 added to `MOSAIC_TEXT_PROPS` (`approveButtonLabel`, `badgeLabel`, `decisionMessage`, `denyButtonLabel`, `exitAriaLabel`, `exitLabel`, `imageAlt`, `loadingMessage`, `openLinkAriaLabel`, `progressAriaLabel`, `removeButtonLabel`, `resetButtonLabel`, `restoreAriaLabel`, `restoreLabel`, `savedKeyHintLabel`, `scrapingLabel`, `stopButtonAriaLabel`, `switchAriaLabel`, `tagline`, `validatingLabel`), 4 to `NON_TEXT` (`decision`, `orientation`, `image`, `savedKeyLastFour`).
- `src/__tests__/no-lying-prop-contract.test.ts`: the item types of a props type are collected from the members of a union too, not only from its flat spans (the `MosaicDocumentUploadFile.status` mutation probe stopped biting once `files` moved to the base of the `mode` union).
- Tests: `src/components/document-upload/MosaicDocumentUpload.test.tsx`, `describe("MosaicDocumentUpload mode='buttons'")`, 7 cases.
- Derived: `r/mosaic-document-upload.json` (`build-registry-items.mjs`).
