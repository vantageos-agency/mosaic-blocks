import type { Meta, StoryObj } from "@storybook/react";
import type { ColDef } from "ag-grid-community";

import { GrilleRegistre } from "./GrilleRegistre.js";

interface Contract {
  id: string;
  name: string;
}

const rows: Contract[] = Array.from({ length: 12 }, (_, i) => ({
  id: `${i + 1}`,
  name: `Contract ${i + 1}`,
}));

const text: ColDef<Contract>[] = [{ field: "id" }, { field: "name" }];
const withButton: ColDef<Contract>[] = [
  { field: "id" },
  {
    field: "name",
    cellRenderer: ({ value }: { value: string }) => <button type="button">{value}</button>,
  },
];

/** A paginated grid whose cells take no focus. The two buttons stand for the page. */
function Paginated({ lignes, columnDefs }: { lignes: Contract[]; columnDefs: ColDef<Contract>[] }) {
  return (
    <>
      <button type="button">Before</button>
      <div style={{ height: 420 }}>
        <GrilleRegistre
          lignes={lignes}
          columnDefs={columnDefs}
          getRowId={(row) => row.id}
          suppressCellFocus
          pagination
          paginationPageSize={5}
          paginationPageSizeSelector={[5, 10]}
          messageVide="No contract"
        />
      </div>
      <button type="button">After</button>
    </>
  );
}

const meta = {
  title: "Components/GrilleRegistre",
  parameters: { layout: "padded" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const PaginatedButtons: Story = {
  render: () => <Paginated lignes={rows} columnDefs={withButton} />,
};
export const PaginatedText: Story = {
  render: () => <Paginated lignes={rows} columnDefs={text} />,
};
export const PaginatedEmpty: Story = {
  render: () => <Paginated lignes={[]} columnDefs={text} />,
};
