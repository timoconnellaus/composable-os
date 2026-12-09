// A table's cell a number is typed in, as the design draws it: holding 3.
import { DataTableNumberCell } from "@composable-os/ui/components/data-table";

export default function DataTableNumberCellPreview() {
  return <DataTableNumberCell inputPress={{ defaultValue: "3", "aria-label": "On hand" }} />;
}
