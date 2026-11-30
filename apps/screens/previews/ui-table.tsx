import { Badge } from "../../../blocks/ui-badge/badge.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../blocks/ui-table/table.tsx";

export const width = 640;

const ROWS = [
  ["Jordan Lee", "Coach", "12", "By class"],
  ["Priya Nair", "Front desk", "31.5", "By time"],
  ["Sam Okafor", "Coach", "8", "By class"],
  ["Mia Rossi", "Cleaner", "6", "Not counted"],
];

export default function Preview() {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Duty</TableHead>
          <TableHead className="text-right">This period</TableHead>
          <TableHead>Counted</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ROWS.map(([name, duty, amount, counted]) => (
          <TableRow key={name}>
            <TableCell className="font-medium">{name}</TableCell>
            <TableCell>{duty}</TableCell>
            <TableCell className="text-right">{amount}</TableCell>
            <TableCell>
              <Badge variant={counted === "Not counted" ? "outline" : "secondary"}>{counted}</Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell colSpan={2}>Four people</TableCell>
          <TableCell className="text-right">57.5</TableCell>
          <TableCell />
        </TableRow>
      </TableFooter>
    </Table>
  );
}
