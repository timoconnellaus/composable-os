import { FieldLabel } from "@composable-os/ui/components/field";
import { useState } from "react";
import { FieldDisplay, FieldEditor } from "#/components/fields/field-widgets";
import type { FieldInfo } from "#/lib/schema";
import { definePart } from "../../src/define.ts";
import { pending } from "../../src/fake/call-operation.ts";
import { ALL_FIELDS, BASE, FIELDS, field, GOAL_CHOICES, LONG_VALUES, VALUES } from "./_records.ts";

const OBJECT = "memberships.membership";

/** Each field's label and its value as a record page shows it. */
function Shown({
  fields = ALL_FIELDS,
  values,
  kept = {},
}: {
  fields?: FieldInfo[];
  values: Record<string, unknown>;
  kept?: Record<string, string>;
}) {
  return (
    <dl className="grid gap-3 p-4 text-sm">
      {fields.map((f, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a field may be shown twice (kept and not).
        <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
          <dt className="text-muted-foreground">
            {f.label} <span className="text-xs opacity-60">({f.fieldType})</span>
          </dt>
          <dd className="min-w-0">
            <FieldDisplay
              field={f}
              value={values[f.name]}
              {...(kept[f.name] ? { kept: kept[f.name] } : {})}
            />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Each field's editor, as a record's form draws it. */
function Editing({
  fields = ALL_FIELDS,
  values: initial,
}: {
  fields?: FieldInfo[];
  values: Record<string, unknown>;
}) {
  const [values, setValues] = useState(initial);
  return (
    <form className="grid gap-4 p-4">
      {fields.map((f) => (
        <div key={f.name} className="grid gap-1.5">
          <FieldLabel htmlFor={`f-${f.name}`}>
            {f.label}{" "}
            <span className="text-xs font-normal text-muted-foreground">({f.fieldType})</span>
          </FieldLabel>
          <FieldEditor
            id={`f-${f.name}`}
            object={OBJECT}
            field={f}
            value={values[f.name] ?? null}
            values={values}
            onChange={(value) => setValues((v) => ({ ...v, [f.name]: value }))}
          />
        </div>
      ))}
    </form>
  );
}

const MANY_GOALS = field("goals", "Goals", "multiSelect", {
  options: {
    choices: [
      ...GOAL_CHOICES,
      { value: "pullup", label: "First pull-up" },
      { value: "deadlift", label: "Double-bodyweight deadlift" },
      { value: "run", label: "Run a 5k" },
      { value: "posture", label: "Posture" },
      { value: "pregnancy", label: "Training through pregnancy" },
      { value: "sport", label: "Pre-season for netball" },
      { value: "balance", label: "Balance" },
    ],
  },
});
const MANY_STATUS = field("status", "Class type", "select", {
  options: {
    choices: Array.from({ length: 24 }, (_, i) => ({
      value: `type-${i}`,
      label:
        [
          "Strength",
          "Mobility",
          "Handstands",
          "Rings",
          "Kettlebells",
          "Open gym",
          "Kids",
          "Seniors",
        ][i % 8] + (i >= 8 ? ` ${Math.floor(i / 8) + 1}` : ""),
    })),
  },
});

export default definePart({
  name: "FieldDisplay / FieldEditor",
  source: "apps/app/src/components/fields/field-widgets.tsx",
  category: "Fields and editing",
  scenarios: {
    "Shown: every type with a value": {
      render: () => <Shown values={VALUES} />,
      answers: BASE,
      note: "Video shows its media id; a number is in English digits whatever the business's place.",
    },
    "Shown: every type empty": {
      render: () => <Shown values={{}} />,
      answers: BASE,
    },
    "Shown: long values": {
      render: () => <Shown values={LONG_VALUES} />,
      answers: BASE,
      note: "A long email or link: does it wrap or push the row sideways?",
    },
    "Shown: a record and a user that are gone": {
      render: () => (
        <Shown
          fields={[
            FIELDS.member,
            { ...FIELDS.member, label: "Member (name kept)" },
            FIELDS.homeClass,
            FIELDS.coach,
            { ...FIELDS.coach, label: "Coach (name kept)" },
            FIELDS.paidBy,
          ]}
          values={{
            member: "per-gone",
            homeClass: "cls-gone",
            coach: "user-gone",
            paidBy: "pass-gone",
          }}
          kept={{}}
        />
      ),
      answers: BASE,
      note: 'Never an id: the name as it was kept, else "No longer here" or "A former staff member".',
    },
    "Shown: gone, with the names kept": {
      render: () => (
        <Shown
          fields={[FIELDS.member, FIELDS.coach]}
          values={{ member: "per-gone", coach: "user-gone" }}
          kept={{ member: "Alex Carter", coach: "Lin Wu" }}
        />
      ),
      answers: BASE,
    },
    "Shown: relations still loading": {
      render: () => (
        <Shown
          fields={[FIELDS.member, FIELDS.homeClass, FIELDS.paidBy, FIELDS.coach]}
          values={VALUES}
        />
      ),
      answers: { ...BASE, "record.get": pending(), "user.list": pending() },
      note: "A relation shows nothing while it loads; a user shows its id.",
    },
    "Shown: a choice no longer offered": {
      render: () => (
        <Shown
          fields={[FIELDS.status, FIELDS.goals, FIELDS.country, FIELDS.state]}
          values={{
            status: "trial",
            goals: ["strength", "old-goal"],
            country: "Australia",
            state: "XYZ",
          }}
        />
      ),
      answers: BASE,
    },
    "Editing: every type empty": {
      render: () => <Editing values={{}} />,
      answers: BASE,
    },
    "Editing: every type filled": {
      render: () => <Editing values={VALUES} />,
      answers: BASE,
    },
    "Editing: long values": {
      render: () => <Editing values={LONG_VALUES} />,
      answers: BASE,
    },
    "Editing: a postcode that does not fit its country": {
      render: () => (
        <Editing
          fields={[FIELDS.country, FIELDS.state, FIELDS.postcode]}
          values={{ country: "AU", state: "", postcode: "25190" }}
        />
      ),
      answers: BASE,
    },
    "Editing: many options (searched)": {
      render: () => (
        <Editing
          fields={[MANY_GOALS, MANY_STATUS]}
          values={{ goals: ["strength", "run", "balance"], status: "type-3" }}
        />
      ),
      answers: BASE,
    },
    "Editing: options the business keeps (Add)": {
      render: () => (
        <Editing
          fields={[
            { ...FIELDS.status, options: { ...FIELDS.status.options, editableOptions: true } },
            { ...FIELDS.goals, options: { ...FIELDS.goals.options, editableOptions: true } },
          ]}
          values={{ status: "active", goals: ["mobility"] }}
        />
      ),
      answers: BASE,
    },
    "Editing: relation choices still loading": {
      render: () => (
        <Editing fields={[FIELDS.member, FIELDS.homeClass, FIELDS.coach]} values={VALUES} />
      ),
      answers: {
        ...BASE,
        "record.get": pending(),
        "record.list": pending(),
        "user.list": pending(),
      },
    },
  },
});
