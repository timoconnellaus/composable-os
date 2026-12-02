import {
  type Filter,
  type ObjectDefinition,
  personObject,
  taskObject,
} from "@composable-os/core/client";
import { useState } from "react";
import { FilterBuilder } from "#/components/filter-builder/filter-builder";
import { toObjectDefinition } from "#/lib/schema";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";
import { extField, field, objectInfo } from "./_lists.ts";

/** A member with a field of every type the builder handles. */
const MEMBER: ObjectDefinition = toObjectDefinition(
  objectInfo({
    name: "gym.member",
    label: "Member",
    plural: "Members",
    extension: "gym",
    titleField: "name",
    fields: [
      extField("gym", "name", "Name", "text", "text"),
      extField("gym", "visits", "Visits this month", "number", "number"),
      extField("gym", "joined", "Joined", "date", "date"),
      extField("gym", "lastVisit", "Last visit", "datetime", "datetime"),
      field("status", "Membership status", "enum", {
        enumValues: ["active", "paused_billing", "lapsed_60d", "cancelled_by_member"],
      }),
      extField("gym", "waiver", "Waiver signed", "checkbox", "boolean"),
      field("ownerId", "Coach", "id"),
      field("tags", "Tags", "text", { multi: true, sortable: false }),
      extField("gym", "preferredDay", "Preferred day", "number", "number", { format: "weekday" }),
      extField("gym", "preferredTime", "Preferred time", "number", "number", {
        format: "timeOfDay",
      }),
      extField("gym", "injuries", "Injuries", "text", "text"),
    ],
  }),
);

/** An object with 30 filterable fields, for the field list. */
const WIDE: ObjectDefinition = toObjectDefinition(
  objectInfo({
    name: "gym.membership",
    label: "Membership",
    extension: "gym",
    fields: Array.from({ length: 30 }, (_, i) =>
      i === 0
        ? extField("gym", "title", "Membership", "text", "text")
        : extField(
            "gym",
            `f${i}`,
            [
              "Plan",
              "Status",
              "Started",
              "Renews",
              "Price",
              "Billing day",
              "Paused until",
              "Pause reason",
              "Cancelled on",
              "Home club",
              "Access card",
              "Locker",
              "Referred by",
              "Sales person",
              "Contract length",
              "Minimum term ends",
              "Visits this month",
              "Last visit",
              "Classes booked",
              "No-shows",
              "PT sessions left",
              "Goal",
              "Emergency contact",
              "Health check done",
              "Waiver signed",
              "Marketing consent",
              "Corporate account",
              "Discount code",
              "Balance owing",
            ][i - 1] ?? `Field ${i}`,
            "text",
            "text",
          ),
    ),
  }),
);

function Builder({ object, initial }: { object: ObjectDefinition; initial?: Filter }) {
  const [value, setValue] = useState<Filter | undefined>(initial);
  return (
    <div className="p-4">
      <FilterBuilder object={object} value={value} onChange={setValue} />
    </div>
  );
}

const open = [{ click: '[data-testid="filter-button"]' }];

const EVERY_TYPE: Filter = {
  and: [
    { field: "name", op: "contains", value: "son" },
    { field: "visits", op: "between", value: [4, 12] },
    { field: "joined", op: "gte", value: "2025-07-01" },
    { field: "lastVisit", op: "lt", value: "2026-02-01" },
    { field: "status", op: "eq", value: "paused_billing" },
    { field: "waiver", op: "eq", value: false },
    { field: "ownerId", op: "in", value: ["user-sam", "user-mei"] },
    { field: "tags", op: "eq", value: "PT client" },
    { field: "preferredDay", op: "eq", value: 2 },
    { field: "preferredTime", op: "between", value: [360, 480] },
    { field: "injuries", op: "is_not_null" },
  ],
};

export default definePart({
  name: "FilterBuilder",
  source: "apps/app/src/components/filter-builder/filter-builder.tsx",
  category: "Lists and views",
  scenarios: {
    "No filter": () => <Builder object={personObject} />,
    "Three conditions, closed": {
      note: "The count on the button and the clear button beside it.",
      render: () => (
        <Builder
          object={personObject}
          initial={{
            and: [
              { field: "tags", op: "eq", value: "lapsed" },
              { field: "location", op: "eq", value: "Wollongong" },
              { field: "primaryEmail", op: "is_not_null" },
            ],
          }}
        />
      ),
    },
    "Opened on an empty filter": {
      note: "Opening adds a first condition on the name, ready to type.",
      height: 320,
      render: () => (
        <Act steps={open}>
          <Builder object={personObject} />
        </Act>
      ),
    },
    "One condition per field type": {
      note: "Text, number between, date, datetime, enum (its codes), yes/no, ids as a comma list, a list field, weekday, time of day, empty.",
      height: 720,
      render: () => (
        <Act steps={open}>
          <Builder object={MEMBER} initial={EVERY_TYPE} />
        </Act>
      ),
    },
    "Nested group": {
      note: "Open tasks that are overdue, or are assigned to Sam and due this week.",
      height: 460,
      render: () => (
        <Act steps={open}>
          <Builder
            object={taskObject}
            initial={{
              and: [
                { field: "status", op: "eq", value: "open" },
                {
                  or: [
                    { field: "dueAt", op: "lt", value: "2026-03-02" },
                    {
                      and: [
                        { field: "assigneeId", op: "eq", value: "user-sam" },
                        { field: "dueAt", op: "between", value: ["2026-03-02", "2026-03-08"] },
                      ],
                    },
                  ],
                },
              ],
            }}
          />
        </Act>
      ),
    },
    "Enum choices open": {
      note: "The value list shows the stored codes, not their words.",
      height: 420,
      render: () => (
        <Act steps={[...open, { click: '[aria-label="Value"]' }]}>
          <Builder object={MEMBER} initial={{ field: "status", op: "eq", value: "active" }} />
        </Act>
      ),
    },
    "30 fields: the field list open": {
      height: 720,
      render: () => (
        <Act steps={[...open, { click: '[aria-label="Field"]' }]}>
          <Builder object={WIDE} />
        </Act>
      ),
    },
  },
});
