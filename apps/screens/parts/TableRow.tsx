// The parts checks' drawing of TableRow, as its code link's template draws it: a row of a table, selected by data-state (stage 95).
import { Badge } from "@composable-os/ui/components/badge";
import { Table, TableBody, TableCell, TableRow } from "@composable-os/ui/components/table";

export default function TableRowPreview({ values }: { values: Record<string, string> }) {
  return (
    <Table>
      <TableBody>
        <TableRow data-state={values.state === "selected" ? "selected" : undefined}>
          <TableCell className="font-medium">Jordan Lee</TableCell>
          <TableCell>Coach</TableCell>
          <TableCell className="text-right">12</TableCell>
          <TableCell>
            <Badge variant="secondary">By class</Badge>
          </TableCell>
        </TableRow>
        {/* A row with one under it: the last row of a table has no line below. */}
        <TableRow>
          <TableCell colSpan={4} />
        </TableRow>
      </TableBody>
    </Table>
  );
}
