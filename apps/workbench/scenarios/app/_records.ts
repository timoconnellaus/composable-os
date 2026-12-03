// A gym's records for the record-page and field parts' scenarios: its members, staff, a
// membership object with a field of every type, bookings and classes, and the answers every app
// part reading them needs (settings, users, the schema, a record by its id).
import type { FieldInfo, ObjectInfo } from "#/lib/schema";
import { OperationError } from "../../src/fake/call-operation.ts";

/** A field as `schema.objects` describes it. */
export function field(
  name: string,
  label: string,
  fieldType: string,
  extra: Partial<FieldInfo> = {},
): FieldInfo {
  const type =
    {
      number: "number",
      currency: "number",
      percent: "number",
      boolean: "boolean",
      date: "date",
      datetime: "datetime",
      select: "enum",
      multiSelect: "enum",
    }[fieldType] ?? "text";
  return {
    name,
    label,
    type,
    fieldType,
    enumValues: null,
    multi: fieldType === "multiSelect",
    filterable: true,
    sortable: true,
    readOnly: false,
    internal: false,
    required: false,
    track: false,
    extension: "memberships",
    description: null,
    options: null,
    ...extra,
  };
}

/** An object as `schema.objects` describes it. */
export function objectInfo(
  info: Partial<ObjectInfo> & Pick<ObjectInfo, "name" | "label">,
): ObjectInfo {
  return {
    plural: null,
    icon: null,
    titleField: null,
    extension: null,
    description: null,
    view: `rec_${info.name.replace(".", "_")}`,
    fields: [],
    place: null,
    navigation: "none",
    stages: null,
    capacity: null,
    sellable: null,
    states: null,
    publishable: null,
    timelineLinks: [],
    ownerField: null,
    navigationOrder: 100,
    titleDefaultFrom: [],
    layouts: { board: [], calendar: null, gallery: [] },
    byHand: null,
    // Stage 86: an object's role, and where it is held, queued and acted on.
    role: null,
    partOf: null,
    heldBy: null,
    queue: null,
    act: null,
    ...info,
  };
}

const choice = (value: string, label: string) => ({ value, label });

export const STATUS_CHOICES = [
  choice("active", "Active"),
  choice("paused", "Paused"),
  choice("cancelled", "Cancelled"),
];

export const GOAL_CHOICES = [
  choice("strength", "Strength"),
  choice("mobility", "Mobility"),
  choice("weight", "Weight loss"),
  choice("handstand", "Handstand"),
  choice("rehab", "Coming back from injury"),
];

/** A membership: one field of every type the widgets draw. */
export const FIELDS = {
  name: field("name", "Name", "text", { required: true }),
  status: field("status", "Status", "select", { options: { choices: STATUS_CHOICES } }),
  goals: field("goals", "Goals", "multiSelect", { options: { choices: GOAL_CHOICES } }),
  member: field("member", "Member", "relation", { options: { to: "person" } }),
  homeClass: field("homeClass", "Home class", "relation", { options: { to: "classes.class" } }),
  coach: field("coach", "Coach", "user"),
  startsOn: field("startsOn", "Starts on", "date"),
  renewsAt: field("renewsAt", "Renews at", "datetime"),
  price: field("price", "Price a week", "currency"),
  sessionsLeft: field("sessionsLeft", "Sessions left", "number"),
  discount: field("discount", "Discount", "percent"),
  autoRenew: field("autoRenew", "Renews by itself", "boolean"),
  email: field("email", "Billing email", "email"),
  phone: field("phone", "Emergency phone", "phone"),
  website: field("website", "Referral link", "url"),
  notes: field("notes", "Coach's notes", "longText"),
  about: field("about", "About the member", "richText"),
  photo: field("photo", "Photo", "image"),
  intro: field("intro", "Intro video", "video"),
  timezone: field("timezone", "Time zone", "timezone"),
  country: field("country", "Country", "country"),
  state: field("state", "State", "text", {
    options: { format: "region", countryField: "country" },
  }),
  postcode: field("postcode", "Postcode", "text", {
    options: { format: "postcode", countryField: "country" },
  }),
  usualTime: field("usualTime", "Usual time", "number", { options: { format: "timeOfDay" } }),
  until: field("until", "Trains until", "number", { options: { format: "timeOfDayEnd" } }),
  usualDay: field("usualDay", "Usual day", "number", { options: { format: "weekday" } }),
  checklist: field("checklist", "Induction checklist", "checklist"),
  visits: field("visits", "Visits this month", "formula", {
    readOnly: true,
    options: { resultType: "number" },
  }),
  plan: field("plan", "Programme", "document", { readOnly: true }),
  slug: field("slug", "Page address", "slug"),
  pausedFor: field("pausedFor", "Why it stopped", "text", { options: { format: "reason" } }),
  paidBy: field("paidBy", "Paid by", "text", {
    readOnly: true,
    options: { format: "record", refersTo: ["memberships.pass", "memberships.membership"] },
  }),
  order: field("order", "Order", "text", { readOnly: true, options: { format: "order" } }),
} satisfies Record<string, FieldInfo>;

