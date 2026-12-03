// The held archetype (stage 89 step 3, ADR 1140): something a person holds for a period, as a
// membership, a pass or a course enrolment is. It gives the record its holder (a person), what is
// held (`of`), from and until, and a status whose own state is active, the record's first; an
// object adds the states and moves its kind has (a membership's trial and pause, a pass's void, an
// enrolment's end) with `states.add`. With it, in the pack, the "Who holds it" record tab a pack
// may take on what is held. The person page's "What they hold" is core's, drawn once for every
// held object through the mark (`archetype.name === "held"`), not a tab per pack.
//
// The archetype words once only what it words at all: the holder, what is held and the end are
// left unlabelled (a "Member", a "Student"; "Until", "Expires"), and the object gives each its
// label, description and readOnly (a record the host grants is read only); anything the archetype
// set is refused by name (amended 2026-12-03).
//
//   const held = archetypes.held({ object: "memberships.pass", of: "memberships.passtype",
//     fields: { holder: "person", of: "passtype" } });
//   const tabs = adoptAlongside(held, { recordTabs: { holders: { key: "passtypeHolders" } } });
//   objects: { pass: adopt(held, { label: "Pass", fields: { person: { label: "Member" }, … } }) }
import { defineArchetype } from "./adopt.ts";

export interface HeldOptions {
  /** The held object's full name, `<pack>.<object>`: what "Who holds it" lists. */
  object: string;
  /** What is held: the object the record is of (`memberships.plan`, `courses.course`). */
  of: string;
}

export const held = defineArchetype({
  name: "held",
  parts: ["holder", "of", "from", "until", "status"],
  build: (o: HeldOptions, field) => ({
    fields: {
      [field("holder")]: { type: "relation", to: "person" },
      [field("of")]: { type: "relation", to: o.of },
      [field("from")]: { type: "datetime", label: "From" },
      [field("until")]: { type: "datetime" },
      [field("status")]: {
        type: "select",
        label: "Status",
        track: "timeline",
        options: [{ value: "active", label: "Active" }],
      },
    },
    states: { field: field("status"), initial: "active", moves: [] },
    // The record is on its holder's timeline.
    timelineLinks: [field("holder")],
    // A person's holdings, and who holds a thing.
    indexes: [[field("holder")], [field("of")]],
  }),
  alongside: (o: HeldOptions, field) => ({
    recordTabs: {
      holders: {
        label: "Who holds it",
        on: o.of,
        tab: "holders",
        view: {
          type: "table",
          object: o.object,
          relation: field("of"),
          columns: [field("holder"), field("status"), field("from"), field("until")],
          sort: { field: field("from"), direction: "desc" },
        },
      },
    },
  }),
});
