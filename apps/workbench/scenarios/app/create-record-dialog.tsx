import { CreateRecordDialog } from "#/components/fields/create-record-dialog";
import type { ObjectInfo } from "#/lib/schema";
import { definePart } from "../../src/define.ts";
import { Act, Toasts } from "../../src/fake/act.tsx";
import { OperationError, pending } from "../../src/fake/call-operation.ts";
import { BASE, field, MEMBERSHIP, objectInfo } from "./_records.ts";

const BOOKING = objectInfo({
  name: "classes.booking",
  label: "Booking",
  plural: "Bookings",
  extension: "classes",
  titleField: "class",
  titleDefaultFrom: ["class"],
  fields: [
    field("class", "Class", "relation", {
      extension: "classes",
      required: true,
      options: { to: "classes.class" },
    }),
    field("person", "Member", "relation", {
      extension: "classes",
      required: true,
      options: { to: "person" },
    }),
    field("note", "Note for the coach", "longText", { extension: "classes" }),
  ],
  byHand: {
    label: "Book someone in",
    help: "Books a member into a class as if they had booked it themselves: the class's places and the member's pass are checked.",
    fields: ["class", "person", "note"],
    on: null,
    narrow: {},
    set: { source: "staff" },
    tool: null,
  },
});

const MANY = objectInfo({
  ...MEMBERSHIP,
  byHand: {
    label: "New membership",
    help: null,
    on: null,
    fields: [
      "name",
      "status",
      "member",
      "coach",
      "startsOn",
      "price",
      "sessionsLeft",
      "discount",
      "autoRenew",
      "email",
      "phone",
      "goals",
      "notes",
      "country",
      "state",
      "postcode",
    ],
    narrow: {},
    set: {},
    tool: null,
  },
  fields: MEMBERSHIP.fields.map((f) =>
    f.name === "name" || f.name === "member"
      ? { ...f, required: true }
      : f.name === "status"
        ? { ...f, options: { ...f.options, default: "active" } }
        : f,
  ),
});

const BY_TOOL = objectInfo({
  ...BOOKING,
  byHand: {
    ...(BOOKING.byHand as NonNullable<ObjectInfo["byHand"]>),
    tool: {
      operation: "x.classes.book",
      input: { class: "classId", person: "personId", note: "note" },
      made: "bookingId",
    },
  },
});

const dialog = (object: ObjectInfo) => (
  <>
    <CreateRecordDialog object={object} open onOpenChange={() => {}} onCreated={() => {}} />
    <Toasts />
  </>
);

const FILL_AND_SUBMIT = [
  { type: "#new-note", value: "First class back after the shoulder." },
  { click: 'button[type="submit"]', text: "Book someone in" },
];

export default definePart({
  name: "CreateRecordDialog",
  source: "apps/app/src/components/fields/create-record-dialog.tsx",
  category: "Fields and editing",
  scenarios: {
    "Few fields, one left blank names it": {
      render: () => dialog(BOOKING),
      answers: BASE,
      height: 620,
    },
    "Many fields": {
      render: () => dialog(MANY),
      answers: BASE,
      height: 900,
      note: "Sixteen fields: the dialog scrolls inside 90% of the window.",
    },
    "Choices still loading": {
      render: () => dialog(BOOKING),
      answers: { ...BASE, "record.list": pending() },
      height: 620,
    },
    "Refused by the host": {
      render: () => <Act steps={FILL_AND_SUBMIT}>{dialog(BOOKING)}</Act>,
      answers: {
        ...BASE,
        "record.create": new OperationError("invalid_input", "Member: Required"),
      },
      height: 620,
      note: "The error is a toast only; the field it names is not marked.",
    },
    "Refused by the pack's tool": {
      render: () => <Act steps={FILL_AND_SUBMIT}>{dialog(BY_TOOL)}</Act>,
      answers: {
        ...BASE,
        "x.classes.book": {
          result: "refused",
          message: "Monday 6:30am Strength is full: 12 of 12 places are taken.",
        },
      },
      height: 620,
    },
  },
});
