// Fake data for the list and view parts (DataTable, FilterBuilder, ColumnPicker, the board,
// calendar and gallery, ObjectViews, SavedViewsMenu): a gym's members, its classes and the CRM's
// deals, the staff who own them, and the objects as `schema.objects` describes them.
import type { PersonListItem } from "@composable-os/core";
import type { FieldInfo, ObjectInfo } from "#/lib/schema";
import { matches, pageOf } from "../../src/fake/lists.tsx";

// --- Deterministic randomness ----------------------------------------------------------------
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
const pick = <T>(r: () => number, list: readonly T[]): T =>
  list[Math.floor(r() * list.length)] as T;

// --- Staff ------------------------------------------------------------------------------------
export const STAFF = [
  { id: "user-ada", name: "Ada Lovelace", email: "ada@example.com", role: "admin" },
  { id: "user-sam", name: "Sam Okafor", email: "sam@harbourstrength.example", role: "member" },
  { id: "user-mei", name: "Mei Tanaka", email: "mei@harbourstrength.example", role: "member" },
  { id: "user-luis", name: "Luis Romero", email: "luis@harbourstrength.example", role: "member" },
  { id: "user-priya", name: "Priya Raman", email: "priya@harbourstrength.example", role: "viewer" },
] as const;

/** `user.list`, as the users adapter asks for it. */
export const USER_LIST = { items: STAFF.map((u) => ({ ...u })), nextCursor: null };
/** `settings.get`: the base currency cards and sums are shown in. */
export const SETTINGS = { baseCurrency: "AUD" };

// --- People -----------------------------------------------------------------------------------
const GIVEN = [
  "Olivia",
  "Noah",
  "Charlotte",
  "Jack",
  "Amelia",
  "William",
  "Isla",
  "Oliver",
  "Mia",
  "Leo",
  "Ava",
  "Henry",
  "Grace",
  "Lucas",
  "Zoe",
  "Thomas",
  "Chloe",
  "James",
  "Ruby",
  "Mason",
  "Aroha",
  "Tane",
  "Mele",
  "Sione",
  "Hannah",
  "Ethan",
  "Priyanka",
  "Arjun",
  "Yuki",
  "Kenji",
  "Sophie",
  "Harvey",
  "Matilda",
  "Archie",
  "Evie",
  "Hudson",
  "Willow",
  "Max",
  "Ivy",
  "Oscar",
];
const FAMILY = [
  "Smith",
  "Nguyen",
  "Williams",
  "Brown",
  "Wilson",
  "Taylor",
  "Johnson",
  "White",
  "Martin",
  "Anderson",
  "Thompson",
  "Walker",
  "Harris",
  "Lee",
  "Ryan",
  "Robinson",
  "Kelly",
  "King",
  "Papadopoulos",
  "Fonoti",
  "Ngata",
  "Chen",
  "Singh",
  "Rossi",
  "O'Brien",
  "Murphy",
  "Campbell",
  "Stewart",
  "Kowalski",
  "Haddad",
  "Tran",
  "Patel",
  "Jones",
  "Clarke",
  "Hughes",
];
const JOBS = [
  "Nurse",
  "Electrician",
  "Teacher",
  "Software engineer",
  "Barista",
  "Physiotherapist",
  "Accountant",
  "Student",
  "Paramedic",
  "Retired",
  null,
  null,
];
const ORGS = [
  "Illawarra Health",
  "Port Kembla Steel",
  "Wollongong Uni",
  "Coast Physio",
  "Harbour Cafe",
  null,
  null,
  null,
];
const TAGS = ["member", "trial", "lapsed", "PT client", "early bird", "corporate", "student"];

export type PersonRow = Partial<PersonListItem> & { id: string };

