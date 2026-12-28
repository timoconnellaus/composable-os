// Scenarios for stage 89 step 4: the scheduled archetype, adopted by Bookings and Jobs.
// The owner's decision (2026-12-04): each adopting object maps its own states onto the
// archetype's three (scheduled, done, cancelled) with a states map in the mark, beside the field
// map; no state is renamed, no data moves, each object keeps its own moves and tools; an object
// with no cancelled-reason field has the reason absent. An appointment has one staff member.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as sdk from "@composable-os/sdk";
import { describe, expect, it } from "vitest";
import { gym } from "../gym/product.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const THREE = ["scheduled", "done", "cancelled"];

// The four objects as main expanded them before this step (products/test snapshot).
const BEFORE: Record<string, Record<string, unknown>> = {
  "bookings.class": {
    // Since stage 168: the location it is at (ADR 2285).
    agree: [{ a: "location", b: "room.location" }],
    located: { field: "location" },
    byHand: {
      fields: ["classType", "startsAt", "endsAt", "location", "room", "staffMember", "places"],
      help: "A class outside the weekly timetable. Classes every week come from a weekly class.",
      label: "Add a one-off class",
    },
    calendar: {
      date: "startsAt",
      end: "endsAt",
    },
    capacity: {
      lowAt: 3,
      places: "places",
      show: "exact",
      showSetting: "placesLeft",
    },
    customerVia: {
      field: "class",
      from: "bookings.booking",
      read: [
        "title",
        "classType",
        "startsAt",
        "endsAt",
        "timezone",
        "room",
        "staffMember",
        "notes",
        "state",
        "location",
        "membersReason",
        "usualStaffMember",
        "wetPlace",
        "labels",
        "online",
        // A booked class's weekly class (issue #909, ADR 0402 amended 2026-12-22).
        "series",
      ],
    },
    description:
      "One dated class: made by a series, or a one-off. {Term:customers} book its places; its record page is its list.",
    fields: {
      title: {
        label: "Title",
        type: "text",
      },
      series: {
        description: "The series that made it. Empty for a one-off class.",
        label: "Series",
        readOnly: true,
        to: "bookings.series",
        type: "relation",
      },
      classType: {
        label: "Class type",
        required: true,
        to: "bookings.classtype",
        type: "relation",
      },
      startsAt: {
        label: "Starts",
        required: true,
        type: "datetime",
      },
      endsAt: {
        label: "Ends",
        required: true,
        type: "datetime",
      },
      timezone: {
        label: "Time zone",
        required: true,
        type: "timezone",
      },
      location: { label: "Location", required: true, to: "location", type: "relation" },
      room: {
        label: "Room",
        to: "bookings.room",
        type: "relation",
      },
      wetPlace: {
        description: "Where it moves in wet weather, for a class held outside.",
        label: "If it's wet",
        type: "text",
      },
      staffMember: {
        label: "{Term:staffmember}",
        personApproves: true,
        renamedFrom: "coach",
        to: "bookings.staffmember",
        type: "relation",
      },
      usualStaffMember: {
        description:
          "Who takes it every week, from its series. When somebody else takes this one, the timetable shows them as standing in.",
        label: "Usual {term:staffmember}",
        readOnly: true,
        to: "bookings.staffmember",
        type: "relation",
      },
      places: {
        label: "Places",
        min: 0,
        required: true,
        step: 1,
        type: "number",
      },
      online: {
        description: "Empty: as its class type.",
        label: "Where",
        options: [
          {
            label: "Here",
            value: "in_person",
          },
          {
            label: "Here or online",
            value: "also",
          },
          {
            label: "Online only",
            value: "only",
          },
        ],
        type: "select",
      },
      onlineLink: {
        description:
          "This class's own link. Empty: its class type's. Only {term:customers} booked into it are given it, shortly before it starts.",
        format: "web",
        label: "Online link",
        personApproves: true,
        type: "url",
      },
      labels: {
        description: "Labels of this one class, beside its class type's.",
        label: "Labels",
        many: true,
        to: "bookings.label",
        type: "relation",
      },
      notes: {
        label: "Notes for {term:customers}",
        type: "longText",
      },
      state: {
        label: "State",
        options: [
          {
            label: "Scheduled",
            value: "scheduled",
          },
          {
            label: "Cancelled",
            value: "cancelled",
          },
          {
            label: "Done",
            value: "done",
          },
        ],
        track: "timeline",
        type: "select",
      },
      changed: {
        description:
          "Moved, or its state changed, by hand: its series no longer changes it. A field changed by hand alone (another {term:staffmember} that day) stays this class's own, and later changes to its series still reach the rest.",
        label: "Changed from its series",
        readOnly: true,
        type: "boolean",
      },
      membersReason: {
        description:
          "Shown on the timetable and in the email when the class is cancelled: Mia is away today.",
        label: "What {term:customers} read about the cancel",
        type: "text",
      },
      cancelledReason: {
        description:
          "The reason staff gave when they cancelled the class, for staff alone: {term:customers} read the one above.",
        label: "Why it was cancelled",
        readOnly: true,
        type: "longText",
      },
      closed: {
        expression: 'coalesce(state, "scheduled") != "scheduled"',
        label: "Closed to {term:customers}",
        type: "formula",
      },
    },
    icon: "calendar-clock",
    indexes: [
      ["startsAt"],
      ["state", "startsAt"],
      ["series"],
      ["classType", "startsAt"],
      ["endsAt"],
      ["location", "startsAt"],
    ],
    label: "Class",
    occupies: {
      ends: "endsAt",
      live: ["scheduled", "done"],
      only: ["exclusive", "bookable"],
      starts: "startsAt",
      thing: "room",
      title: "title",
    },
    place: {
      key: "bookings",
      order: 30,
    },
    plural: "Classes",
    public: {
      read: [
        "title",
        "classType",
        "startsAt",
        "endsAt",
        "timezone",
        "room",
        "staffMember",
        "notes",
        "state",
        "location",
        "membersReason",
        "usualStaffMember",
        "wetPlace",
        "labels",
        "online",
      ],
      when: [
        {
          field: "state",
          in: ["scheduled", "cancelled"],
        },
        {
          field: "offWebsite",
          is: false,
          via: "classType",
          visitorsOnly: true,
        },
        {
          in: ["everyone"],
          setting: "timetableFor",
          visitorsOnly: true,
        },
      ],
    },
    staffed: {
      ends: "endsAt",
      evidence: {
        by: "markedBy",
        link: "class",
        object: "booking",
      },
      kind: "classType",
      live: ["scheduled", "done"],
      pattern: {
        link: "series",
        who: "staffMember",
      },
      payAfter: {
        field: "classType.rosterAfterMinutes",
      },
      payBefore: {
        field: "classType.rosterBeforeMinutes",
      },
      place: "room.name",
      starts: "startsAt",
      who: {
        account: "user",
        field: "staffMember",
      },
      zone: "timezone",
    },
    states: {
      field: "state",
      initial: "scheduled",
      moves: [
        {
          bindsStaff: true,
          by: ["host"],
          final: true,
          from: "scheduled",
          to: "cancelled",
          tools: ["cancelClass"],
          window: {
            until: "endsAt",
          },
        },
        {
          by: ["staff", "host"],
          final: true,
          from: "scheduled",
          to: "done",
        },
      ],
    },
    titleDefault: {
      from: ["classType"],
    },
    titleField: "title",
  },
  "bookings.appointment": {
    // With the extras for one to ones (stage 174): its cancel steps, a free one from the business,
    // a coach paid directly, somebody standing in, and two who both have to come.
    // Since stage 168: the location it is at, and services not offered at one (ADRs 2280, 2285).
    agree: [{ a: "location", b: "room.location" }],
    located: { field: "location" },
    // Since stage 144: the ages of its service, and what staff let someone past.
    agesOf: {
      anyway: "anywayRules",
      enter: ["booked"],
      of: "service",
      on: "startsAt",
      person: "person",
      zone: "timezone",
    },
    agreements: {
      enter: ["booked"],
      inlineStep: true,
      label: "Before an appointment",
      person: "person",
      point: "appointment",
      suggests: ["waiver", "health", "guardian"],
    },
    allowance: {
      spends: {
        // Stage 182: a pass whose days start at the first visit begins here.
        came: ["attended"],
        at: "startsAt",
        copy: {
          serviceId: "service.id",
          placeId: "location.id",
        },
        holder: "holder",
        local: { minute: "minute", weekday: "weekday", zone: "timezone" },
        movedFrom: {
          anchor: { field: "lateAnchor", from: "startsAt" },
          field: "movedFrom",
          fixed: ["startsAt", "endsAt", "service", "lengthOption"],
          state: "moved",
        },
        owed: { field: "owes", when: ["service.owable", "staffMember.paysDirect"] },
        paidBy: ["memberships.membership", "memberships.pass", "bookings.freesession"],
        person: "person",
        released: "cancelled_by_us",
        returnIn: ["cancelled", "excused", "cancelled_by_us", "moved"],
        spendIn: ["booked"],
        units: { field: "uses", from: ["lengthOption.uses", "service.uses"] },
        waived: "paidOtherwise",
      },
    },
    byHand: {
      fields: ["person", "service", "startsAt", "staffMember", "room", "paidOtherwise", "note"],
      help: "One session with a {term:staffmember} for a client. It uses a session of a pass or membership they hold, unless they paid at the desk.",
      label: "Book an appointment",
      tool: {
        input: {
          note: "note",
          paidOtherwise: "paidAtDesk",
          person: "personId",
          room: "roomId",
          service: "serviceId",
          staffMember: "staffMemberId",
          startsAt: "startsAt",
        },
        made: "appointmentId",
        name: "bookAppointment",
      },
    },
    calendar: { date: "startsAt", end: "endsAt" },
    description:
      "One booked one-to-one session: a client, a {term:staffmember}, a service, a start and an end, and the room it takes.",
    fields: {
      title: { label: "Title", type: "text" },
      service: { label: "Service", required: true, to: "bookings.service", type: "relation" },
      lengthOption: {
        description: "Which of the service's other lengths it is. Empty: the service's own.",
        label: "Length",
        readOnly: true,
        to: "bookings.servicelength",
        type: "relation",
      },
      person: { label: "Client", to: "person", type: "relation" },
      staffMember: {
        label: "{Term:staffmember}",
        renamedFrom: "coach",
        to: "bookings.staffmember",
        type: "relation",
      },
      location: { label: "Location", required: true, to: "location", type: "relation" },
      room: {
        description: "Left empty, the host gives it the first of the service's rooms free then.",
        label: "Room",
        to: "bookings.room",
        type: "relation",
      },
      startsAt: { label: "Starts", required: true, type: "datetime" },
      endsAt: { label: "Ends", required: true, type: "datetime" },
      timezone: { label: "Time zone", required: true, type: "timezone" },
      lateAnchor: {
        description:
          "Set by the host: its start, or, when it was moved, the start of the appointment it replaced. The late-cancel point is counted back from it.",
        label: "Late cancel counted from",
        readOnly: true,
        type: "datetime",
      },
      state: {
        label: "State",
        options: [
          { label: "Booked", value: "booked" },
          { label: "Held while paying", value: "pending" },
          { label: "Not paid yet", value: "unpaid" },
          { label: "Cancelled", value: "cancelled" },
          { label: "Cancelled late", value: "late_cancelled" },
          { label: "Cancelled, session given back", value: "excused" },
          { label: "Attended", value: "attended" },
          { label: "No-show", value: "no_show" },
          { label: "Cancelled by the business", value: "cancelled_by_us" },
          { label: "Lost while on hold", value: "lost" },
          { label: "Moved", value: "moved" },
          { label: "Expired", value: "expired" },
        ],
        track: "timeline",
        type: "select",
      },
      holder: {
        description:
          "The pass or membership the appointment spent a session of (its id). Left empty, the host chooses the one whose session would lapse first.",
        format: "record",
        label: "Paid from",
        refersTo: ["memberships.pass", "memberships.membership", "bookings.freesession"],
        type: "text",
      },
      serviceId: {
        description: "The service, copied by the host: what a pass's services are compared with.",
        internal: true,
        label: "Service (for passes)",
        readOnly: true,
        type: "text",
      },
      placeId: { internal: true, label: "Location (for passes)", readOnly: true, type: "text" },
      weekday: {
        description: "The local weekday (1 Monday to 7 Sunday), set by the host.",
        format: "weekday",
        label: "Weekday",
        readOnly: true,
        type: "number",
      },
      minute: {
        description: "The local start, in minutes after midnight, set by the host.",
        format: "timeOfDay",
        label: "Local start time",
        readOnly: true,
        type: "number",
      },
      uses: {
        description:
          "How many sessions of the pass or membership it uses, kept by the host when it is made.",
        label: "Sessions it uses",
        readOnly: true,
        type: "number",
      },
      paidOtherwise: {
        description: "Paid at the desk or another way: it spends no session. Set when it is made.",
        label: "Paid at the desk",
        readOnly: true,
        type: "boolean",
      },
      owes: {
        description: "Booked without a pass or membership: they pay its price at the desk.",
        label: "Pays when they come",
        readOnly: true,
        type: "boolean",
      },
      amount: {
        description: "What it cost when it was booked, with any extra for the {term:staffmember}.",
        label: "To pay",
        readOnly: true,
        type: "currency",
      },
      paidAt: {
        description: "When the desk took the money for it.",
        label: "Paid on",
        readOnly: true,
        type: "datetime",
      },
      bookedBy: {
        description: "The staff account that booked it.",
        label: "Booked by",
        readOnly: true,
        type: "user",
      },
      madeBy: {
        description:
          "The {term:customer} who booked it, set by the host: the person themselves, or the parent or guardian who booked for them. Empty when staff booked.",
        label: "Booked by ({term:customer})",
        readOnly: true,
        to: "person",
        type: "relation",
      },
      movedFrom: {
        description: "The appointment this one replaced when it was moved to another time.",
        label: "Moved from",
        readOnly: true,
        to: "bookings.appointment",
        type: "relation",
      },
      note: {
        label: "Staff note",
        type: "longText",
      },
      anywayRules: {
        options: [
          { value: "ages", label: "Outside the ages" },
          { value: "birth_date_needed", label: "No date of birth" },
          // An adult with a child (stage 167).
          { value: "adult_needed", label: "No adult with them" },
          { value: "adult_full", label: "More children than one adult brings" },
          { value: "adult_place", label: "The adult has no place" },
          { value: "tick_needed", label: "Not ticked" },
          { value: "needs", label: "Without what it needs" },
          { value: "person_on_hold", label: "On hold" },
          { value: "person_limited", label: "Outside what they can book" },
          { value: "who_can", label: "Not who it is for" },
          { value: "not_open", label: "Booking had not opened" },
          { value: "closed", label: "Booking had closed" },
          { value: "overlap", label: "Another class at the same time" },
          { value: "in_row", label: "Two classes in a row" },
          { value: "most_in_day", label: "The most in a day" },
          { value: "most_at_once", label: "The most at once" },
        ],
        readOnly: true,
        type: "multiSelect",
      },
      anywayReason: { readOnly: true, type: "text" },
      markedAt: {
        description: "When it was marked attended or not come.",
        label: "Attendance marked",
        readOnly: true,
        type: "datetime",
      },
      markedBy: {
        description: "The staff account that marked it. Empty when the host marked it attended.",
        label: "Marked by",
        readOnly: true,
        type: "user",
      },
      markedByName: {
        description: "That staff member's name as it was then.",
        label: "Marked by",
        readOnly: true,
        snapshotOf: "markedBy",
        type: "text",
      },
      cancelledReason: {
        label: "Why it was cancelled or given back",
        readOnly: true,
        type: "longText",
      },
    },
    icon: "calendar-heart",
    // Since stage 170: someone who came to one has been here before.
    joined: { person: "person", states: ["attended"] },
    indexes: [
      ["startsAt"],
      ["staffMember", "startsAt"],
      ["person", "startsAt"],
      ["state", "startsAt"],
      ["service"],
      ["endsAt"],
    ],
    label: "Appointment",
    live: ["staffMember"],
    occupies: {
      after: { field: "service.bufferAfter" },
      before: { field: "service.bufferBefore" },
      ends: "endsAt",
      live: ["pending", "unpaid", "booked", "attended", "no_show"],
      only: ["exclusive", "bookable"],
      starts: "startsAt",
      thing: "room",
    },
    // Whether the person may book at all (stage 146, ADR 2060).
    personRules: {
      anyway: "anywayRules",
      at: "startsAt",
      // Since stage 180: what a suspension may take, and what makes one again (ADR 2401).
      again: [
        "person",
        "service",
        "lengthOption",
        "staffMember",
        "room",
        "startsAt",
        "endsAt",
        "timezone",
        "paidOtherwise",
        "owes",
        "madeBy",
        "note",
        "gear",
      ],
      cancel: "cancelled_by_us",
      enter: ["pending", "unpaid", "booked"],
      lose: "lost",
      person: "person",
      what: ["service"],
      zone: "timezone",
    },
    place: {
      key: "bookings",
      order: 33,
    },
    plural: "Appointments",
    staffed: {
      account: "required",
      claimAfter: { field: "service.bufferAfter" },
      claimBefore: { field: "service.bufferBefore" },
      ends: "endsAt",
      kind: "service",
      live: ["pending", "unpaid", "booked", "attended", "no_show"],
      open: {
        client: "person",
        closedBy: {
          at: "locations",
          from: "fromDate",
          object: "closure",
          until: "untilDate",
        },
        customer: true,
        length: {
          choice: { by: "lengthOption", field: "minutes", of: "service" },
          field: "service.length",
        },
        rooms: { field: "service.rooms" },
        step: { field: "service.step" },
      },
      place: "room.name",
      private: true,
      starts: "startsAt",
      who: { account: "user", field: "staffMember" },
      zone: "timezone",
    },
    states: {
      after: [
        { at: "endsAt", from: "booked", ifSet: ["staffMember"], minutesAfter: 30, to: "attended" },
      ],
      create: {
        closed: ["service.closed", "service.notHere"],
        in: {
          pending: ["host"],
          unpaid: ["host"],
        },
        requires: ["person"],
        requiresOne: { fields: ["secondPerson", "secondName"], when: "service.pairOnly" },
        staffOnly: "service.staffOnly",
        window: {
          from: {
            at: "startsAt",
            daysBefore: { field: "service.opensDays", setting: "appointmentOpensDays" },
            zone: "timezone",
          },
          until: {
            at: "startsAt",
            minutesBefore: { field: "service.closesMinutes", setting: "appointmentClosesMinutes" },
          },
        },
      },
      field: "state",
      initial: "booked",
      moves: [
        { by: ["host"], from: "pending", to: "booked" },
        { by: ["host"], final: true, from: "pending", to: "expired" },
        { by: ["staff"], from: "unpaid", to: "booked" },
        {
          bindsStaff: true,
          by: ["staff", "customer"],
          final: true,
          from: "booked",
          to: "cancelled",
          window: {
            until: {
              at: "lateAnchor",
              zone: "timezone",
              atMinute: { field: "service.lateAt" },
              daysBefore: { field: "service.lateDaysNow" },
              minutesBefore: {
                first: "service.lateMinutesNow",
                field: "service.lateMinutes",
                setting: "appointmentLateMinutes",
              },
            },
          },
        },
        {
          by: ["staff", "customer"],
          from: "booked",
          to: "late_cancelled",
          window: {
            from: {
              at: "lateAnchor",
              zone: "timezone",
              atMinute: { field: "service.lateAt" },
              daysBefore: { field: "service.lateDaysNow" },
              minutesBefore: {
                first: "service.lateMinutesNow",
                field: "service.lateMinutes",
                setting: "appointmentLateMinutes",
              },
            },
            until: "startsAt",
          },
        },
        {
          bindsStaff: true,
          by: ["staff", "customer"],
          customerWindow: {
            until: {
              at: "lateAnchor",
              zone: "timezone",
              atMinute: { field: "service.moveAtNow" },
              daysBefore: { field: "service.moveDaysNow" },
              minutesBefore: {
                first: "service.moveMinutesNow",
                field: "service.lateMinutes",
                setting: "appointmentLateMinutes",
              },
            },
          },
          final: true,
          from: "booked",
          to: "moved",
          window: { until: "startsAt" },
        },
        {
          bindsStaff: true,
          by: ["staff", "host"],
          from: "booked",
          to: "attended",
          window: { from: "startsAt" },
        },
        {
          bindsStaff: true,
          by: ["staff", "host"],
          from: "booked",
          to: "no_show",
          window: { from: "startsAt" },
        },
        {
          bindsStaff: true,
          by: ["staff"],
          from: "attended",
          to: "no_show",
          window: { until: { at: "endsAt", minutesBefore: -10080 } },
        },
        {
          bindsStaff: true,
          by: ["staff"],
          from: "no_show",
          to: "attended",
          window: { until: { at: "endsAt", minutesBefore: -10080 } },
        },
        {
          by: ["host"],
          final: true,
          from: ["late_cancelled", "no_show"],
          to: "excused",
          tools: ["excuseAppointment"],
        },
        {
          by: ["customer"],
          final: true,
          from: "booked",
          staffOnly: "coverClosed",
          to: "excused",
          window: { until: "startsAt" },
        },
        {
          by: ["host"],
          final: true,
          from: ["pending", "unpaid", "booked"],
          to: "cancelled_by_us",
          tools: ["cancelAppointmentByUs"],
        },
        { by: ["host"], from: "booked", to: "lost" },
        { by: ["host"], final: true, from: "lost", to: "cancelled_by_us" },
      ],
      requests: { cancel: ["cancelled", "late_cancelled"], move: ["moved"] },
    },
    timelineLinks: ["person"],
    titleDefault: { from: ["service", "person"] },
    titleField: "title",
  },
  "jobs.visit": {
    calendar: {
      date: "starts",
      end: "ends",
    },
    description:
      "One booked time at a job's site, with its crew. Moving it moves everyone on it; it is marked on the way, on site and done by the crew, or cancelled by the office.",
    fields: {
      title: {
        label: "Title",
        type: "text",
      },
      job: {
        label: "Job",
        personApproves: true,
        readOnly: true,
        to: "jobs.job",
        type: "relation",
      },
      visitType: {
        label: "Visit type",
        personApproves: true,
        required: true,
        to: "jobs.visittype",
        type: "relation",
      },
      starts: {
        label: "Starts",
        personApproves: true,
        required: true,
        type: "datetime",
      },
      ends: {
        label: "Ends",
        personApproves: true,
        required: true,
        type: "datetime",
      },
      zone: {
        label: "Time zone",
        type: "timezone",
      },
      arrivalWindow: {
        description: "What the customer is told (between 8 and 10).",
        label: "Arrival window",
        type: "text",
      },
      crewNotes: {
        label: "Notes for the crew",
        type: "longText",
      },
      // Added since (stage 104): the visit's last move.
      movedAt: { label: "Last moved", readOnly: true, type: "datetime" },
      movedBy: { label: "Moved by", readOnly: true, type: "user" },
      movedByName: { label: "Moved by (name)", readOnly: true, type: "text" },
      movedVia: {
        label: "Moved from",
        options: [
          { label: "The office", value: "office" },
          { label: "The phone app", value: "phone" },
        ],
        readOnly: true,
        type: "select",
      },
      movedReason: { label: "Reason for the move", readOnly: true, type: "text" },
      movedFromStarts: { label: "Was to start", readOnly: true, type: "datetime" },
      movedFromEnds: { label: "Was to end", readOnly: true, type: "datetime" },
      state: {
        default: "booked",
        label: "State",
        options: [
          {
            color: "blue",
            label: "Booked",
            value: "booked",
          },
          {
            color: "orange",
            label: "On the way",
            value: "on_the_way",
          },
          {
            color: "orange",
            label: "On site",
            value: "on_site",
          },
          {
            color: "green",
            label: "Done",
            value: "done",
          },
          {
            color: "red",
            label: "Missed",
            value: "missed",
          },
          {
            color: "gray",
            label: "Cancelled",
            value: "cancelled",
          },
        ],
        track: "timeline",
        type: "select",
      },
      wholeDay: {
        description:
          "Booked for the working day, not a window: the schedule draws it across the day.",
        label: "A whole day",
        readOnly: true,
        type: "boolean",
      },
      span: {
        description:
          "Shared by the visits of one booking over several days (set by bookDays): the schedule draws them as one bar. Each day can still be moved or cancelled alone.",
        label: "Booked together",
        readOnly: true,
        type: "text",
      },
      requestKey: {
        description: "Set by bookVisit: the same booking sent again finds this visit.",
        label: "Request key",
        readOnly: true,
        type: "text",
      },
    },
    icon: "calendar-clock",
    indexes: [["job", "starts"], ["state", "starts"], ["starts"]],
    label: "Visit",
    place: {
      key: "jobs",
      order: 32,
    },
    plural: "Visits",
    states: {
      create: {
        requires: ["job"],
      },
      field: "state",
      initial: "booked",
      moves: [
        {
          by: ["host"],
          from: "booked",
          to: "on_the_way",
          tools: ["markOnTheWay"],
        },
        {
          by: ["host"],
          from: ["booked", "on_the_way"],
          to: "on_site",
          tools: ["markOnSite"],
        },
        {
          by: ["host"],
          final: true,
          from: ["booked", "on_the_way", "on_site"],
          to: "done",
          tools: ["markDone"],
        },
        {
          by: ["host"],
          final: true,
          from: ["booked", "on_the_way"],
          to: "missed",
          tools: ["markMissed"],
        },
        {
          by: ["host"],
          final: true,
          from: ["booked", "on_the_way", "on_site"],
          to: "cancelled",
          // importVisit since stage 132: it cancels a visit it just made when its crew is refused.
          tools: ["cancelVisit", "bookVisit", "bookDays", "importVisit"],
        },
      ],
    },
    titleDefault: {
      from: ["job"],
      suffix: " visit",
    },
    titleField: "title",
    unique: [
      {
        fields: ["requestKey"],
        states: ["booked", "on_the_way", "on_site"],
      },
    ],
  },
  "jobs.assignment": {
    checklists: {
      closes: "ends",
      live: ["booked"],
      opens: "starts",
      template: "visitType.checklist",
      who: "staff",
    },
    description:
      "One person's place on a visit: a shift at the visit's time, on the roster and in their calendar. Cancelled with its visit, or when the person is taken off it.",
    fields: {
      title: {
        label: "Title",
        type: "text",
      },
      visit: {
        label: "Visit",
        personApproves: true,
        required: true,
        to: "jobs.visit",
        type: "relation",
      },
      staff: {
        label: "Who",
        personApproves: true,
        required: true,
        type: "user",
      },
      lead: {
        description: "The person the customer deals with on the day.",
        label: "Leads the visit",
        type: "boolean",
      },
      visitType: {
        label: "Visit type",
        readOnly: true,
        to: "jobs.visittype",
        type: "relation",
      },
      starts: {
        label: "Starts",
        personApproves: true,
        readOnly: true,
        type: "datetime",
      },
      ends: {
        label: "Ends",
        personApproves: true,
        readOnly: true,
        type: "datetime",
      },
      zone: {
        label: "Time zone",
        readOnly: true,
        type: "timezone",
      },
      state: {
        default: "booked",
        label: "State",
        options: [
          {
            color: "blue",
            label: "Booked",
            value: "booked",
          },
          {
            color: "gray",
            label: "Cancelled",
            value: "cancelled",
          },
        ],
        personApproves: true,
        type: "select",
      },
    },
    icon: "user-check",
    indexes: [["visit"], ["staff", "starts"], ["state", "starts"]],
    label: "Crew place",
    navigation: "none",
    plural: "Crew places",
    staffed: {
      ends: "ends",
      kind: "visitType",
      live: ["booked"],
      private: true,
      starts: "starts",
      timesFrom: "visit",
      who: {
        field: "staff",
      },
      zone: "zone",
    },
    states: {
      field: "state",
      follows: {
        from: ["booked"],
        relation: "visit",
        when: {
          cancelled: "cancelled",
        },
      },
      initial: "booked",
      moves: [
        {
          by: ["host"],
          final: true,
          from: "booked",
          to: "cancelled",
          tools: ["removeCrew"],
        },
      ],
    },
    titleDefault: {
      from: ["visit"],
      suffix: "crew",
    },
    titleField: "title",
    unique: [
      {
        fields: ["visit", "staff"],
        states: ["booked"],
      },
    ],
    // Time on a visit counts to its job (stage 104 step 10, ADR 1384).
    workedOn: {
      live: ["booked"],
      partOf: "visit.job",
      readers: "jobs:manage",
      title: "title",
    },
  },
};

