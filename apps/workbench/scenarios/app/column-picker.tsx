import { type ObjectDefinition, personObject } from "@composable-os/core/client";
import { useState } from "react";
import { ColumnPicker } from "#/components/data-table/column-picker";
import { PERSON_COLUMNS, PERSON_LIST_DEFAULTS } from "#/components/people/config";
import { toObjectDefinition } from "#/lib/schema";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";
import { extField, objectInfo } from "./_lists.ts";

/** An extension object with 40 fields: a membership record after a few packs added theirs. */
const WIDE_INFO = objectInfo({
  name: "gym.membership",
  label: "Membership",
  plural: "Memberships",
  extension: "gym",
  fields: [
    extField("gym", "title", "Membership", "text", "text"),
    ...[
      "Plan",
      "Status",
      "Started",
      "Renews",
      "Price",
      "Billing day",
      "Paused until",
      "Pause reason",
      "Cancelled on",
      "Cancellation reason",
      "Home club",
      "Access card number",
      "Locker",
      "Towel service",
      "Referred by",
      "Sales person",
      "Contract length",
      "Minimum term ends",
      "Visits this month",
      "Visits all time",
      "Last visit",
      "Classes booked",
      "No-shows",
      "PT sessions left",
      "Goal",
      "Injuries and limitations noted by the coach at induction",
      "Emergency contact",
      "Emergency phone",
      "Health check done",
      "Waiver signed",
      "Photo consent",
      "Marketing consent",
      "Corporate account",
      "Discount code",
      "Notes",
      "Payment method",
      "Failed payments",
      "Balance owing",
      "Tags",
    ].map((label, i) => extField("gym", `f${i}`, label, "text", "text")),
  ],
});
const WIDE: ObjectDefinition = toObjectDefinition(WIDE_INFO);
const WIDE_AVAILABLE = WIDE.fields.filter((f) => f.name !== "id").map((f) => f.name);

function Picker({
  object,
  available,
  initial,
  required,
}: {
  object: ObjectDefinition;
  available: readonly string[];
  initial: readonly string[];
  required?: readonly string[];
}) {
  const [value, setValue] = useState<string[]>([...initial]);
  return (
    <div className="flex justify-end p-4">
      <ColumnPicker
        object={object}
        available={available}
        value={value}
        onChange={setValue}
        {...(required ? { required } : {})}
      />
    </div>
  );
}

const open = [{ click: '[data-testid="column-picker"]' }];

export default definePart({
  name: "ColumnPicker",
  source: "apps/app/src/components/data-table/column-picker.tsx",
  category: "Lists and views",
  scenarios: {
    Closed: () => (
      <Picker
        object={personObject}
        available={PERSON_COLUMNS}
        initial={PERSON_LIST_DEFAULTS.columns}
      />
    ),
    "People's 13 columns, open": {
      note: "The People list's columns; Name can't be hidden.",
      height: 520,
      render: () => (
        <Act steps={open}>
          <Picker
            object={personObject}
            available={PERSON_COLUMNS}
            initial={PERSON_LIST_DEFAULTS.columns}
          />
        </Act>
      ),
    },
    "Only the required column shown": {
      height: 520,
      render: () => (
        <Act steps={open}>
          <Picker object={personObject} available={PERSON_COLUMNS} initial={["displayName"]} />
        </Act>
      ),
    },
    "40 fields, open": {
      note: "An extension object's 40 columns: no search, so finding one means scrolling the menu.",
      height: 520,
      render: () => (
        <Act steps={open}>
          <Picker
            object={WIDE}
            available={WIDE_AVAILABLE}
            initial={WIDE_AVAILABLE.slice(0, 6)}
            required={["title"]}
          />
        </Act>
      ),
    },
  },
});
