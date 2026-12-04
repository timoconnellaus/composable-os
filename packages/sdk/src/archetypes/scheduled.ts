// The scheduled archetype (stage 89 step 4, ADR 1140): a booked time staff work, as a class, an
// appointment or a visit is. It gives the record its title, start, end, time zone and kind (a
// class type, a visit type), the calendar it is laid out on, and its staff in one of the two forms
// the host already has (ADRs 0621, 0751):
//
// - `staff: { one: "<relation>" }`: one person on the record itself (a class's coach), its
//   `staffed` shift wired to the record's times and kind;
// - `staff: { crew: "<child object>" }`: a crew, each place a child record (a visit's crew place)
//   that the archetype gives with the pack (`adoptAlongside`): a shift whose times and kind are
//   the record's, copied by the host (`timesFrom`), cancelled with it (`states.follows`), one
//   place a person. The host refuses anyone on two overlapping shifts, so a crew member is never
//   booked in two places at once, with no rule of the pack's own.
//
// `room` names the record's room relation: it `occupies` the room while it is on (ADR 0765).
//
// The record's state: a new object takes the archetype's (scheduled, done, cancelled, with why it
// was cancelled, and the moves between them), and may add states and moves. An object already
// holding data gives a states map instead (`states: { booked: "scheduled", pending: "scheduled",
// attended: "done", no_show: "done", cancelled: "cancelled", … }`, every one of its own states to
// the archetype's it plays, several sharing one): it keeps its own state field and machine (who
// may cancel, and when, differ by domain), the map says which of its states is which, and the
// mark carries it, so a
// feature written against the archetype reads a cancelled appointment and a cancelled visit alike.
// Its `staffed` and `occupies` then name their live states themselves.
//
//   const scheduled = archetypes.scheduled({ object: "jobs.visit",
//     type: { to: "jobs.visittype", label: "Visit type" }, staff: { crew: "assignment" } });
//   const crew = adoptAlongside(scheduled, { objects: { assignment: { label: "Crew place", … } } });
//   objects: { ...crew.objects, visit: adopt(scheduled, { label: "Visit", … }) }
import type { FieldSpec } from "../contract.ts";
import type { StaffedSpec } from "../staffed.ts";
import { type ArchetypeObject, defineArchetype } from "./adopt.ts";

export interface ScheduledOptions {
  /** The scheduled object's full name, `<pack>.<object>`: what a crew place relates to. */
  object: string;
  /**
   * Its kind, which a shift needs: the set-up object it is of, as its full name
   * (`"bookings.classtype"`) or with the field's label (`{ to: "jobs.visittype", label: "Visit
   * type" }`); left without a label, the field is "Type".
   */
  type: string | { to: string; label?: string };
  /**
   * Who works it: `one`, the record's own field naming its person (a relation to a staff profile
   * holding an account, or a user field); or `crew`, the name in the pack of the child object
   * whose records are its crew's places, with `tools`, the pack's tools that take a person off
   * (left out, only the host does, as it does when the record is cancelled).
   */
  staff: { one: string } | { crew: string; tools?: readonly string[] };
  /** The record's relation to the room it takes while it is on, when it takes one. */
  room?: string;
  /** Its time zone must be filled (a class always has one); left out, the organisation's. */
  zoneRequired?: boolean;
  /** Its times, kind and crew are a person's to change (ADR 0626): an AI's change waits for one. */
  personApproves?: boolean;
  /** What a crew place calls the record ("visit"); left out, the object's own name. */
  noun?: string;
}

const STATES = ["scheduled", "done", "cancelled"] as const;
type State = (typeof STATES)[number];

const STATE_OPTIONS = [
  { value: "scheduled", label: "Scheduled" },
  { value: "done", label: "Done" },
  { value: "cancelled", label: "Cancelled" },
];

/** A crew place's own states: on the visit, or taken off it (or cancelled with it). */
const PLACE_OPTIONS = [
  { value: "booked", label: "Booked", color: "blue" },
  { value: "cancelled", label: "Cancelled", color: "gray" },
];

const localName = (object: string) => {
  const dot = object.indexOf(".");
  if (dot < 1) throw new Error(`scheduled: \`object\` is "<pack>.<object>", not "${object}"`);
  return object.slice(dot + 1);
};

/** The options with the kind resolved to its object and label. */
type Resolved = Omit<ScheduledOptions, "type"> & { type: { to: string; label: string } };

const approves = (o: Resolved) => (o.personApproves ? { personApproves: true } : {});

const base = defineArchetype<
  "title" | "starts" | "ends" | "zone" | "type" | "state" | "cancelledReason" | "staff" | "room",
  Resolved,
  State
