# hebe-document-upload-capture-buttons — `MosaicDocumentUpload` gains a two-button trigger (take a photo / choose a file)

**Version:** not bumped (a separate release PR derives the version)
**Branch:** hebe/document-upload-capture-buttons
**Task:** k17184rg537bxanvjxevghdgx18m0m3j

## Summary

`MosaicDocumentUpload` offered only a drag-and-drop zone. A phone or tablet form needs a "take a photo" button that opens the camera and a "choose a file" button, with an empty-state line while nothing is attached. The block now has an opt-in `trigger="buttons"` mode; the default drop-zone mode is unchanged.

## Changes

- `src/components/document-upload/MosaicDocumentUpload.tsx`: `MosaicDocumentUploadProps` is now the union `MosaicDocumentUploadDropZoneProps | MosaicDocumentUploadButtonsProps`, both extending `MosaicDocumentUploadBaseProps`. Default member: `trigger?: "dropzone"` with the existing required drop-zone labels. New member: `trigger: "buttons"` with required `captureButtonLabel`, `chooseButtonLabel`, `emptyLabel` (strings, no default). The capture button drives an `<input type="file" accept="image/*" capture>` (`capture` prop, `"environment"` when omitted, one photo); the choose button drives a plain file input honouring `accept` and `multiple`. Both go through the same `onFilesSelected` path, downscaling included. The file rows are rendered by one shared list for both modes.
- `src/components/document-upload/document-upload-variants.ts`: `documentUploadTriggerButtonVariants`.
- `src/index.ts`: exports the types `MosaicDocumentUploadBaseProps`, `MosaicDocumentUploadDropZoneProps`, `MosaicDocumentUploadButtonsProps`.
- Tests: `src/components/document-upload/MosaicDocumentUpload.test.tsx`, `describe("MosaicDocumentUpload trigger='buttons'")`, 7 cases.
- Derived: `r/mosaic-document-upload.json` (`build-registry-items.mjs`).
