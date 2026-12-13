/**
 * MosaicDocumentUpload — presentational document drop-zone + file status list
 *
 * Presentational atom. Renders a drag&drop / click-to-browse zone and, below
 * it, one status row per file (uploading / success / error). The component
 * never performs a network call: file selection (drop or file-input change)
 * is surfaced via `onFilesSelected(files: File[])` — the host owns where the
 * upload goes, how progress is tracked, and how errors are produced. `files`
 * is fully host-controlled state (id, name, sizeBytes, status, optional
 * progress / errorMessage).
 *
 * Pattern: MosaicStepPipeline.tsx (data-slot, inline cn, React 19 ref prop,
 * displayName, JSDoc, pure variants module).
 * No "use client" — prepend-use-client.mjs adds it to dist.
 * Design tokens: --foreground, --muted, --muted-foreground, --border,
 * --destructive, --ring, --accent, --card, --background.
 * No icon library — uses ✓ / ✕ chars for success/error, matching the
 * step-pipeline convention (no lucide-react runtime dependency).
 * a11y: drop-zone is a labelled, keyboard-reachable button; file rows use
 * role="status" region semantics; remove buttons have a required per-file
 * accessible name.
 * Camera capture: the optional `capture` prop sets the file input's `capture`
 * attribute, which opens the device camera on mobile browsers. Optional client-side
 * downscaling (`imageMaxDimension` / `imageQuality`) re-encodes image files to JPEG
 * before `onFilesSelected`; a file that cannot be decoded is handed to the host
 * unchanged. With neither prop set, selection stays synchronous and untouched.
 * Button trigger: `mode="buttons"` replaces the drop-zone with two buttons, a
 * camera capture (`accept="image/*"`, `capture`, rear camera when omitted) and a
 * plain file picker honouring `accept` / `multiple`, plus a required empty-state
 * line while `files` is empty (below the buttons, or above with
 * `emptyLabelPosition="above"`); each trigger can be a pill reusing MosaicButton's
 * variants (`captureButtonVariant`, `chooseButtonVariant`). Its labels (`captureButtonLabel`,
 * `chooseButtonLabel`, `emptyLabel`) are required in that mode only; the
 * drop-zone labels are required in the default mode only.
 * Bilingual: every user-facing string (idle/drag/browse/accept-hint/status
 * labels/remove label/error message) is a required caller-supplied prop —
 * zero hardcoded copy, zero default.
 *
 * Ported from any-debate-ai components/memory/document-upload.tsx (rewritten
 * from scratch — no shared code, no license carried over): dropped the
 * embedded mock "extracted memories" review UI (app-specific business logic)
 * and the network/simulation logic (violates presentational-component rule),
 * kept the upload zone + per-file status list shape.
 *
 * @example
 * <MosaicDocumentUpload
 *   files={files}
 *   onFilesSelected={(selected) => uploadFiles(selected)}
 *   onRemoveFile={(id) => removeFile(id)}
 *   idleLabel="Glissez-déposez un fichier ici, ou cliquez pour parcourir"
 *   dragActiveLabel="Déposez le fichier ici"
 *   browseButtonLabel="Choisir un fichier"
 *   acceptHint="PDF, DOC, DOCX, TXT, MD (10 Mo max)"
 *   accept=".pdf,.doc,.docx,.txt,.md"
 *   removeFileAriaLabel={(name) => `Supprimer ${name}`}
 *   statusLabels={{ uploading: "Envoi en cours", success: "Envoyé", error: "Échec" }}
 *   sizeLabel={(bytes) => `${(bytes / 1024).toFixed(1)} Ko`}
 *   dropZoneAriaLabel="Zone de dépôt de document"
 * />
 *
 * @example
 * <MosaicDocumentUpload
 *   mode="buttons"
 *   files={files}
 *   onFilesSelected={(selected) => uploadFiles(selected)}
 *   onRemoveFile={(id) => removeFile(id)}
 *   captureButtonLabel="Prendre une photo"
 *   chooseButtonLabel="Choisir un fichier"
 *   emptyLabel="Aucune pièce jointe pour l'instant."
 *   accept="image/*,.pdf"
 *   removeFileAriaLabel={(name) => `Supprimer ${name}`}
 *   statusLabels={{ uploading: "Envoi en cours", success: "Envoyé", error: "Échec" }}
 *   sizeLabel={(bytes) => `${(bytes / 1024).toFixed(1)} Ko`}
 * />
 */

import type * as React from "react";
import { useId, useRef, useState } from "react";
import {
  documentUploadDropZoneVariants,
  documentUploadFileRowVariants,
  documentUploadPillTriggerVariants,
  documentUploadProgressFillVariants,
  documentUploadProgressTrackVariants,
  documentUploadStatusLabelVariants,
  documentUploadTriggerButtonVariants,
} from "./document-upload-variants.js";

