// Every object the release's packs carry says what it is (ADR 1080, U28) and is made by hand only
// as it declares (ADR 1050): its role (with the parent it is part of), then a New button with its
// form's words and the few fields it asks (and the relation a log's form is opened from), or no
// button, with why. A pack that adds an object decides both here, and this table is the one the
// PR that gave every object its role agreed (spec 86, "Every object and the role it gets").
import { objectRole, toManifest } from "@composable-os/sdk";
import { describe, expect, it } from "vitest";
import { getObject } from "../src/fields/index.ts";
import type { ObjectDefinition } from "../src/fields/types.ts";
import { objectInfo } from "../src/operations/record.ts";
import { releasePackExtensions } from "./release-packs.ts";

/**
 * Each object: its role ("<role>", "<role>, partOf <relation>", or "<role>, heldBy <relation>"
 * for a thing a person holds), and "<button words> | <fields
 * asked>" (with "on <relation>:" before the fields of a form opened from a record), or no New
 * button and how its records are made.
 */
const OBJECTS: Record<string, [string, string | { none: string }]> = {
  "bookings.appointment": [
    "scheduled",
    "Book an appointment | person, service, startsAt, coach, room, paidOtherwise, note",
  ],
  "bookings.booking": [
    "log",
    { none: "booked on the desk or by the member, within the class's rules" },
  ],
  "bookings.class": [
    "scheduled",
    "Add a one-off class | classType, startsAt, endsAt, room, coach, places",
  ],
  "bookings.classtype": ["setup", "New class type | name, colour"],
  "bookings.closure": ["setup", "New closure | name, fromDate, untilDate"],
  "bookings.coach": ["setup", "New coach | name, user"],
  "bookings.room": ["setup", "New room | name, places, exclusive"],
  "bookings.series": [
    "setup",
    "New weekly class | classType, weekdays, time, length, firstDate, room, coach, places",
  ],
  "bookings.service": ["setup", "New service | title, length, price"],
  "content.category": ["setup", "New category | name"],
  "content.post": ["library", "New post | title, category"],
  "courses.bundle": ["sold", "New bundle | title, price"],
  "courses.course": ["sold", "New course | title, price"],
  "courses.enrolment": ["log", "Give a course | on holder: course, bundle, until, reason"],
  "courses.plan": ["sold", "New subscription plan | title, price"],
  "courses.progress": ["log", { none: "the host keeps it as a student watches" }],
  "courses.theme": ["setup", "New theme | name"],
  "deals.deal": ["work", "New deal | name, organisation, value, pipeline, expectedClose, owner"],
  "deals.participant": [
    "log, partOf deal",
    { none: "added from a deal's People, never from a list" },
  ],
  "deals.pipeline": ["setup", "New pipeline | name"],
  "deals.stage": ["setup", "New stage | name, pipeline, type, position"],
  "equipment.fault": [
    "work",
    { none: "reported with the reportFault tool, which takes the item out of service" },
  ],
  "equipment.item": ["library", "Add equipment | name, category, place, tag"],
  "forms.form": ["library", "New form | title, kind"],
  "forms.submission": [
    "work",
    { none: "made by answering the form, or by the enter tool for a paper one" },
  ],
  "jobs.assignment": [
    "log",
    { none: "a crew member put on a visit with assignCrew, never from a list" },
  ],
  "jobs.job": [
    "work",
    {
      none: "taken with the enquire tool, which opens it at its pipeline's first stage and makes its site",
    },
  ],
  "jobs.line": [
    "log",
    { none: "recorded with addLine or addMaterial: only the tools write its words and numbers" },
  ],
  "jobs.pipeline": ["setup", "New pipeline | name"],
  "jobs.rate": ["setup", "New rate | name, perHour"],
  "jobs.site": ["library", "New site | name, customer, line1, suburb, region, postcode"],
  "jobs.stage": ["setup", "New stage | name, pipeline, type, position"],
  "jobs.variation": ["work", { none: "proposed with proposeVariation and decided by the office" }],
  "jobs.visit": ["work", { none: "booked with bookVisit, which checks its times and its crew" }],
  "jobs.visittype": ["setup", "New visit type | name, defaultMinutes"],
  "knowledge.helppage": ["library", "New help page | title, topic"],
  "knowledge.helptopic": ["setup", "New help topic | name"],
  "knowledge.procedure": ["library", "New procedure | title, section"],
  "knowledge.section": ["setup", "New section | name"],
  "leads.lead": ["work", "New lead | name, person, organisation, source, owner, notes"],
  "memberships.membership": ["log, heldBy person", { none: "made by buying a plan" }],
  "memberships.pass": [
    "log, heldBy person",
    { none: "made by buying a pass type, or Give a pass on a person's holdings" },
  ],
  "memberships.passtype": ["sold", "New pass type | title, price, uses, validDays"],
  "memberships.plan": ["sold", "New membership plan | title, price, per, uses"],
  "offers.code": ["log, partOf discount", { none: "made with Generate codes on a discount" }],
  "offers.discount": ["library", "New discount | name, kind, percent, amount"],
  "programs.assignment": ["log", { none: "made by assigning a program from the builder" }],
  "programs.exercise": ["library", "New exercise | name, measure"],
  "programs.log": ["log", { none: "logged by the person training, set by set" }],
  "programs.program": ["library", "New program | title, kind, layout"],
  "programs.session": ["log", { none: "made by assigning a program" }],
  "rostering.duty": ["setup", "New duty | name, lengthMinutes, colour"],
  "rostering.dutyseries": [
    "setup",
    "New weekly duty | duty, weekdays, time, length, firstDate, staff",
  ],
  "rostering.shift": ["work", "Add a shift | duty, startsAt, endsAt, staff"],
  "shop.delivery": ["setup", "New delivery option | name, kind, price"],
  "shop.item": ["sold", "New item | name, category, whereSold"],
  "shop.shipment": ["work", { none: "made by the host when an order is paid" }],
  "shop.variant": ["sold, partOf item", "New variant | item, name, price"],
  "ticketing.event": ["sold", "New event | name, startsAt, endsAt, venue"],
  "ticketing.ticket": ["log", "Add a guest | on event: tickettype, holder"],
  "ticketing.tickettype": ["sold, partOf event", "New ticket type | event, name, price, places"],
};

