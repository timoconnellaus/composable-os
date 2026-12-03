import { Badge } from "@composable-os/ui/components/badge";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@composable-os/ui/components/table";
import { definePart } from "../../src/define.ts";

const FIRST = ["Jordan", "Mia", "Liam", "Ava", "Noah", "Isla", "Ethan", "Zoe", "Lucas", "Chloe"];
const LAST = [
  "Ellis",
  "Tran",
  "Walker",
  "Kaur",
  "Rossi",
  "Murphy",
  "Chen",
  "Brown",
  "Ali",
  "Smith",
];
const PLANS = ["Unlimited", "3 a week", "Casual pass", "Student"];
const STATUS = ["Active", "Active", "Active", "Paused", "Lapsed"];

const members = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `m${i}`,
    name: `${FIRST[i % 10]} ${LAST[Math.floor(i / 10) % 10]}`,
    email: `${FIRST[i % 10]?.toLowerCase()}.${LAST[Math.floor(i / 10) % 10]?.toLowerCase()}${i >= 100 ? i : ""}@example.com`,
    plan: PLANS[i % 4],
    status: STATUS[i % 5],
    visits: (i * 7) % 43,
  }));

function Members({ rows, select = false }: { rows: ReturnType<typeof members>; select?: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {select ? (
            <TableHead className="w-8">
              <Checkbox aria-label="Select all" checked="indeterminate" />
            </TableHead>
          ) : null}
          <TableHead>Name</TableHead>
          <TableHead>Email</TableHead>
          <TableHead>Plan</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Visits (30 days)</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((m, i) => (
          <TableRow key={m.id} data-state={select && i % 3 === 0 ? "selected" : undefined}>
            {select ? (
              <TableCell>
                <Checkbox aria-label={`Select ${m.name}`} checked={i % 3 === 0} />
              </TableCell>
            ) : null}
            <TableCell className="font-medium">{m.name}</TableCell>
            <TableCell>{m.email}</TableCell>
            <TableCell>{m.plan}</TableCell>
            <TableCell>
              <Badge variant={m.status === "Active" ? "secondary" : "outline"}>{m.status}</Badge>
            </TableCell>
            <TableCell className="text-right tabular-nums">{m.visits}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default definePart({
  name: "Table",
  source: "packages/ui/src/components/table.tsx",
  category: "Layout and data",
  scenarios: {
    "4 rows": () => (
      <div className="p-4">
        <Members rows={members(4)} />
      </div>
    ),
    "200 rows": {
      note: "hover is the only row cue",
      render: () => (
        <div className="p-4">
          <Members rows={members(200)} />
        </div>
      ),
    },
    "Checkbox column, some selected": () => (
      <div className="p-4">
        <Members rows={members(8)} select />
      </div>
    ),
    "Long cell text": {
      note: "every cell is nowrap: the table scrolls sideways rather than wrap",
      render: () => (
        <div className="p-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Note</TableHead>
                <TableHead>Booked</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>Maximilian Featherstonehaugh-Worthington</TableCell>
                <TableCell>
                  Lower-back injury from 2021; cleared by a physio, keep deadlifts light and offer
                  the trap-bar version where we can.
                </TableCell>
                <TableCell>Barbell club, Tuesday 7:15 pm</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Zoe Tran</TableCell>
                <TableCell>—</TableCell>
                <TableCell>HIIT, Monday 6:30 am</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      ),
    },
    "Empty body": {
      note: "the table has no empty row of its own",
      render: () => (
        <div className="p-4">
          <Members rows={[]} />
        </div>
      ),
    },
    "Footer and caption": () => (
      <div className="p-4">
        <Table>
          <TableCaption>Payments taken this week.</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Jordan Ellis</TableCell>
              <TableCell>Unlimited</TableCell>
              <TableCell className="text-right">$65.00</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Mia Tran</TableCell>
              <TableCell>3 a week</TableCell>
              <TableCell className="text-right">$49.00</TableCell>
            </TableRow>
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={2}>Total</TableCell>
              <TableCell className="text-right">$114.00</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>
    ),
  },
});