// ── Utility ───────────────────────────────────────────────────────────────────

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

// ── Image downscaling ─────────────────────────────────────────────────────────

/** Replaces the extension of a file name with `.jpg`. */
function toJpegName(name: string): string {
  const dot = name.lastIndexOf(".");
  return `${dot > 0 ? name.slice(0, dot) : name}.jpg`;
}

/**
 * Re-encodes an image file to JPEG, scaled down so its longest side is at most
 * `maxDimension` (never scaled up). Resolves to the original file when it is not an
 * image or cannot be decoded or encoded, so the host always receives a file.
 */
async function downscaleImage(
  file: File,
  maxDimension: number | undefined,
  quality: number | undefined,
): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const longest = Math.max(bitmap.width, bitmap.height);
    const scale = maxDimension !== undefined && longest > maxDimension ? maxDimension / longest : 1;
    const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
    const targetHeight = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (!blob) return file;
    return new File([blob], toJpegName(file.name), {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  }
}

// ── Types ─────────────────────────────────────────────────────────────────────

export type MosaicDocumentUploadFileStatus = "uploading" | "success" | "error";

export interface MosaicDocumentUploadFile {
  /** Stable id — used as React key and passed back to onRemoveFile. */
  id: string;
  /** File name, displayed as-is. */
  name: string;
  /** File size in bytes — formatted for display via the required sizeLabel prop. */
  sizeBytes: number;
  /** Current upload status, fully host-controlled. */
  status: MosaicDocumentUploadFileStatus;
  /** Upload progress 0-100, rendered only while status === "uploading". */
  progress?: number;
  /**
   * Host-provided, host-localized error message (e.g. "File too large",
   * "Unsupported format"). Required content when status === "error" — the
   * library never generates its own error strings.
   */
  errorMessage?: string;
}

/** Props shared by both modes (`"dropzone"` and `"buttons"`). */
export interface MosaicDocumentUploadBaseProps {
  /** Host-controlled list of files with their upload status. */
  files: MosaicDocumentUploadFile[];
  /**
   * Called with the raw browser `File[]` chosen via drag&drop, the file
   * picker or the camera. The component performs no upload itself — the host
   * decides where the files go and how `files` state is updated afterward.
   */
  onFilesSelected: (files: File[]) => void;
  /** Called with a file's id when its remove button is activated. */
  onRemoveFile: (id: string) => void;
  /**
   * Per-file accessible name for the remove button, e.g.
   * `(name) => \`Remove ${name}\``. Required — no hardcoded "Remove" string
   * in the library.
   */
  removeFileAriaLabel: (fileName: string) => string;
  /** Status labels rendered next to each file row. All three required, no default. */
  statusLabels: {
    uploading: string;
    success: string;
    error: string;
  };
  /**
   * Formats a file's size for display, e.g. `(bytes) => \`${(bytes/1024).toFixed(1)} KB\``.
   * Required — the library never hardcodes a unit string ("KB", "Ko", ...).
   */
  sizeLabel: (sizeBytes: number) => string;
  /**
   * Native `accept` attribute forwarded to the file input. With
   * `mode="buttons"` it applies to the choose-a-file input only; the camera
   * input always accepts `image/*`.
   */
  accept?: string;
  /**
   * Sets the file input's `capture` attribute so mobile browsers open the camera:
   * `"user"` (front) or `"environment"` (rear). Omitted by default. With
   * `mode="buttons"` it sets the camera facing of the capture button's input
   * (`"environment"` when omitted); the choose-a-file input never carries it.
   */
  capture?: "user" | "environment";
  /**
   * Longest side, in pixels, that image files are scaled down to before
   * `onFilesSelected`. Setting this or `imageQuality` re-encodes images to JPEG,
   * which loses PNG transparency (it becomes opaque) and GIF animation (only the
   * first frame is kept).
   */
  imageMaxDimension?: number;
  /**
   * JPEG quality from 0 to 1 used when images are re-encoded. Setting it re-encodes
   * every image to JPEG, which loses PNG transparency and GIF animation.
   */
  imageQuality?: number;
  /**
   * Allow selecting/dropping more than one file at a time. With
   * `mode="buttons"` it applies to the choose-a-file input; a camera capture
   * is always one photo. @default false
   */
  multiple?: boolean;
  /** Additional Tailwind classes on the root element. */
  className?: string;
  /** React 19 ref prop — forwarded to the root element. */
  ref?: React.Ref<HTMLDivElement>;
}

