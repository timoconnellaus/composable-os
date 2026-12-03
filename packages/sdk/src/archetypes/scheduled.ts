// The scheduled archetype (stage 89 step 4, ADR 1140): a booked time staff work, as a class, an
// appointment or a job's visit is. It gives the record its title, start, end and time zone, the
// calendar they draw, and a state whose own state is `cancelled`, the one every kind shares: an
// object adds its first state, the states its kind has (scheduled and done; booked, attended and
// no-show; on the way and on site) with `states.add`, and the moves between them. With `type`, the
// kind it is of (a class type, a service, a visit type). Its staff are one of two forms the host
// already has (ADR 0621):
//
// - `staff: { one: "<object>" }`: one person on the record itself (a class's coach), a relation to
//   that object, the record `staffed` with them;
// - `staff: { crew: "<child>" }`: a crew, each place a child object `<pack>.<child>` the archetype
//   gives alongside: a shift whose times and kind the host copies from the record (`timesFrom`, ADR
//   0751) and which is cancelled with it (`states.follows`, ADR 0507), so a record moved by any
//   path moves its crew, and a move that puts anyone in two places at once is refused whole.
//
// With `room`, the record `occupies` it while it is on (ADR 0765), when the room takes one booking
// at a time. And one view a pack may take: the week's calendar.
//
// The archetype words once only what it words at all (ADR 1140, amended): the kind and the staff
// are left unlabelled (a "Class type", a "Service"; a "Coach"), and the object gives each its label;
// the states a shift and a room are live in are the object's, as its states are. A guard the
// archetype leaves out (`required` on the zone, `personApproves`) is the object's to add.
//
//   const scheduled = archetypes.scheduled({ object: "jobs.visit", type: "jobs.visittype",
//     staff: { crew: "assignment" }, fields: { type: "visitType" } });
//   const crew = adoptAlongside(scheduled, { objects: { assignment: { label: "Crew place", … } } });
//   objects: { ...crew.objects, visit: adopt(scheduled, { label: "Visit", … }) }
import type { StaffedSpec } from "../staffed.ts";
import { type ArchetypeObject, defineArchetype } from "./adopt.ts";

export interface ScheduledOptions {
  /** The scheduled object's full name, `<pack>.<object>`: its calendar's, and a crew place's. */
  object: string;
  /** The kind it is of: the object its `type` relates to (`bookings.classtype`). */
  type?: string;
  /**
   * Who works it: one person, a relation to `one` (`bookings.staffmember`), or a crew, each place
   * a record of the child object `crew` (`assignment`) of this pack.
   */
  staff?: { one: string } | { crew: string };
  /** What it takes while it is on: the object its `room` relates to (`bookings.room`). */
  room?: string;
}

/** A crew place counts (on the roster, for the time claim) while it is booked. */
const PLACE_LIVE = ["booked"];

const split = (object: string) => {
  const dot = object.indexOf(".");
  if (dot < 1) throw new Error(`scheduled: \`object\` is "<pack>.<object>", not "${object}"`);
  return { name: object.slice(dot + 1) };
};

export const scheduled = defineArchetype({
  name: "scheduled",
  parts: ["title", "starts", "ends", "zone", "state", "type", "staff", "room"],
  optional: ["type", "staff", "room"],
  build: (o: ScheduledOptions, field) => {
    split(o.object);
    const one = o.staff && "one" in o.staff ? o.staff.one : undefined;
    if (o.staff && "crew" in o.staff && !o.type) {
      throw new Error("scheduled: a crew's places are shifts of a kind: give `type`");
    }
    const object: ArchetypeObject = {
      titleField: field("title"),
      // What its records are about in time: its list's calendar (ADR 1051).
      calendar: { date: field("starts"), end: field("ends") },
      fields: {
        [field("title")]: { type: "text", label: "Title" },
        ...(o.type ? { [field("type")]: { type: "relation", to: o.type, required: true } } : {}),
        [field("starts")]: { type: "datetime", label: "Starts", required: true },
        [field("ends")]: { type: "datetime", label: "Ends", required: true },
        [field("zone")]: { type: "timezone", label: "Time zone" },
        ...(o.room ? { [field("room")]: { type: "relation", label: "Room", to: o.room } } : {}),
        ...(one ? { [field("staff")]: { type: "relation", to: one } } : {}),
        [field("state")]: {
          type: "select",
          label: "State",
          track: "timeline",
          options: [{ value: "cancelled", label: "Cancelled" }],
        },
      },
      states: { field: field("state"), moves: [] },
      indexes: [[field("starts")], [field("state"), field("starts")]],
    };
    // A shift its person works (ADR 0621): one staff account is never on two at once.
    if (one && o.type) {
      object.staffed = {
        who: { field: field("staff") },
        starts: field("starts"),
        ends: field("ends"),
        zone: field("zone"),
        kind: field("type"),
      };
    }
    // Its room while it is on, when the room takes one booking at a time (ADR 0765).
    if (o.room) {
      object.occupies = {
        thing: field("room"),
        starts: field("starts"),
        ends: field("ends"),
        only: "exclusive",
      };
    }
    return object;
  },
  alongside: (o: ScheduledOptions, field) => {
    const { name: link } = split(o.object);
    const crew = o.staff && "crew" in o.staff ? o.staff.crew : undefined;
    const staffed: StaffedSpec = {
      who: { field: "staff" },
      starts: field("starts"),
      ends: field("ends"),
      zone: field("zone"),
      kind: field("type"),
      live: PLACE_LIVE,
      timesFrom: link,
    };
    return {
      ...(crew && o.type
        ? {
            objects: {
              // One person's place on the record: a shift at its time, its times and kind the
              // record's, copied by the host and never written by anyone else (ADR 0751).
              [crew]: {
                titleField: "title",
                navigation: "none",
                fields: {
                  title: { type: "text", label: "Title" },
                  [link]: { type: "relation", to: o.object, required: true },
                  staff: { type: "user", required: true },
                  [field("type")]: { type: "relation", to: o.type, readOnly: true },
                  [field("starts")]: { type: "datetime", label: "Starts", readOnly: true },
                  [field("ends")]: { type: "datetime", label: "Ends", readOnly: true },
                  [field("zone")]: { type: "timezone", label: "Time zone", readOnly: true },
                  state: {
                    type: "select",
                    label: "State",
                    default: "booked",
                    options: [
                      { value: "booked", label: "Booked", color: "blue" },
                      { value: "cancelled", label: "Cancelled", color: "gray" },
                    ],
                  },
                },
                indexes: [[link], ["staff", field("starts")], ["state", field("starts")]],
                // One place a person on a record.
                unique: [{ fields: [link, "staff"], states: PLACE_LIVE }],
                states: {
                  field: "state",
                  initial: "booked",
                  // Taken off the record: the host's alone, which an object may narrow to the
                  // tools that do it (Jobs' removeCrew).
                  moves: [{ from: "booked", to: "cancelled", by: ["host"], final: true }],
                  // Cancelled with its record (ADR 0507).
                  follows: { relation: link, when: { cancelled: "cancelled" }, from: PLACE_LIVE },
                },
                staffed,
              },
            },
          }
        : {}),
      views: {
        // The week's calendar of the records.
        week: {
          type: "calendar",
          object: o.object,
          dateField: field("starts"),
          mode: "week",
        },
      },
    };
  },
});
