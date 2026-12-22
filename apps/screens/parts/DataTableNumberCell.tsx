// A table's cell a number is typed in, as the design draws it: holding 3.
import { DataTableNumberCell } from "@composable-os/ui/components/data-table";

export default function DataTableNumberCellPreview() {
  return <DataTableNumberCell value={3} inputPress={{ "aria-label": "On hand" }} />;
}
