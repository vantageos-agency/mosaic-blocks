import type { Meta, StoryObj } from "@storybook/react";

import { MosaicBadge } from "../badge/MosaicBadge.js";
import { MosaicDocumentTable } from "./MosaicDocumentTable.js";
import type { ReviewColumn } from "./document-review-logic.js";

interface Invoice {
  id: string;
  name: string;
  status: "Checked" | "To check";
  file: string;
}

const rows: Invoice[] = [
  { id: "1", name: "Invoice 1", status: "Checked", file: "invoice-1.pdf" },
  { id: "2", name: "Invoice 2", status: "To check", file: "invoice-2.pdf" },
  { id: "3", name: "Invoice 3", status: "Checked", file: "invoice-3.pdf" },
];

const columns: ReviewColumn<Invoice>[] = [
  { id: "name", label: "Name", defaultVisible: true, accessor: (row) => row.name },
  {
    id: "status",
    label: "Status",
    defaultVisible: true,
    accessor: (row) => row.status,
    render: (row) => (
      <MosaicBadge variant={row.status === "Checked" ? "secondary" : "outline"}>
        {row.status}
      </MosaicBadge>
    ),
  },
  {
    id: "file",
    label: "File",
    defaultVisible: true,
    accessor: (row) => row.file,
    render: (row) => (
      <a href={`#${row.file}`} className="underline underline-offset-2">
        {row.file}
      </a>
    ),
  },
];

const meta = {
  title: "Components/MosaicDocumentTable",
  parameters: { layout: "padded" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** A badge and a link in the cells; the first column opens the row. The two buttons stand for the page. */
export const RichCells: Story = {
  render: () => (
    <>
      <button type="button">Before</button>
      <MosaicDocumentTable
        columns={columns}
        rows={rows}
        getRowId={(row) => row.id}
        emptyMessage="No invoice"
        renderPanel={(row) => <p data-slot="story-panel">{`Open: ${row.name}`}</p>}
      />
      <button type="button">After</button>
    </>
  ),
};
