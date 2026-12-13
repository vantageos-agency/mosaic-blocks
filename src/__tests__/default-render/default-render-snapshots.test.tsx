/**
 * Default-render snapshots — the markup each block renders when none of the
 * opt-in props added by task k171ghv4fvzxxt46yqp7h1j0th8m1xmh is set.
 *
 * The snapshots were recorded against the UNMODIFIED components (commit before
 * any of the keys-parity changes) and are kept untouched: an additive, opt-in
 * prop must leave every one of these renders byte-identical.
 *
 * Covered: MosaicStatsGrid, MosaicDataTable, MosaicAdaptiveModal (phone and
 * desktop layouts), MosaicSelect, MosaicButton, MosaicDocumentUpload (drop-zone
 * mode and buttons mode). A consumer `className` that conflicts with no base
 * class is included for MosaicSelect and MosaicButton: merging must leave that
 * render unchanged too.
 */

import { render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MosaicAdaptiveModal } from "../../components/adaptive-modal/MosaicAdaptiveModal.js";
import { MosaicButton } from "../../components/button/Button.js";
import { MosaicDataTable } from "../../components/data-table/MosaicDataTable.js";
import { MosaicDeviceProvider } from "../../components/device-provider/MosaicDeviceProvider.js";
import { MosaicDocumentUpload } from "../../components/document-upload/MosaicDocumentUpload.js";
import { MosaicSelect } from "../../components/select/MosaicSelect.js";
import { MosaicStatsGrid } from "../../components/stats-grid/MosaicStatsGrid.js";

type MatchMedia = typeof window.matchMedia;
const originalMatchMedia: MatchMedia = window.matchMedia;

/** Every min-width query matches: MosaicDeviceProvider reports a desktop viewport. */
function useDesktopViewport() {
  window.matchMedia = ((query: string) => ({
    ...originalMatchMedia(query),
    matches: true,
  })) as MatchMedia;
}

afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

interface Row {
  id: string;
  name: string;
  count: number;
}

const rows: Row[] = [
  { id: "r1", name: "Alpha", count: 3 },
  { id: "r2", name: "Beta", count: 1 },
];

const uploadBase = {
  onFilesSelected: () => {},
  onRemoveFile: () => {},
  removeFileAriaLabel: (name: string) => `Remove ${name}`,
  statusLabels: { uploading: "Uploading", success: "Uploaded", error: "Failed" },
  sizeLabel: (bytes: number) => `${bytes} B`,
};

describe("default-render snapshots", () => {
  it("MosaicStatsGrid", () => {
    const { container } = render(
      <MosaicStatsGrid
        heading="Heading"
        subtext="Subtext"
        stats={[
          { value: "12", label: "Keys out" },
          { value: "4", label: "Overdue" },
          { value: "99%", label: "Returned" },
        ]}
      />,
    );
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("MosaicDataTable with rows", () => {
    const { container } = render(
      <MosaicDataTable<Row>
        columns={[
          { key: "name", header: "Name", sortable: true },
          { key: "count", header: "Count", align: "right" },
        ]}
        rows={rows}
        getRowKey={(r) => r.id}
        emptyMessage="Empty"
      />,
    );
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("MosaicDataTable empty", () => {
    const { container } = render(
      <MosaicDataTable<Row>
        columns={[{ key: "name", header: "Name" }]}
        rows={[]}
        emptyMessage="Empty"
      />,
    );
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("MosaicAdaptiveModal phone layout", () => {
    const { container } = render(
      <MosaicDeviceProvider>
        <MosaicAdaptiveModal
          isOpen
          onClose={() => {}}
          title="Title"
          description="Description"
          closeAriaLabel="Close"
        >
          <p>Body</p>
        </MosaicAdaptiveModal>
      </MosaicDeviceProvider>,
    );
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("MosaicAdaptiveModal desktop layout", () => {
    useDesktopViewport();
    const { container } = render(
      <MosaicDeviceProvider>
        <MosaicAdaptiveModal
          isOpen
          onClose={() => {}}
          title="Title"
          description="Description"
          closeAriaLabel="Close"
        >
          <p>Body</p>
        </MosaicAdaptiveModal>
      </MosaicDeviceProvider>,
    );
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("MosaicSelect without className", () => {
    const { container } = render(
      <MosaicSelect items={[{ value: "a", label: "A" }]} placeholder="Pick" />,
    );
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("MosaicSelect with a non-conflicting className", () => {
    const { container } = render(
      <MosaicSelect
        items={[{ value: "a", label: "A" }]}
        placeholder="Pick"
        className="my-select"
      />,
    );
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("MosaicButton default", () => {
    const { container } = render(<MosaicButton>Save</MosaicButton>);
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("MosaicButton outline sm with a non-conflicting className", () => {
    const { container } = render(
      <MosaicButton variant="outline" size="sm" className="my-button">
        Save
      </MosaicButton>,
    );
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("MosaicDocumentUpload drop-zone mode", () => {
    const { container } = render(
      <MosaicDocumentUpload
        {...uploadBase}
        files={[]}
        idleLabel="Drop here"
        dragActiveLabel="Release"
        browseButtonLabel="Browse"
        acceptHint="PDF"
        dropZoneAriaLabel="Drop zone"
      />,
    );
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("MosaicDocumentUpload buttons mode, empty", () => {
    const { container } = render(
      <MosaicDocumentUpload
        {...uploadBase}
        mode="buttons"
        files={[]}
        captureButtonLabel="Take a photo"
        chooseButtonLabel="Choose a file"
        emptyLabel="Nothing yet"
      />,
    );
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("MosaicDocumentUpload buttons mode, one file", () => {
    const { container } = render(
      <MosaicDocumentUpload
        {...uploadBase}
        mode="buttons"
        files={[{ id: "f1", name: "a.pdf", sizeBytes: 10, status: "success" }]}
        captureButtonLabel="Take a photo"
        chooseButtonLabel="Choose a file"
        emptyLabel="Nothing yet"
      />,
    );
    expect(container.innerHTML).toMatchSnapshot();
  });
});