>({
  name: "scheduled",
  parts: ["title", "starts", "ends", "zone", "type", "state", "cancelledReason", "staff", "room"],
  // Played by the object's own fields: its person and room (named by `staff.one` and `room`), and,
  // with a states map, its own state field.
  optional: ["state", "cancelledReason", "staff", "room"],
  states: STATES,
  build: (o, field, own) => {
    // With a states map the object names its live states itself (they differ by domain).
    const live = ["scheduled", "done"];
    const fields: Record<string, FieldSpec> = {
      [field("title")]: { type: "text", label: "Title" },
      [field("type")]: {
        type: "relation",
        label: o.type.label,
        to: o.type.to,
        required: true,
        ...approves(o),
      },
      [field("starts")]: { type: "datetime", label: "Starts", required: true, ...approves(o) },
      [field("ends")]: { type: "datetime", label: "Ends", required: true, ...approves(o) },
      [field("zone")]: {
        type: "timezone",
        label: "Time zone",
        ...(o.zoneRequired ? { required: true } : {}),
      },
    };
    if (!own) {
      fields[field("state")] = {
        type: "select",
        label: "State",
        track: "timeline",
        options: [...STATE_OPTIONS],
      };
      fields[field("cancelledReason")] = { type: "longText", label: "Why it was cancelled" };
    }
    const object: ArchetypeObject = {
      titleField: field("title"),
      // What its records are about in time: its list's calendar (ADR 1051).
      calendar: { date: field("starts"), end: field("ends") },
      fields,
      ...(own
        ? {}
        : {
            states: {
              field: field("state"),
              initial: "scheduled",
              moves: [
                { from: "scheduled", to: "done", by: ["staff", "host"], final: true },
                { from: "scheduled", to: "cancelled", by: ["staff", "host"], final: true },
              ],
            },
            indexes: [[field("starts")], [field("state"), field("starts")]],
          }),
    };
    if ("one" in o.staff) {
      // The record is its person's shift (ADR 0621): one account is never on two at once.
      object.staffed = {
        who: { field: field("staff") },
        starts: field("starts"),
        ends: field("ends"),
        zone: field("zone"),
        kind: field("type"),
        ...(own ? {} : { live }),
      } as StaffedSpec;
    }
    if (o.room) {
      // It takes its room while it is on (ADR 0765): a second record there at once is refused.
      object.occupies = {
        thing: field("room"),
        starts: field("starts"),
        ends: field("ends"),
        ...(own ? {} : { live }),
      } as NonNullable<ArchetypeObject["occupies"]>;
    }
    return object;
  },
  alongside: (o, field, own) => {
    const record = localName(o.object);
    const views = {
      // The week's calendar of its records, opening on today.
      week: {
        type: "calendar" as const,
        object: o.object,
        dateField: field("starts"),
        mode: "week" as const,
      },
    };
    if (!("crew" in o.staff)) return { views };
    const noun = o.noun ?? record;
    const readOnly = { readOnly: true, ...approves(o) };
    // A crew member's place on the record: a shift at its time (`timesFrom`, ADR 0751), which the
    // host copies under the record's own field names, cancelled with it (ADR 0507).
    const place: ArchetypeObject = {
      // Its words, so the pack takes it whole; another word is the glossary's (ADR 1140).
      label: "Crew place",
      plural: "Crew places",
      navigation: "none",
      titleField: "title",
      titleDefault: { from: [record], suffix: "crew" },
      fields: {
        title: { type: "text", label: "Title" },
        [record]: {
          type: "relation",
          label: noun.charAt(0).toUpperCase() + noun.slice(1),
          to: o.object,
          required: true,
          ...approves(o),
        },
        staff: { type: "user", label: "Who", required: true, ...approves(o) },
        [field("type")]: { type: "relation", label: o.type.label, to: o.type.to, readOnly: true },
        [field("starts")]: { type: "datetime", label: "Starts", ...readOnly },
        [field("ends")]: { type: "datetime", label: "Ends", ...readOnly },
        [field("zone")]: { type: "timezone", label: "Time zone", readOnly: true },
        state: {
          type: "select",
          label: "State",
          default: "booked",
          ...approves(o),
          options: [...PLACE_OPTIONS],
        },
      },
      indexes: [[record], ["staff", field("starts")], ["state", field("starts")]],
      // One place a person on a record.
      unique: [{ fields: [record, "staff"], states: ["booked"] }],
      states: {
        field: "state",
        initial: "booked",
        // Taken off by the host (cancelled with the record) and the pack's own tools.
        moves: [
          {
            from: "booked",
            to: "cancelled",
            by: ["host"],
            ...(o.staff.tools?.length ? { tools: [...o.staff.tools] } : {}),
            final: true,
          },
        ],
        follows: {
          relation: record,
          // Every one of the record's states that plays cancelled cancels its crew.
          when: Object.fromEntries((own?.cancelled ?? ["cancelled"]).map((s) => [s, "cancelled"])),
          from: ["booked"],
        },
      },
      staffed: {
        who: { field: "staff" },
        starts: field("starts"),
        ends: field("ends"),
        zone: field("zone"),
        kind: field("type"),
        live: ["booked"],
        timesFrom: record,
      },
    };
    return { objects: { [o.staff.crew]: place }, views };
  },
});

/** The scheduled archetype: see the head of this file. */
export function scheduled(
  options: ScheduledOptions & {
    fields?: Partial<
      Record<"title" | "starts" | "ends" | "zone" | "type" | "state" | "cancelledReason", string>
    >;
    /** Every one of the object's own states → the archetype's it plays (`booked: "scheduled"`). */
    states?: Readonly<Record<string, State>>;
  },
) {
  localName(options.object);
  const given = options.type as ScheduledOptions["type"] | undefined;
  const kind = typeof given === "string" ? { to: given } : given;
  if (!kind || typeof kind.to !== "string" || kind.to.indexOf(".") < 1) {
    throw new Error(
      'scheduled: `type` names the record\'s kind, a shift needs one: "<pack>.<object>" or { to: "<pack>.<object>", label? }',
    );
  }
  const named = options.fields ?? {};
  for (const part of ["staff", "room"]) {
    if (Object.hasOwn(named, part)) {
      throw new Error(`scheduled: the ${part} is named by its option, not the field map`);
    }
  }
  return base({
    ...options,
    type: { to: kind.to, label: kind.label ?? "Type" },
    fields: {
      ...named,
      ...("one" in options.staff ? { staff: options.staff.one } : {}),
      ...(options.room ? { room: options.room } : {}),
      ...(options.states ? { state: named.state ?? "state" } : {}),
    },
  });
}
