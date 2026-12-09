// A table's cell as the design draws each kind of content.
import { DataTableCell, type DataTableCellProps } from "@composable-os/ui/components/data-table";

export default function DataTableCellPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <DataTableCell
      content={(values.content ?? "text") as NonNullable<DataTableCellProps["content"]>}
      lines={(values.lines ?? "one") as NonNullable<DataTableCellProps["lines"]>}
      value={texts.value ?? "Mia Brennan"}
      firstTag="Plumbing"
      secondTag="Urgent"
      avatarChildren="MB"
    />
  );
}
