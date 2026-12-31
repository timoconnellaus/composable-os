// Every object the release's packs carry is made by hand only as it declares (ADR 1050): a New
// button with its form's words and the few fields it asks, or no button, with why. A pack that
// adds an object decides here, and the table in the PR that changed the default is this one.
import { toManifest } from "@composable-os/sdk";
import { describe, expect, it } from "vitest";
import { getObject } from "../src/fields/index.ts";
import type { ObjectDefinition } from "../src/fields/types.ts";
import { objectInfo } from "../src/operations/record.ts";
import { releasePackExtensions } from "./release-packs.ts";

/** Each object: "<button words> | <fields asked>", or no New button and how its records are made. */
const MADE_BY_HAND: Record<string, string | { none: string }> = {
  "community.group": "New group | name, lead, people, posts, chat",
  "community.member": { none: "added on the group's own page (People in it), or by a booking" },
  "community.message": { none: "sent in a group's chat, or by the business with its tool" },
  "community.messagelike": { none: "pressed by whoever likes the message" },
  "community.chatmark": {
    none: "kept by the host's tools: how far someone read, and their alerts",
  },
  "community.post": { none: "posted in the app, or by the business with its tool" },
  "community.comment": { none: "written under a post, by whoever wrote it" },
  "community.like": { none: "pressed by whoever likes the post" },
  "community.report": { none: "sent by whoever reports a post" },
  "community.block": { none: "made by whoever blocks someone" },
  "community.challenge": { none: "set up on the Challenges screen (saveChallenge)" },
  "community.entry": {
    none: "made by joining, or by the business adding someone (addToChallenge)",
  },
  "community.log": { none: "logged by whoever is in it, or a count put right (putCountRight)" },
  "community.profile": { none: "kept by the host's tools: rules read, and a pause" },
  "bookings.appointment":
    "Book an appointment | person, service, startsAt, staffMember, room, paidOtherwise, note",
  "bookings.ask": { none: "asked by the member on the class, answered on Today" },
  "bookings.booking": { none: "booked on the desk or by the member, within the class's rules" },
  "bookings.class":
    "Add a one-off class | classType, startsAt, endsAt, location, room, staffMember, places",
  "bookings.classtype": "New class type | name, colour",
  "bookings.classcoach": { none: "added on the class's card on the timetable (classCoachAdd)" },
  "bookings.closure": "New closure | name, fromDate, untilDate, locations, membersReason",
  "bookings.staffmember": "New {term:staffmember} | name, user",
  "bookings.makeup": { none: "given by a cancel in time, or by staff with a reason (makeUpGive)" },
  "bookings.term": "New term | name, from, until",
  "bookings.repeat": { none: "set from a class: by the member, or the desk on its page" },
  "bookings.room": "New room | name, location, places, exclusive, hours",
  "bookings.clientcoach": {
    none: "set on a person's page or by answering what they asked (stage 174)",
  },
  "bookings.coachask": { none: "asked by the member, answered on Today" },
  "bookings.freesession": { none: "given when the business cancels one to one late" },
  "bookings.review": { none: "worked out each morning from the service's regular review" },
  "bookings.weeklytime": { none: "held by a coach from the last one to one (coachHoldWeekly)" },
  "bookings.weeklymiss": { none: "written for a week that could not be booked" },
  "bookings.gear": { none: "set up on House rules and gear (gearSave), with its price" },
  "bookings.houserule": { none: "written on House rules and gear (houseRulesSave)" },
  "bookings.series":
    "New weekly class | classType, weekdays, time, length, firstDate, location, room, staffMember, places",
  "bookings.service": "New service | title, length, price",
  "bookings.serviceextra": { none: "set with its service in One to one set-up (oneToOneSave)" },
  "bookings.roomblock": { none: "kept from the Rooms day (roomBlock), which asks about bookings" },
  "bookings.roombooking": { none: "booked by the member, or on the Rooms day (roomFor)" },
  "bookings.roomlength": { none: "set with its room in Rooms set-up (roomSave)" },
  "bookings.roomprice": { none: "set with its room in Rooms set-up (roomSave)" },
  "bookings.servicelength": { none: "set with its service in One to one set-up (oneToOneSave)" },
  "bookings.stopped": { none: "written when staff press Done on Today (stoppedDone)" },
  "bookings.stream": "New stream | name, colour, icon",
  "bookings.label": "New label | name",
  "bookings.placebell": { none: "turned on and off by the member, on a full class" },
  "content.category": "New category | name",
  "content.post": "New post | title, category",
  "courses.bundle": "New bundle | title, price",
  "courses.course": "New course | title, price",
  "courses.enrolment": "Give a course | holder, course, bundle, until, reason",
  "courses.plan": "New subscription plan | title, price",
  "courses.progress": { none: "the host keeps it as a student watches" },
  "courses.review": { none: "written by a member who has the course" },
  "courses.theme": "New theme | name",
  "deals.deal": "New deal | name, organisation, value, pipeline, expectedClose, owner",
  "deals.pipeline": "New pipeline | name",
  "deals.stage": "New stage | name, pipeline, type, position",
  "equipment.fault": {
    none: "reported with the reportFault tool, which takes the item out of service",
  },
  "equipment.item": "Add equipment | name, category, location, tag",
  "equipment.maintenance": "New maintenance | item, title, kind, startsAt, dueBy, assignee",
  "equipment.plan": "New service plan | item, title, kind, unit, every, firstDate, time, assignee",
  "feedback.comment": { none: "left on a screen in review mode" },
  "feedback.reply": { none: "written under a comment in review mode" },
  "forms.form": "New form | title, kind",
  "forms.submission": { none: "made by answering the form, or by the enter tool for a paper one" },
  "jobs.assignment": { none: "a crew member put on a visit with assignCrew, never from a list" },
  "jobs.crewmember": "Add to a crew | crew, staff, lead",
  "jobs.crewteam": "New crew | name",
  "jobs.job": {
    none: "taken with the enquire tool, which opens it at its pipeline's first stage and makes its site",
  },
  "jobs.labourtime": { none: "made by draftLabour, one for each time entry on a labour line" },
  "jobs.line": {
    none: "recorded with addLine or addMaterial: only the tools write its words and numbers",
  },
  "jobs.order": { none: "made by enquire with its job, when another business ordered the work" },
  "jobs.pipeline": "New pipeline | name",
  "jobs.price": "New fixed price | name, visitType, amount",
  "jobs.rate": "New rate | name, perHour",
  "jobs.service": { none: "noted each morning by servicesDue for work that is due again" },
  "jobs.site": "New site | name, customer, line1, suburb, region, postcode",
  "jobs.stage": "New stage | name, pipeline, type, position",
  "jobs.variation": { none: "proposed with proposeVariation and decided by the office" },
  "jobs.visit": { none: "booked with bookVisit, which checks its times and its crew" },
  "jobs.visittype": "New visit type | name, defaultMinutes",
  "knowledge.helppage": "New help page | title, topic",
  "knowledge.helptopic": "New help topic | name",
  "knowledge.procedure": "New procedure | title, section",
  "knowledge.section": "New section | name",
  "leads.lead": "New lead | name, person, organisation, source, owner, notes",
  "memberships.fee": { none: "saved with its plan (savePlan)" },
  "levels.done": { none: "ticked for a person (tickSkill), or by itself after some classes" },
  "levels.grading": { none: "made on its event's page (the setGrading tool)" },
  "levels.invitation": { none: "made by inviting somebody to a grading (the invite tool)" },
  "levels.result": { none: "made by passing somebody, or not yet (the grade tool)" },
  "levels.level": { none: "saved with its set (the save tool), which keeps the order" },
  "levels.set": { none: "set up whole on its own page (the save tool), from a few to start with" },
  "levels.skill": { none: "saved with its set (the save tool)" },
  "levels.standing": { none: "made by moving a person up (the move tool)" },
  "memberships.membership": { none: "made by buying a plan" },
  "memberships.pass": { none: "made by buying a pass type, or Give a pass on a person's holdings" },
  "memberships.passtype": "New pass type | title, price, uses, validDays",
  "memberships.pausereason": "New reason | name, longest, unit, free, proof",
  "memberships.plan": { none: "made in the plan editor (savePlan), with its prices" },
  "memberships.price": {
    none: "saved with its plan (savePlan), or from a plan made before prices",
  },
  "pipelines.card": {
    none: "added with New enquiry (the cardAdd tool), which looks for the person on file first",
  },
  "pipelines.move": { none: "saved in Pipeline settings with moveSave, which checks its signals" },
  "pipelines.pipeline": { none: "saved whole with its steps in Pipeline settings (pipelineSave)" },
  "pipelines.source": { none: "saved in Pipeline settings with sourceSave" },
  "pipelines.step": { none: "saved with its pipeline (pipelineSave), which keeps the order" },
  "pipelines.template": { none: "made by a product's setup, to start a pipeline from" },
  "offers.code": { none: "made with Generate codes on a discount" },
  "offers.discount": { none: "made in the offer editor (saveOffer), with who it is for" },
  "programs.assignment": { none: "made by assigning a program from the builder" },
  "programs.bodynumber": "New number | name, unit, used",
  "programs.client": { none: "added on the Clients screen, with its people" },
  "programs.exercise": "New exercise | name, type, measure",
  "programs.goal": { none: "a member's own weekly goal, picked in the phone app" },
  "programs.keydate": { none: "kept for a person on the Online screen, or by the member" },
  "programs.libraryitem": "New block | name, kind, content",
  "programs.log": { none: "logged by the person training, set by set" },
  "programs.move": { none: "written by the host when a person's level changes" },
  "programs.phase": "New phase | name, colour, purpose",
  "programs.position": { none: "set by a coach or moved by the person, a level at a time" },
  "programs.program": "New program | title, kind, layout",
  "programs.progression": "New progression | name, ladder",
  "programs.result": { none: "added in Training or on a client's page (resultSave)" },
  "programs.scan": { none: "private: added by the person or their coach, with its numbers" },
  "programs.session": { none: "made by assigning a program" },
  "programs.target": { none: "private: set by the person or their coach, in Training" },
  "programs.test": "New test | name, measure, better, againEvery",
  "programs.update": { none: "asked for on the Weekly updates screen" },
  "programs.updateanswer": { none: "sent by the member from the phone app" },
  "programs.updatedue": { none: "made by the host for each day an update is due" },
  "programs.warmup": "New warm-up | name, content",
  "programs.workout": { none: "a member's own, kept to do again in the phone app" },
  "rostering.dayoff": { none: "set in a person's usual hours (the setUsualHours tool)" },
  "rostering.duty": "New duty | name, lengthMinutes, colour",
  "rostering.dutyseries": "New weekly duty | duty, weekdays, time, length, firstDate, staff",
  "rostering.shift": "Add a shift | duty, startsAt, endsAt, staff",
  "shop.delivery": "New delivery option | name, kind, price",
  "shop.hire": { none: "set up on Hire and lockers (hireSave), with its numbers and prices" },
  "shop.hireunit": { none: "set with its hire on Hire and lockers (hireSave)" },
  "shop.item": "New item | name, category, whereSold",
  "shop.loan": { none: "lent at the desk, taken in the app, or kept with a booking" },
  "shop.shipment": { none: "made by the host when an order is paid" },
  "shop.variant": "New variant | item, name, price",
  "shop.wanted": { none: "asked by whoever wants to know when something is back" },
  "jobs.photo": { none: "added from the phone on a visit, with its picture (addPhoto)" },
  "stockkeeping.arrival": { none: "made as a transfer is received or put back (receiveTransfer)" },
  "stockkeeping.arrivalline": { none: "made with its arrival, one for each part that arrived" },
  "stockkeeping.countline": { none: "made by counting a part in a stocktake (the count tools)" },
  "stockkeeping.holder": "New place holder | place, staff",
  "stockkeeping.minimum": { none: "set for a part at a place on the Stock screen (setMinimum)" },
  "stockkeeping.part": "New part | name, code, unit",
  "stockkeeping.place": "New stock place | name, kind",
  "stockkeeping.putback": { none: "made by putting back a part used by mistake (putBackMine)" },
  "stockkeeping.stocktake": {
    none: "started with the startStocktake tool, which holds a place to one at a time",
  },
  "stockkeeping.transfer": {
    none: "asked for with askTransfer, which judges what a place can give",
  },
  "stockkeeping.transferline": { none: "made with its transfer, one for each part" },
  "stockkeeping.unreceive": { none: "made as a receipt is undone on the phone (undoReceiveMine)" },
  "stockkeeping.unreceiveline": { none: "made with its undone receipt, one for each part" },
  "stockkeeping.use": { none: "made by taking a part off a place as it is used (useMine)" },
  "signage.slide": {
    none: "added on the Slides screen through slideCreate, which checks its HTML",
  },
  "reviews.ask": { none: "made by the ask tool or an automation, which decide who may be asked" },
  "reviews.review": { none: "written by its author only: staff never write a review" },
  "ticketing.ask": { none: "made when somebody asks to be told, with the pack's tool" },
  "ticketing.event": "New event | name, timezone, startsAt, endsAt, venue",
  "ticketing.ticket": "Give a ticket | event, tickettype, holder",
  "ticketing.tickettype": "New ticket type | event, name, price, places",
};

describe("making a record by hand (ADR 1050)", () => {
  it("gives every pack object a designed form or no New button", () => {
    const actual: Record<string, string | null> = {};
    for (const extension of releasePackExtensions) {
      const manifest = toManifest(extension);
      for (const [name, object] of Object.entries(manifest.objects)) {
        actual[`${manifest.id}.${name}`] = object.byHand
          ? `${object.byHand.label} | ${object.byHand.fields.join(", ")}`
          : null;
      }
    }
    const expected = Object.fromEntries(
      Object.entries(MADE_BY_HAND).map(([k, v]) => [k, typeof v === "string" ? v : null]),
    );
    expect(actual).toEqual(expected);
  });

  it("asks a weekly class's days and times as rows (ADR 1050, amended 2026-12-17)", () => {
    const asRows = releasePackExtensions.flatMap((extension) => {
      const manifest = toManifest(extension);
      return Object.entries(manifest.objects).flatMap(([name, object]) =>
        object.byHand?.times ? [[`${manifest.id}.${name}`, object.byHand.times]] : [],
      );
    });
    expect(asRows).toEqual([
      ["bookings.series", { weekdays: "weekdays", time: "time", length: "length" }],
    ]);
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