// biome-ignore lint/suspicious/noExplicitAny: scenarios read manifests loosely, as the API is the builder's
type Obj = Record<string, any>;
const {
  applyGlossary,
  archetypes,
  adopt,
  adoptAlongside,
  defineExtension,
  toManifest,
  validateManifest,
} = sdk as unknown as Obj;

function canonical(value: unknown, keepOrder = false): unknown {
  if (Array.isArray(value)) return value.map((item) => canonical(item));
  if (typeof value !== "object" || value === null) return value;
  const entries = Object.entries(value as Record<string, unknown>);
  if (!keepOrder) entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return Object.fromEntries(entries.map(([key, item]) => [key, canonical(item, key === "fields")]));
}

/**
 * An object without its mark and without its fields' words (labels and descriptions), in the gym's
 * words: main said them outright, and a pack now refers to its product's (ADR 1400).
 */
function behaviour(said: Obj) {
  const object = applyGlossary(said, gym.glossary);
  // The live mark (stage 74) only names the fields a write announces; no behaviour.
  const { archetype: _mark, live: _live, ...rest } = object;
  const fields = Object.fromEntries(
    Object.entries(rest.fields ?? {}).map(([name, f]) => {
      const { label: _l, description: _d, ...spec } = f as Obj;
      return [name, spec];
    }),
  );
  return canonical({ ...rest, fields });
}

