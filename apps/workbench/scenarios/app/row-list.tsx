import { Input } from "@composable-os/ui/components/input";
import { useState } from "react";
import { RowList } from "#/components/fields";
import { definePart } from "../../src/define.ts";

interface Email {
  label: string;
  address: string;
}

function Emails({ initial }: { initial: Email[] }) {
  const [rows, setRows] = useState(initial);
  return (
    <div className="max-w-lg p-4">
      <RowList
        label="Emails"
        rows={rows}
        onChange={setRows}
        blank={() => ({ label: "", address: "" })}
        addLabel="Add an email"
        renderRow={(row, update, i) => (
          <>
            <Input
              aria-label={`Email ${i + 1} label`}
              className="w-28"
              placeholder="Label"
              value={row.label}
              onChange={(e) => update({ label: e.target.value })}
            />
            <Input
              aria-label={`Email ${i + 1}`}
              className="min-w-40 flex-1"
              type="email"
              placeholder="name@example.com"
              value={row.address}
              onChange={(e) => update({ address: e.target.value })}
            />
          </>
        )}
      />
    </div>
  );
}

export default definePart({
  name: "RowList",
  source: "apps/app/src/components/fields.tsx",
  category: "Fields and editing",
  scenarios: {
    "No rows": () => <Emails initial={[]} />,
    "One blank row": () => <Emails initial={[{ label: "", address: "" }]} />,
    "Five rows": () => (
      <Emails
        initial={[
          { label: "Home", address: "jordan.lee@example.com" },
          { label: "Work", address: "jlee@illawarra-rowing.example.com" },
          { label: "Billing", address: "accounts@lee-family.example.com" },
          { label: "Old", address: "jordan1987@example.net" },
          {
            label: "Physio",
            address:
              "reception.and.bookings@fairy-meadow-physiotherapy-and-sports-injury.example.com",
          },
        ]}
      />
    ),
  },
});