/** `n` members, sorted by name, with a few long names and missing values among them. */
export function makePeople(n: number, seed = 7): PersonRow[] {
  const r = rng(seed);
  const people: PersonRow[] = [];
  for (let i = 0; i < n; i++) {
    const given = pick(r, GIVEN);
    const family = pick(r, FAMILY);
    const middle = r() < 0.6 ? ` ${"ABCDEFGHJKLMNPRSTW"[Math.floor(r() * 18)]}.` : "";
    const tags = TAGS.filter(() => r() < 0.22);
    const created = new Date(Date.UTC(2023, 0, 1) + Math.floor(r() * 1150) * 86_400_000);
    people.push({
      id: `per_${String(i + 1).padStart(5, "0")}`,
      displayName: `${given}${middle} ${family}`,
      givenName: given,
      familyName: family,
      primaryEmail: r() < 0.93 ? `${given}.${family}${i}@example.com`.toLowerCase() : null,
      primaryPhone: r() < 0.8 ? `+61 4${String(10_000_000 + Math.floor(r() * 89_999_999))}` : null,
      jobTitle: pick(r, JOBS),
      organisationName: pick(r, ORGS),
      location: pick(r, ["Wollongong", "Fairy Meadow", "Thirroul", "Shellharbour", null]),
      timezone: "Australia/Sydney",
      ownerId: pick(r, [...STAFF.map((s) => s.id), null]),
      tags,
      createdAt: created.toISOString(),
      updatedAt: new Date(created.getTime() + Math.floor(r() * 300) * 86_400_000).toISOString(),
    });
  }
  return people.sort((a, b) => String(a.displayName).localeCompare(String(b.displayName)));
}

/** People whose names and words run long: a hyphenated name, a long email, many tags. */
export const LONG_PEOPLE: PersonRow[] = [
  {
    id: "per_long1",
    displayName: "Maria-Fernanda Alejandra Castellanos-Villanueva de la Cruz",
    primaryEmail: "maria-fernanda.castellanos-villanueva.delacruz@illawarrahealth.nsw.gov.example",
    jobTitle: "Clinical nurse consultant, cardiothoracic intensive care (nights and weekends)",
    organisationName: "Illawarra Shoalhaven Local Health District, Wollongong Hospital Campus",
    tags: ["member", "PT client", "early bird", "corporate", "student"],
    updatedAt: "2026-02-27T22:14:00.000Z",
  },
  {
    id: "per_long2",
    displayName: "Wolfeschlegelsteinhausenbergerdorff Hubert Blaine",
    primaryEmail: null,
    jobTitle: null,
    organisationName: null,
    tags: [],
    updatedAt: "2026-03-01T03:00:00.000Z",
  },
  {
    id: "per_long3",
    displayName: "Lee Ng",
    primaryEmail: "lee@example.com",
    jobTitle: "Owner",
    organisationName: "Lee's",
    tags: ["trial"],
    updatedAt: "2026-03-02T08:45:00.000Z",
  },
];

/** A `person.list` answer over `all`, paged by cursor. */
export function personList(all: readonly PersonRow[]) {
  return (input: { cursor?: string; limit?: number }) => pageOf(all, input);
}

// --- Object descriptions (schema.objects) ----------------------------------------------------
/** A field as `schema.objects` describes it, from the parts that matter. */
export function field(
  name: string,
  label: string,
  type: string,
  more: Partial<FieldInfo> = {},
): FieldInfo {
  return {
    name,
    label,
    type,
    fieldType: null,
    enumValues: null,
    multi: false,
    filterable: true,
    sortable: true,
    readOnly: false,
    internal: false,
    required: false,
    track: false,
    extension: null,
    description: null,
    options: null,
    ...more,
  };
}

/** An extension field: its `fieldType` and options. */
export function extField(
  extension: string,
  name: string,
  label: string,
  fieldType: string,
  type: string,
  options: Record<string, unknown> | null = null,
): FieldInfo {
  return field(name, label, type, { fieldType, extension, options });
}

export function objectInfo(
  base: Pick<ObjectInfo, "name" | "label" | "fields"> & Partial<ObjectInfo>,
): ObjectInfo {
  return {
    plural: null,
    icon: null,
    titleField: "title",
    extension: null,
    description: null,
    view: `rec_${base.name.replace(".", "_")}`,
    place: null,
    navigation: "main",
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
    ...base,
  } as ObjectInfo;
}