const manifests: Record<string, Obj> = {};
async function packObject(full: string): Promise<Obj> {
  const [pack, name] = full.split(".") as [string, string];
  manifests[pack] ??= toManifest(
    (await import(join(root, "packs", pack, "index.ts"))).default,
  ) as Obj;
  return manifests[pack].objects[name];
}

/** The archetype's state an object's own state plays, through the mark's states map. */
const plays = (mark: Obj, state: string) => (mark.states?.[state] ?? state) as string;
const ownStates = (object: Obj) =>
  (object.fields[object.states.field].options as Array<string | { value: string }>).map((o) =>
    typeof o === "string" ? o : o.value,
  );

/** A pack made only from archetypes.scheduled with a crew, a kind and nothing of its own. */
function crewFixture(id: string) {
  const part = archetypes.scheduled({
    object: `${id}.visit`,
    type: `${id}.kind`,
    staff: { crew: "place" },
  });
  const offered: Obj = part.alongside ?? {};
  const childName = Object.entries(offered.objects ?? {}).find(([, o]) => (o as Obj).staffed)?.[0];
  const childOwn: Obj = {};
  if (childName && !offered.objects[childName].label) {
    childOwn[childName] = { label: "Crew place", plural: "Crew places" };
  }
  const calendarKey = Object.entries(offered.views ?? {}).find(
    ([, v]) => (v as Obj).type === "calendar",
  )?.[0];
  const views: Obj = {};
  if (calendarKey) {
    views[calendarKey] = {
      key: "calendar",
      ...(offered.views[calendarKey].label ? {} : { label: "Calendar" }),
    };
  }
  const setup = adoptAlongside(part, { objects: childOwn, views });
  const own: Obj = {};
  if (!part.object.label) Object.assign(own, { label: "Visit", plural: "Visits" });
  if (!part.object.titleField) own.titleField = part.fields.title ?? "title";
  const extension = defineExtension({
    id,
    version: "1.0.0",
    contractVersion: 1,
    permissions: {},
    objects: {
      kind: {
        label: "Kind",
        plural: "Kinds",
        titleField: "name",
        fields: { name: { type: "text", label: "Name", required: true } },
      },
      ...setup.objects,
      visit: adopt(part, own),
    },
    views: setup.views,
    settings: setup.settings,
  });
  return { part, childName, calendarKey, manifest: toManifest(extension) as Obj };
}