/** Default trigger: a drag&drop zone with a click-to-browse button. */
export interface MosaicDocumentUploadDropZoneProps extends MosaicDocumentUploadBaseProps {
  /** Selection mode. Omitted or `"dropzone"`: the drag&drop zone. */
  mode?: "dropzone";
  /** Drop-zone label shown when idle (not dragging). Required, no default. */
  idleLabel: string;
  /** Drop-zone label shown while a drag is over the zone. Required, no default. */
  dragActiveLabel: string;
  /** Label for the click-to-browse button. Required, no default. */
  browseButtonLabel: string;
  /** Supporting hint text (accepted formats / size limit). Required, no default. */
  acceptHint: string;
  /** Accessible name for the drop-zone region (`aria-label`). Required, no default. */
  dropZoneAriaLabel: string;
}

/**
 * Button trigger: a "take a photo" button (camera on phone and tablet) and a
 * "choose a file" button, with an empty-state line while no file is listed.
 */
export interface MosaicDocumentUploadButtonsProps extends MosaicDocumentUploadBaseProps {
  /** Selection mode: two buttons, camera capture and file picker. */
  mode: "buttons";
  /** Label of the camera-capture button. Required, no default. */
  captureButtonLabel: string;
  /** Label of the choose-a-file button. Required, no default. */
  chooseButtonLabel: string;
  /** Line shown in place of the file list while `files` is empty. Required, no default. */
  emptyLabel: string;
  /**
   * Renders the capture button as a pill: `"primary"` filled, `"outline"`
   * outlined (MosaicButton's variants). Omitted: the current trigger style.
   */
  captureButtonVariant?: "primary" | "outline";
  /**
   * Renders the choose-a-file button as a pill: `"primary"` filled, `"outline"`
   * outlined (MosaicButton's variants). Omitted: the current trigger style.
   */
  chooseButtonVariant?: "primary" | "outline";
  /**
   * Where the empty-state line sits while `files` is empty: `"below"` the
   * buttons (default) or `"above"` them. The file list stays below the buttons.
   * @default "below"
   */
  emptyLabelPosition?: "above" | "below";
}

export type MosaicDocumentUploadProps =
  | MosaicDocumentUploadDropZoneProps
  | MosaicDocumentUploadButtonsProps;

// ── File list ─────────────────────────────────────────────────────────────────