function actual(): Record<string, [string, string | null]> {
  const found: Record<string, [string, string | null]> = {};
  for (const extension of releasePackExtensions) {
    const manifest = toManifest(extension);
    for (const [name, object] of Object.entries(manifest.objects)) {
      const role = object.partOf
        ? `${objectRole(object)}, partOf ${object.partOf}`
        : object.heldBy
          ? `${objectRole(object)}, heldBy ${object.heldBy}`
          : objectRole(object);
      const form = object.byHand;
      found[`${manifest.id}.${name}`] = [
        object.role ? role : "(none)",
        form
          ? `${form.label} | ${form.on ? `on ${form.on}: ` : ""}${form.fields.join(", ")}`
          : null,
      ];
    }
  }
  return found;
}

describe("object roles and making a record by hand (ADRs 1080 and 1050)", () => {
  it("gives every pack object its role, and a designed form or no New button", () => {
    const expected = Object.fromEntries(
      Object.entries(OBJECTS).map(([k, [role, form]]) => [
        k,
        [role, typeof form === "string" ? form : null],
      ]),
    );
    expect(actual()).toEqual(expected);
  });

  it("counts each role as the spec's table does", () => {
    const counts: Record<string, number> = {};
    for (const [role] of Object.values(OBJECTS)) {
      const key = role.split(",")[0] as string;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    // Spec 86's table (51 objects) plus Jobs' ten: a job, a visit and a variation are work, a
    // site is a library, its pipelines, stages, visit types and rates are set-up, and a crew
    // place and a job line are logs. Classes and appointments are scheduled (amended
    // 2026-12-02); a membership and a pass are logs a person holds.
    expect(counts).toEqual({ sold: 9, scheduled: 2, work: 9, library: 9, setup: 19, log: 13 });
    const held = Object.entries(OBJECTS)
      .filter(([, [role]]) => role.includes("heldBy"))
      .map(([name]) => name);
    expect(held).toEqual(["memberships.membership", "memberships.pass"]);
  });

  it("gives no log a place or a New button it is not opened from", () => {
    for (const extension of releasePackExtensions) {
      const manifest = toManifest(extension);
      for (const [name, object] of Object.entries(manifest.objects)) {
        if (object.role !== "log") continue;
        expect(object.place, `${manifest.id}.${name}`).toBeUndefined();
        if (object.byHand) expect(object.byHand.on, `${manifest.id}.${name}`).toBeDefined();
      }
    }
  });

  it("declares the core objects' forms the same way", () => {
    expect(objectInfo(getObject("person") as ObjectDefinition).byHand?.label).toBe("New person");
    expect(objectInfo(getObject("organisation") as ObjectDefinition).byHand?.fields).toEqual([
      "name",
      "domains",
      "industry",
    ]);
    expect(objectInfo(getObject("task") as ObjectDefinition).byHand?.label).toBe("New task");
  });
});
