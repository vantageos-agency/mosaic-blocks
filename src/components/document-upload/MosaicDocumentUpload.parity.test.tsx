/**
 * MosaicDocumentUpload buttons mode — per-trigger pill variants (D6) and the
 * empty-state line above the buttons (D7). Task k171ghv4fvzxxt46yqp7h1j0th8m1xmh.
 */

import { render } from "@testing-library/react";
import type * as React from "react";
import { describe, expect, it } from "vitest";

import { buttonVariants } from "../button/button-variants.js";
import { MosaicDocumentUpload } from "./MosaicDocumentUpload.js";

const base = {
  mode: "buttons" as const,
  onFilesSelected: () => {},
  onRemoveFile: () => {},
  removeFileAriaLabel: (name: string) => `Remove ${name}`,
  statusLabels: { uploading: "Uploading", success: "Uploaded", error: "Failed" },
  sizeLabel: (bytes: number) => `${bytes} B`,
  captureButtonLabel: "Take a photo",
  chooseButtonLabel: "Choose a file",
  emptyLabel: "Nothing yet",
};

type ButtonsProps = Extract<React.ComponentProps<typeof MosaicDocumentUpload>, { mode: "buttons" }>;

function renderButtons(extra: Partial<ButtonsProps>, files: ButtonsProps["files"] = []) {
  return render(<MosaicDocumentUpload {...base} files={files} {...extra} />);
}

function classesOf(container: HTMLElement, slot: string): string[] {
  const el = container.querySelector(`[data-slot="${slot}"]`) as HTMLElement;
  return el.className.split(/\s+/).filter(Boolean);
}

describe("MosaicDocumentUpload trigger variants", () => {
  it("captureButtonVariant='primary' renders the capture trigger as a filled pill", () => {
    const { container } = renderButtons({ captureButtonVariant: "primary" });
    const classes = classesOf(container, "document-upload-capture-button");
    expect(classes).toContain("rounded-full");
    expect(classes).not.toContain("rounded-md");
    for (const c of buttonVariants({ variant: "default" }).split(/\s+/)) {
      if (c !== "rounded-md") expect(classes).toContain(c);
    }
  });

  it("chooseButtonVariant='outline' renders the choose trigger as an outlined pill", () => {
    const { container } = renderButtons({ chooseButtonVariant: "outline" });
    const classes = classesOf(container, "document-upload-choose-button");
    expect(classes).toContain("rounded-full");
    expect(classes).toContain("border-border");
    expect(classes).toContain("bg-background");
    expect(classes).not.toContain("rounded-md");
  });

  it("each trigger takes its own variant", () => {
    const { container } = renderButtons({
      captureButtonVariant: "primary",
      chooseButtonVariant: "outline",
    });
    expect(classesOf(container, "document-upload-capture-button")).toContain("bg-foreground");
    expect(classesOf(container, "document-upload-choose-button")).not.toContain("bg-foreground");
  });

  it("a trigger with no variant keeps its current classes", () => {
    const { container } = renderButtons({ captureButtonVariant: "primary" });
    expect(classesOf(container, "document-upload-choose-button")).toContain("rounded-md");
    expect(classesOf(container, "document-upload-choose-button")).not.toContain("rounded-full");
  });
});

describe("MosaicDocumentUpload emptyLabelPosition", () => {
  it("'above' renders the empty-state line before the buttons", () => {
    const { container } = renderButtons({ emptyLabelPosition: "above" });
    const empty = container.querySelector('[data-slot="document-upload-empty-label"]') as Node;
    const buttons = container.querySelector('[data-slot="document-upload-buttons"]') as Node;
    expect(empty).not.toBeNull();
    expect(empty.compareDocumentPosition(buttons) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelectorAll('[data-slot="document-upload-empty-label"]')).toHaveLength(1);
  });

  it("'above' still hides the line once a file is listed, and keeps the list below", () => {
    const { container } = renderButtons({ emptyLabelPosition: "above" }, [
      { id: "f1", name: "a.pdf", sizeBytes: 10, status: "success" },
    ]);
    expect(container.querySelector('[data-slot="document-upload-empty-label"]')).toBeNull();
    const list = container.querySelector('[data-slot="document-upload-file-list"]') as Node;
    const buttons = container.querySelector('[data-slot="document-upload-buttons"]') as Node;
    expect(buttons.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("'below' (the default) renders the line after the buttons", () => {
    const { container } = renderButtons({ emptyLabelPosition: "below" });
    const empty = container.querySelector('[data-slot="document-upload-empty-label"]') as Node;
    const buttons = container.querySelector('[data-slot="document-upload-buttons"]') as Node;
    expect(buttons.compareDocumentPosition(empty) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