const STANDARD = [
  field("id", "ID", "id", { internal: true }),
  field("createdAt", "Created", "datetime", { readOnly: true }),
  field("updatedAt", "Updated", "datetime", { readOnly: true }),
];

// --- Deals (a board by stage, with sums) ------------------------------------------------------
export const DEAL_STAGES = [
  { value: "lead", label: "Lead" },
  { value: "qualified", label: "Qualified" },
  { value: "proposal", label: "Proposal sent" },
  { value: "won", label: "Won" },
  { value: "lost", label: "Lost" },
];

export const dealInfo = objectInfo({
  name: "crm.deal",
  label: "Deal",
  plural: "Deals",
  extension: "crm",
  layouts: { board: ["stage", "kind"], calendar: { date: "closeDate", end: null }, gallery: [] },
  fields: [
    extField("crm", "title", "Title", "text", "text"),
    extField("crm", "stage", "Stage", "select", "enum", { choices: DEAL_STAGES }),
    extField("crm", "kind", "Kind", "select", "enum", {
      choices: [
        { value: "corporate", label: "Corporate wellness" },
        { value: "pt", label: "PT package" },
        { value: "membership", label: "Membership" },
      ],
    }),
    extField("crm", "amount", "Amount", "currency", "number"),
    extField("crm", "closeDate", "Close date", "date", "date"),
    extField("crm", "contact", "Contact", "text", "text"),
    field("ownerId", "Owner", "id", { extension: "crm" }),
    ...STANDARD,
  ],
});

const DEAL_NAMES = [
  "Port Kembla Steel: staff wellness",
  "Coast Physio referral deal",
  "10 x PT sessions",
  "Annual membership, family of four",
  "Wollongong Uni rowing squad",
  "Harbour Cafe team challenge",
  "Illawarra Health night-shift classes",
  "Corporate boot camp (12 weeks)",
  "Seniors' strength course",
  "Junior league pre-season conditioning for the under-16s and under-18s squads",
];