describe("archetypes.scheduled on its own", () => {
  it("makes a whole scheduled object: starts, ends, zone, title, a state with a cancelled reason, and its kind", () => {
    const { manifest } = crewFixture("works");
    expect(validateManifest(manifest).issues).toEqual([]);
    const visit = manifest.objects.visit;
    for (const f of ["starts", "ends", "zone", "title", "state", "cancelledReason", "type"]) {
      expect(Object.keys(visit.fields)).toContain(f);
    }
    expect(visit.fields.starts.type).toBe("datetime");
    expect(visit.fields.ends.type).toBe("datetime");
    expect(visit.fields.zone.type).toBe("timezone");
    expect(visit.fields.type).toMatchObject({ type: "relation", to: "works.kind" });
    expect(visit.archetype).toEqual({ name: "scheduled" });
  });

  it("gives the states scheduled, done and cancelled, starting scheduled, with moves to done and to cancelled", () => {
    const visit = crewFixture("works").manifest.objects.visit;
    expect(visit.states.field).toBe("state");
    expect(ownStates(visit).sort()).toEqual([...THREE].sort());
    expect(visit.states.initial).toBe("scheduled");
    const froms = (m: Obj) => (typeof m.from === "string" ? [m.from] : m.from);
    for (const to of ["done", "cancelled"]) {
      expect(
        visit.states.moves.some((m: Obj) => m.to === to && froms(m).includes("scheduled")),
      ).toBe(true);
    }
  });

  it("offers the week calendar of the object, by its start", () => {
    const { manifest, calendarKey } = crewFixture("works");
    expect(calendarKey).toBeTruthy();
    const view = manifest.views.calendar;
    expect(view).toMatchObject({ type: "calendar", object: "works.visit", dateField: "starts" });
    expect(view.mode).toBe("week");
  });

  it("with a crew, gives the child object whose places are shifts at the object's times, cancelled with it", () => {
    const { manifest, childName } = crewFixture("works");
    expect(childName).toBeTruthy();
    const child = manifest.objects[childName as string];
    const link = child.staffed.timesFrom as string;
    expect(child.fields[link]).toMatchObject({
      type: "relation",
      to: "works.visit",
      required: true,
    });
    expect(child.states.follows.relation).toBe(link);
    expect(Object.values(child.states.follows.when)).toContain("cancelled");
  });
});