/** One status row per file, shared by both modes. Renders nothing when empty. */
function MosaicDocumentUploadFileList({
  files,
  onRemoveFile,
  removeFileAriaLabel,
  statusLabels,
  sizeLabel,
}: Pick<
  MosaicDocumentUploadBaseProps,
  "files" | "onRemoveFile" | "removeFileAriaLabel" | "statusLabels" | "sizeLabel"
>) {
  if (files.length === 0) return null;
  return (
    <ul data-slot="document-upload-file-list" className="flex flex-col gap-2">
      {files.map((file) => (
        <li
          key={file.id}
          data-slot="document-upload-file-row"
          data-status={file.status}
          className={documentUploadFileRowVariants({ status: file.status })}
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <p data-slot="document-upload-file-name" className="text-sm font-medium truncate">
                {file.name}
              </p>
              <span
                data-slot="document-upload-status-label"
                className={documentUploadStatusLabelVariants({ status: file.status })}
              >
                {statusLabels[file.status]}
              </span>
            </div>
            <p data-slot="document-upload-file-size" className="text-xs text-muted-foreground">
              {sizeLabel(file.sizeBytes)}
            </p>

            {file.status === "uploading" && (
              <div
                data-slot="document-upload-progress-track"
                role="progressbar"
                // Non-interactive status indicator: not a tab stop, but still
                // programmatically focusable to satisfy a11y/useFocusableInteractive.
                tabIndex={-1}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={file.progress ?? 0}
                className={cn(documentUploadProgressTrackVariants(), "mt-2")}
              >
                <div
                  data-slot="document-upload-progress-fill"
                  className={documentUploadProgressFillVariants()}
                  style={{ width: `${file.progress ?? 0}%` }}
                />
              </div>
            )}

            {file.status === "error" && file.errorMessage !== undefined && (
              <p
                data-slot="document-upload-error-message"
                className="mt-1 text-xs text-destructive"
              >
                {file.errorMessage}
              </p>
            )}
          </div>

          <button
            type="button"
            data-slot="document-upload-remove-button"
            aria-label={removeFileAriaLabel(file.name)}
            onClick={() => onRemoveFile(file.id)}
            className="shrink-0 inline-flex min-h-9 min-w-9 items-center justify-center rounded-md hover:bg-accent/50 transition-colors"
          >
            {file.status === "success" ? "✓" : "✕"}
          </button>
        </li>
      ))}
    </ul>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * MosaicDocumentUpload — production document-upload atom for
 * @vantageos/mosaic-blocks.
 *
 * Purely presentational: renders the drop-zone and the file status list from
 * props, and reports file selection / removal via callbacks. No network
 * call, no upload simulation, no built-in copy.
 */
export function MosaicDocumentUpload(props: MosaicDocumentUploadProps) {
  const {
    files,
    onFilesSelected,
    onRemoveFile,
    removeFileAriaLabel,
    statusLabels,
    sizeLabel,
    accept,
    capture,
    imageMaxDimension,
    imageQuality,
    multiple = false,
    className,
    ref,
  } = props;
  const [isDragActive, setIsDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const captureInputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  const downscale = imageMaxDimension !== undefined || imageQuality !== undefined;

  function deliver(selected: File[]) {
    if (!downscale || !selected.some((file) => file.type.startsWith("image/"))) {
      onFilesSelected(selected);
      return;
    }
    void Promise.all(
      selected.map((file) => downscaleImage(file, imageMaxDimension, imageQuality)),
    ).then(onFilesSelected);
  }

  function handleDragOver(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragActive(true);
  }

  function handleDragLeave() {
    setIsDragActive(false);
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragActive(false);
    const dropped = Array.from(event.dataTransfer.files);
    if (dropped.length > 0) deliver(dropped);
  }

  function handleInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files ? Array.from(event.target.files) : [];
    if (selected.length > 0) deliver(selected);
    // Reset so selecting the same file again still fires a change event.
    event.target.value = "";
  }

  const fileList = (
    <MosaicDocumentUploadFileList
      files={files}
      onRemoveFile={onRemoveFile}
      removeFileAriaLabel={removeFileAriaLabel}
      statusLabels={statusLabels}
      sizeLabel={sizeLabel}
    />
  );

  if (props.mode === "buttons") {
    const emptyAbove = props.emptyLabelPosition === "above";
    const emptyLine = (
      <p data-slot="document-upload-empty-label" className="text-sm text-muted-foreground">
        {props.emptyLabel}
      </p>
    );
    return (
      <div
        ref={ref}
        data-slot="document-upload"
        data-mode="buttons"
        className={cn("flex flex-col gap-4", className)}
      >
        {emptyAbove && files.length === 0 && emptyLine}
        <div data-slot="document-upload-buttons" className="flex flex-wrap gap-2">
          <input
            ref={captureInputRef}
            data-slot="document-upload-capture-input"
            type="file"
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            accept="image/*"
            capture={capture ?? "environment"}
            onChange={handleInputChange}
          />
          <button
            type="button"
            data-slot="document-upload-capture-button"
            onClick={() => captureInputRef.current?.click()}
            className={
              props.captureButtonVariant
                ? documentUploadPillTriggerVariants(props.captureButtonVariant)
                : documentUploadTriggerButtonVariants()
            }
          >
            {props.captureButtonLabel}
          </button>
          <input
            ref={inputRef}
            data-slot="document-upload-choose-input"
            type="file"
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            accept={accept}
            multiple={multiple}
            onChange={handleInputChange}
          />
          <button
            type="button"
            data-slot="document-upload-choose-button"
            onClick={() => inputRef.current?.click()}
            className={
              props.chooseButtonVariant
                ? documentUploadPillTriggerVariants(props.chooseButtonVariant)
                : documentUploadTriggerButtonVariants()
            }
          >
            {props.chooseButtonLabel}
          </button>
        </div>
        {files.length === 0 ? !emptyAbove && emptyLine : fileList}
      </div>
    );
  }

  return (
    <div ref={ref} data-slot="document-upload" className={cn("flex flex-col gap-4", className)}>
      <div
        data-slot="document-upload-drop-zone"
        aria-label={props.dropZoneAriaLabel}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={documentUploadDropZoneVariants({ dragActive: isDragActive })}
      >
        <p data-slot="document-upload-idle-label" className="text-sm font-medium">
          {isDragActive ? props.dragActiveLabel : props.idleLabel}
        </p>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className="hidden"
          accept={accept}
          capture={capture}
          multiple={multiple}
          onChange={handleInputChange}
        />
        <label htmlFor={inputId}>
          <span
            data-slot="document-upload-browse-button"
            className="inline-flex min-h-9 items-center justify-center rounded-md border border-border px-3 text-sm font-medium hover:bg-accent/50 transition-colors"
          >
            {props.browseButtonLabel}
          </span>
        </label>
        <p data-slot="document-upload-accept-hint" className="text-xs text-muted-foreground">
          {props.acceptHint}
        </p>
      </div>

      {fileList}
    </div>
  );
}

MosaicDocumentUpload.displayName = "MosaicDocumentUpload";