export const ALL_FIELDS: FieldInfo[] = Object.values(FIELDS);

const doc = (...paragraphs: string[]) => ({
  blocks: paragraphs.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })),
});

/** A membership's values, one for every field. */
export const VALUES: Record<string, unknown> = {
  name: "Unlimited classes",
  status: "active",
  goals: ["strength", "handstand"],
  member: "per-jordan",
  homeClass: "cls-mon-strength",
  coach: "user-grace",
  startsOn: "2026-01-12",
  renewsAt: "2026-03-09T07:00:00.000Z",
  price: 54,
  sessionsLeft: 12,
  discount: 10,
  autoRenew: true,
  email: "jordan.lee@example.com",
  phone: "+61 412 555 019",
  website: "https://example.com/r/jordan",
  notes: "Left shoulder is tight overhead.\nScale presses to landmine until cleared.",
  about: doc("Jordan trains three mornings a week and wants a freestanding handstand by June."),
  photo: { media: "med-jordan", alt: "Jordan at the rings" },
  intro: { media: "vid-intro" },
  timezone: "Australia/Sydney",
  country: "AU",
  state: "NSW",
  postcode: "2519",
  usualTime: 390,
  until: 1440,
  usualDay: 1,
  checklist: "chk-induction",
  visits: 9,
  plan: { name: "Handstand block", weeks: [1, 2, 3, 4, 5, 6], sessions: [1, 2, 3] },
  slug: "jordan-lee-unlimited",
  pausedFor: "no_uses_left",
  paidBy: "pass-10",
  order: "ord-2041",
};

/** The same membership, every value as long as it gets. */
export const LONG_VALUES: Record<string, unknown> = {
  ...VALUES,
  name: "Unlimited classes plus open gym, two personal training sessions a month and the recovery suite",
  goals: GOAL_CHOICES.map((c) => c.value),
  member: "per-long",
  price: 1249999.95,
  sessionsLeft: 1234567,
  email:
    "accounts-payable.department.for.the.family.of.jordan.alexander.lee@a-very-long-company-domain.example.com",
  website:
    "https://example.com/referrals/2026/march/a-very-long-campaign-name-that-goes-on/and-on?utm_source=newsletter&utm_medium=email&utm_campaign=autumn-intake",
  notes:
    "Left shoulder is tight overhead after the surgery in 2024. Scale every press to landmine until the physio clears it, then build back with half-kneeling presses for two weeks before standing presses. Check in every Monday about sleep, since a bad week shows up first as grip strength. No kipping. Hands up if anything twinges and we stop, no questions.",
  about: doc(
    "Jordan trains three mornings a week and wants a freestanding handstand by June. Came to us from a powerlifting gym, so the strength is there and the shoulders need opening.",
    "Prefers written cues to spoken ones. Bring the notebook.",
    "Has a standing arrangement to swap Thursday for Saturday in school holidays.",
  ),
  slug: "jordan-lee-unlimited-classes-plus-open-gym-and-recovery-suite-2026",
};