describe("adopted by Bookings and Jobs", () => {
  it("bookings.class is scheduled, with its own field names mapped and its states the archetype's", async () => {
    const cls = await packObject("bookings.class");
    expect(cls.archetype?.name).toBe("scheduled");
    expect(cls.archetype.fields).toMatchObject({
      starts: "startsAt",
      ends: "endsAt",
      zone: "timezone",
      type: "classType",
    });
    for (const s of THREE) expect(plays(cls.archetype, s)).toBe(s);
    for (const s of ownStates(cls)) expect(THREE).toContain(plays(cls.archetype, s));
  });

  it("bookings.appointment is scheduled with one coach, every one of its states mapped onto the three", async () => {
    const appt = await packObject("bookings.appointment");
    expect(appt.archetype?.name).toBe("scheduled");
    expect(appt.archetype.fields).toMatchObject({
      starts: "startsAt",
      ends: "endsAt",
      zone: "timezone",
      type: "service",
    });
    for (const s of ownStates(appt)) expect(THREE).toContain(plays(appt.archetype, s));
    expect(plays(appt.archetype, "booked")).toBe("scheduled");
    expect(plays(appt.archetype, "attended")).toBe("done");
    for (const s of ["cancelled", "late_cancelled", "cancelled_by_us"]) {
      expect(plays(appt.archetype, s)).toBe("cancelled");
    }
    // One staff member: its shift is on the appointment itself, not on a crew child.
    expect(appt.staffed.who.field).toBe("staffMember");
    expect(appt.staffed.timesFrom).toBeUndefined();
  });

  it("jobs.visit is scheduled with its crew, every state mapped, and no cancelled reason", async () => {
    const visit = await packObject("jobs.visit");
    expect(visit.archetype?.name).toBe("scheduled");
    expect(visit.archetype.fields ?? {}).toMatchObject({ type: "visitType" });
    for (const s of ownStates(visit)) expect(THREE).toContain(plays(visit.archetype, s));
    for (const s of ["booked", "on_the_way", "on_site"]) {
      expect(plays(visit.archetype, s)).toBe("scheduled");
    }
    expect(plays(visit.archetype, "done")).toBe("done");
    expect(plays(visit.archetype, "cancelled")).toBe("cancelled");
    // The reason is absent: no field added, and the mark maps no part to a field it lacks.
    expect(Object.keys(visit.fields)).not.toContain("cancelledReason");
    for (const f of Object.values(visit.archetype.fields ?? {})) {
      expect(Object.keys(visit.fields)).toContain(f);
    }
  });

  it("each adopting object's expanded manifest is main's but for the mark: no field, state, move or tool changed", async () => {
    for (const [name, before] of Object.entries(BEFORE)) {
      const after = await packObject(name);
      if (name !== "jobs.assignment") expect(after.archetype?.name, name).toBe("scheduled");
      if (name === "bookings.appointment") {
        // Paid for by card in the app, and held while it is, since stage 171 (ADRs 2310, 2311).
        expect(after.sellable.moves).toMatchObject({ held: "pending", order: "paidOrder" });
        expect(after.agesOf.enter).toEqual(["pending", "booked"]);
        after.agesOf.enter = ["booked"];
        delete after.sellable;
        delete after.fields.paidOrder;
        // What somebody booked said about the gear it needs, since stage 179 (ADR 2390).
        expect(after.bringOf).toBeDefined();
        delete after.bringOf;
        for (const field of ["gear", "gearDue", "gearPaid"]) {
          expect(after.fields[field], field).toBeDefined();
          delete after.fields[field];
        }
        // What is new with the extras for one to ones (stage 174) is after what was there.
        const had = Object.keys(before.fields as Obj);
        const added = Object.keys(after.fields).filter((field) => !had.includes(field));
        expect(added).toContain("weekly");
        for (const field of added) delete after.fields[field];
        // Its cancel steps, when its video link shows, and the times held every week for somebody.
        expect(after.cancelRule.steps).toHaveLength(3);
        delete after.cancelRule;
        expect(after.gives.videoLink).toBeDefined();
        delete after.gives;
        expect(after.staffed.open.held).toMatchObject({ object: "weeklytime", when: "holding" });
        delete after.staffed.open.held;
      }
      if (name === "bookings.class") {
        // Kept on by staff though few have booked, since stage 173 (ADR 2332).
        expect(after.fields.keepOn).toBeDefined();
        delete after.fields.keepOn;
      }
      expect(Object.keys(after.fields), `${name}: fields and their order`).toEqual(
        Object.keys(before.fields as Obj),
      );
      // An appointment's client reads it, and has it in their calendar, since stage 142 (ADR 2021).
      const { customer, calendarEntry, ...main } = after;
      const compared = name === "bookings.appointment" ? main : after;
      if (name === "bookings.appointment") {
        expect([customer, calendarEntry]).not.toContain(undefined);
        // It says which state means they came, since stage 169 (ADR 2290).
        const { came, ...rules } = main.personRules;
        expect(came).toBeDefined();
        main.personRules = rules;
      }
      // Staff may let a booking past an event's limit on people too, since stage 183 (ADR 2433).
      for (const field of Object.values((compared as Obj).fields as Obj) as Obj[]) {
        if (Array.isArray(field.options)) {
          field.options = field.options.filter((o: Obj) => o.value !== "people_limit");
        }
      }
      if (name === "bookings.class") {
        // It says which setting shows who is going, since stage 156 (ADR 2160).
        // It keeps places for staff and for each who takes it, and calls itself off when too few
        // have booked, since stage 173 (ADRs 2332, 2333).
        const { going, keeps, ...capacity } = after.capacity;
        expect([going, keeps]).not.toContain(undefined);
        expect(after.states.after).toHaveLength(1);
        delete after.states.after;
        after.capacity = capacity;
      }
      expect(behaviour(compared as Obj), name).toEqual(behaviour(before));
    }
  });
});

