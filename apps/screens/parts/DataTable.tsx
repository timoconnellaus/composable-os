// A table as the design draws it: a sample's five columns and five rows.
import { DataTable } from "@composable-os/ui/components/data-table";
import { HeadsSample, RowsSample } from "./shell/app-samples.tsx";

export default function DataTablePreview({ values }: { values: Record<string, string> }) {
  return (
    <DataTable
      selectable={values.selectable !== "false"}
      checkboxProps={{ "aria-label": "Select all rows" }}
      heads={<HeadsSample />}
      rows={<RowsSample />}
    />
  );
}