/** People (person records) and their names. */
export const PEOPLE = [
  {
    id: "per-jordan",
    displayName: "Jordan Lee",
    primaryEmail: "jordan.lee@example.com",
    organisationName: null,
  },
  {
    id: "per-priya",
    displayName: "Priya Raman",
    primaryEmail: "priya@example.com",
    organisationName: "Fairy Meadow Physio",
  },
  {
    id: "per-sam",
    displayName: "Sam O'Connell",
    primaryEmail: "sam.oc@example.com",
    organisationName: null,
  },
  {
    id: "per-mei",
    displayName: "Mei Chen",
    primaryEmail: "mei.chen@example.com",
    organisationName: "Illawarra Rowing Club",
  },
  { id: "per-tom", displayName: "Tom Nguyen", primaryEmail: null, organisationName: null },
  {
    id: "per-long",
    displayName: "Maximiliana Alexandra Featherstonehaugh-Wolfeschlegelsteinhausen",
    primaryEmail:
      "maximiliana.featherstonehaugh-wolfeschlegelsteinhausen@a-long-domain.example.com",
    organisationName: "The Northern Illawarra Masters Weightlifting and Strongman Association",
  },
];

/** Every record a `record.get` can find, by id. */
export const RECORDS: Record<
  string,
  { object: string; title: string; values: Record<string, unknown> }
> = {
  ...Object.fromEntries(
    PEOPLE.map((p) => [p.id, { object: "person", title: p.displayName, values: {} }]),
  ),
  "cls-mon-strength": { object: "classes.class", title: "Monday 6:30am Strength", values: {} },
  "cls-wed-mobility": { object: "classes.class", title: "Wednesday 5:30pm Mobility", values: {} },
  "cls-sat-open": { object: "classes.class", title: "Saturday open gym", values: {} },
  "pass-10": { object: "memberships.pass", title: "10-class pass", values: {} },
  "mem-1": { object: "memberships.membership", title: "Unlimited classes", values: VALUES },
};

export const USERS = [
  { id: "user-ada", name: "Ada Lovelace", email: "ada@example.com", role: "admin" },
  { id: "user-grace", name: "Grace Hopper", email: "grace@example.com", role: "member" },
  {
    id: "user-katherine",
    name: "Katherine Johnson",
    email: "katherine@example.com",
    role: "member",
  },
  { id: "user-margaret", name: "Margaret Hamilton", email: "margaret@example.com", role: "viewer" },
];

export const MEMBERSHIP = objectInfo({
  name: "memberships.membership",
  label: "Membership",
  plural: "Memberships",
  extension: "memberships",
  titleField: "name",
  fields: ALL_FIELDS,
});

export const CLASS = objectInfo({
  name: "classes.class",
  label: "Class",
  plural: "Classes",
  extension: "classes",
  titleField: "name",
  fields: [field("name", "Name", "text", { extension: "classes" })],
});

export const PASS = objectInfo({
  name: "memberships.pass",
  label: "Pass",
  plural: "Passes",
  extension: "memberships",
  titleField: "name",
  fields: [field("name", "Name", "text")],
});

/** A record by its id, or the refusal a gone one gets. */
export function recordGet(input: { object: string; id: string }) {
  const record = RECORDS[input.id];
  if (!record || record.object !== input.object)
    throw new OperationError("not_found", `${input.object} ${input.id} not found`);
  return {
    id: input.id,
    object: record.object,
    title: record.title,
    values: record.values,
    createdAt: "2026-01-12T00:00:00.000Z",
    updatedAt: "2026-02-27T00:00:00.000Z",
  };
}

/** Every record of an object, as `record.list` pages them. */
export function recordList(input: { object: string }) {
  return {
    items: Object.entries(RECORDS)
      .filter(([, r]) => r.object === input.object)
      .map(([id, r]) => ({ id, object: r.object, title: r.title, values: r.values })),
    nextCursor: null,
  };
}

/** The answers every field and record part reads. */
export const BASE = {
  "settings.get": { baseCurrency: "AUD", timezone: "Australia/Sydney", country: "AU" },
  "user.list": { items: USERS, nextCursor: null },
  "schema.objects": { objects: [MEMBERSHIP, CLASS, PASS] },
  "screens.mine": { screens: [] },
  "checklist.list": {
    items: [
      { id: "chk-induction", name: "New member induction" },
      { id: "chk-open", name: "Opening the gym" },
      { id: "chk-close", name: "Closing the gym" },
    ],
  },
  "record.get": recordGet,
  "record.list": recordList,
  "person.list": { items: PEOPLE, nextCursor: null },
  "media.get": (input: { id: string }) => ({
    id: input.id,
    name: input.id === "vid-intro" ? "Welcome to the gym.mp4" : "Picture",
    state: "ready",
  }),
  "summary.activityLines": { available: false, lines: [], missing: [] },
};