describe("the states map in the mark is checked", () => {
  const issuesAt = async (states: Record<string, string>) => {
    await packObject("bookings.appointment");
    const m = structuredClone(manifests.bookings) as Obj;
    m.objects.appointment.archetype = { ...m.objects.appointment.archetype, states };
    const path = "objects.appointment.archetype";
    let issues: Obj[];
    try {
      issues = validateManifest(m).issues;
    } catch (error) {
      return [String(error)];
    }
    return issues.filter((i) => String(i.path).startsWith(path)).map((i) => i.message);
  };

  it("passes as shipped, the appointment's map naming its own states", async () => {
    const appt = await packObject("bookings.appointment");
    expect(appt.archetype?.states?.booked).toBe("scheduled");
    const issues = validateManifest(manifests.bookings).issues as Obj[];
    expect(issues.filter((i) => String(i.path).includes("archetype"))).toEqual([]);
  });

  it("refuses a state the object does not have, and takes the same map without it", async () => {
    expect(await issuesAt({ booked: "scheduled", attended: "done" })).toEqual([]);
    expect(await issuesAt({ booked: "scheduled", teleported: "done" })).not.toEqual([]);
  });

  it("refuses a state mapped onto anything but scheduled, done or cancelled", async () => {
    expect(await issuesAt({ booked: "scheduled", attended: "done" })).toEqual([]);
    expect(await issuesAt({ booked: "scheduled", attended: "finished" })).not.toEqual([]);
  });
});

describe("the spec records the decision", () => {
  const spec = readFileSync(join(root, "docs/stages/89-archetypes.md"), "utf8");
  const scheduled = spec.slice(spec.indexOf("### Scheduled"), spec.indexOf("### Parties"));
  it("says each adopting object maps its states with a states map, and an appointment has one staff member", () => {
    expect(scheduled).toMatch(/states map/i);
    expect(scheduled).not.toMatch(/`bookings\.appointment` and `jobs\.visit` \(crew\)/);
  });
});