export interface FakeRecord {
  id: string;
  title: string | null;
  values: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export function makeDeals(n: number, stages = DEAL_STAGES.map((s) => s.value), seed = 3) {
  const r = rng(seed);
  const deals: FakeRecord[] = [];
  for (let i = 0; i < n; i++) {
    const title = `${pick(r, DEAL_NAMES)}${i >= DEAL_NAMES.length ? ` #${i + 1}` : ""}`;
    deals.push({
      id: `deal_${i + 1}`,
      title,
      values: {
        title,
        stage: pick(r, stages),
        kind: pick(r, ["corporate", "pt", "membership"]),
        amount: Math.round(300 + r() * 24_000),
        closeDate: `2026-03-${String(1 + Math.floor(r() * 28)).padStart(2, "0")}`,
        contact: pick(r, GIVEN),
        ownerId: pick(
          r,
          STAFF.map((s) => s.id),
        ),
      },
      createdAt: "2026-02-01T00:00:00.000Z",
      updatedAt: "2026-02-20T00:00:00.000Z",
    });
  }
  return deals;
}

// --- Classes (a calendar by start, a gallery by photo, a board by status) --------------------
export const classInfo = objectInfo({
  name: "gym.class",
  label: "Class",
  plural: "Classes",
  extension: "gym",
  layouts: { board: ["status"], calendar: { date: "startsAt", end: null }, gallery: ["photo"] },
  fields: [
    extField("gym", "title", "Class", "text", "text"),
    extField("gym", "startsAt", "Starts", "datetime", "datetime"),
    extField("gym", "status", "Status", "select", "enum", {
      choices: [
        { value: "scheduled", label: "Scheduled" },
        { value: "full", label: "Full" },
        { value: "cancelled", label: "Cancelled" },
      ],
    }),
    extField("gym", "coach", "Coach", "text", "text"),
    extField("gym", "room", "Room", "select", "enum", {
      choices: [
        { value: "main", label: "Main floor" },
        { value: "studio", label: "Studio" },
        { value: "outdoor", label: "Outdoor" },
      ],
    }),
    extField("gym", "booked", "Booked", "number", "number"),
    extField("gym", "price", "Drop-in price", "currency", "number"),
    extField("gym", "photo", "Photo", "image", "json"),
    ...STANDARD,
  ],
});

const CLASS_NAMES = [
  "Strength foundations",
  "HIIT 45",
  "Mobility flow",
  "Kettlebell club",
  "Olympic lifting technique",
  "Boxing fitness",
  "Yoga for lifters",
  "Saturday community workout on the beach (bring water, sunscreen and a towel)",
];
const COACHES = ["Sam Okafor", "Mei Tanaka", "Luis Romero", "Hannah Kelly"];

/**
 * Classes through March 2026 (local times; the clock is Monday 2 March), with `busy` extra
 * classes on the 2nd. Photos are media ids as the host stores them, or `photoUrl(i)` URLs.
 */
export function makeClasses({
  perDay = 2,
  busy = 0,
  photos = "media",
  seed = 11,
}: {
  perDay?: number;
  busy?: number;
  photos?: "media" | "urls" | "none";
  seed?: number;
} = {}) {
  const r = rng(seed);
  const classes: FakeRecord[] = [];
  let n = 0;
  const add = (day: number, hour: number, minute = 0) => {
    n++;
    const title = pick(r, CLASS_NAMES);
    const start = new Date(2026, 2, day, hour, minute);
    classes.push({
      id: `cls_${n}`,
      title,
      values: {
        title,
        startsAt: start.toISOString(),
        status: pick(r, ["scheduled", "scheduled", "scheduled", "full", "cancelled"]),
        coach: pick(r, COACHES),
        room: pick(r, ["main", "studio", "outdoor"]),
        booked: Math.floor(r() * 20),
        price: pick(r, [18, 22, 25]),
        photo:
          photos === "none"
            ? null
            : photos === "urls"
              ? photoUrl(n)
              : { mediaId: `med_${n}`, alt: title },
      },
      createdAt: "2026-02-01T00:00:00.000Z",
      updatedAt: "2026-02-01T00:00:00.000Z",
    });
  };
  for (let day = 1; day <= 31; day++) {
    for (let k = 0; k < perDay; k++) add(day, [6, 12, 17, 18, 19][k % 5] ?? 7, k > 4 ? 30 : 0);
  }
  for (let k = 0; k < busy; k++) add(2, 6 + (k % 14), (k * 15) % 60);
  return classes.sort((a, b) => String(a.values.startsAt).localeCompare(String(b.values.startsAt)));
}

/** A photo the workbench serves (the gallery shows only http(s) URLs). */
export function photoUrl(i: number): string {
  const origin = typeof window === "undefined" ? "http://localhost" : window.location.origin;
  return `${origin}/src/fake/photos/class-${((i - 1) % 6) + 1}.svg`;
}

// --- Answers over records ---------------------------------------------------------------------
interface ListInput {
  object?: string;
  filter?: Parameters<typeof matches>[1];
  cursor?: string;
  limit?: number;
}

/** `record.list` over `records`, filtered and paged as the host would. */
export function recordList(records: readonly FakeRecord[]) {
  return (input: ListInput) =>
    pageOf(
      records
        .filter((r) => matches(r.values, input.filter))
        .map((r) => ({ object: input.object ?? "", ...r })),
      input,
    );
}

/** `record.groups` over `records`: a count (and sum) per value of the group field. */
export function recordGroups(records: readonly FakeRecord[]) {
  return (input: { groupBy: string; sumField?: string; filter?: ListInput["filter"] }) => {
    const groups = new Map<string | null, { count: number; sum: number | null }>();
    for (const r of records) {
      if (!matches(r.values, input.filter)) continue;
      const key = (r.values[input.groupBy] as string | null | undefined) ?? null;
      const g = groups.get(key) ?? { count: 0, sum: input.sumField ? 0 : null };
      g.count++;
      if (input.sumField && g.sum !== null) g.sum += Number(r.values[input.sumField] ?? 0);
      groups.set(key, g);
    }
    return { groups: [...groups].map(([value, g]) => ({ value, ...g })), capped: false };
  };
}
