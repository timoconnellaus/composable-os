// A table's row as the design draws it: five cells, one for each of a sample table's columns (the
// cell parts themselves are stage 95 step 8's).
import { Badge } from "@composable-os/ui/components/badge";
import { DataTableRow, type DataTableRowProps } from "@composable-os/ui/components/data-table";
import type { ReactNode } from "react";

function Cell({ wide, children }: { wide?: boolean; children: ReactNode }) {
  return (
    <div
      className={`flex h-10 items-center gap-1 truncate px-3 text-sm ${wide ? "w-75 shrink-0 font-medium" : "min-w-0 flex-1"}`}
    >
      {children}
    </div>
  );
}

export default function DataTableRowPreview({ values }: { values: Record<string, string> }) {
  return (
    <DataTableRow
      state={values.state === "hover" ? "default" : (values.state as DataTableRowProps["state"])}
      checkboxProps={{ "aria-label": "Select 15 mm copper pipe, 3 m" }}
      cells={
        <>
          <Cell wide>15 mm copper pipe, 3 m</Cell>
          <Cell>Van 2</Cell>
          <Cell>24 lengths</Cell>
          <Cell>
            <Badge variant="secondary">Plumbing</Badge>
            <Badge variant="secondary">Copper</Badge>
          </Cell>
          <Cell>
            <span className="text-muted-foreground">—</span>
          </Cell>
        </>
      }
    />
  );
}
