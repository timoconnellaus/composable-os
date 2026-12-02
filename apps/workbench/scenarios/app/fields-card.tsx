import { FieldsCard } from "#/components/fields/fields-card";
import { definePart } from "../../src/define.ts";
import { Act, Toasts } from "../../src/fake/act.tsx";
import { OperationError, pending } from "../../src/fake/call-operation.ts";
import { BASE, FIELDS, LONG_VALUES, VALUES } from "./_records.ts";

const OBJECT = "memberships.membership";
const DETAILS = [
  FIELDS.name,
  FIELDS.status,
  FIELDS.member,
  FIELDS.coach,
  FIELDS.startsOn,
  FIELDS.renewsAt,
  FIELDS.price,
  FIELDS.sessionsLeft,
  FIELDS.autoRenew,
  FIELDS.email,
  FIELDS.website,
  FIELDS.notes,
  FIELDS.visits,
];

const card = (values: Record<string, unknown>, readOnly = false) => (
  <div className="max-w-xl p-4">
    <FieldsCard
      title="Details"
      object={OBJECT}
      id="mem-1"
      fields={DETAILS}
      values={values}
      readOnly={readOnly}
    />
    <Toasts />
  </div>
);

/** Opens Edit, changes the name, and saves. */
const EDIT_AND_SAVE = [
  { click: 'button[aria-label="Edit Details"]' },
  { type: "#f-name", value: "Unlimited classes (winter)" },
  { click: 'button[type="submit"]' },
];

export default definePart({
  name: "FieldsCard",
  source: "apps/app/src/components/fields/fields-card.tsx",
  category: "Fields and editing",
  scenarios: {
    Shown: { render: () => card(VALUES), answers: BASE },
    "Shown: nothing filled in yet": { render: () => card({}), answers: BASE },
    "Shown: long values": {
      render: () => card(LONG_VALUES),
      answers: BASE,
      note: "Each value is cut to one line: a long name or link is truncated, never wrapped.",
    },
    "Read-only (no Edit)": { render: () => card(VALUES, true), answers: BASE },
    Editing: {
      render: () => (
        <Act steps={[{ click: 'button[aria-label="Edit Details"]' }]}>{card(VALUES)}</Act>
      ),
      answers: BASE,
      note: "No field says it is required; the formula shows its value only.",
    },
    Saving: {
      render: () => <Act steps={EDIT_AND_SAVE}>{card(VALUES)}</Act>,
      answers: { ...BASE, "record.update": pending() },
      height: 900,
    },
    "Save refused": {
      render: () => <Act steps={EDIT_AND_SAVE}>{card(VALUES)}</Act>,
      answers: {
        ...BASE,
        "record.update": new OperationError(
          "validation_error",
          "Billing email: Invalid email address",
        ),
      },
      height: 900,
      note: "The reason is a toast only; the form stays open with no line beside the field.",
    },
  },
});
