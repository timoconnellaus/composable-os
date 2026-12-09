// The parts checks' drawing of Table, as its code link's template draws it: who counts toward a pay period, with a total (stage 95). The columns are the design's widths.
import { Badge } from "@composable-os/ui/components/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@composable-os/ui/components/table";

const ROWS = [
  ["Jordan Lee", "Coach", "12", "By class"],
  ["Priya Nair", "Front desk", "31.5", "By time"],
  ["Sam Okafor", "Coach", "8", "By class"],
  ["Mia Rossi", "Cleaner", "6", "Not counted"],
] as const;

export default function TablePreview({
  values,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-[147px]">Name</TableHead>
          <TableHead className="w-[188px]">Duty</TableHead>
          <TableHead className="w-[90px]">This period</TableHead>
          <TableHead className="w-[167px]">Counted</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ROWS.map(([name, duty, hours, counted]) => (
          <TableRow key={name}>
            <TableCell>{name}</TableCell>
            <TableCell>{duty}</TableCell>
            <TableCell>{hours}</TableCell>
            <TableCell>
              <Badge variant={counted === "Not counted" ? "outline" : "secondary"}>{counted}</Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      {values.footer === "false" ? null : (
        <TableFooter>
          <TableRow>
            <TableCell colSpan={2}>Four people</TableCell>
            <TableCell>57.5</TableCell>
            <TableCell />
          </TableRow>
        </TableFooter>
      )}
    </Table>
  );
}
