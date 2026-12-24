// Equipment (stage 59, step 3; ADR 0862): the register of what a business owns and must look
// after (a gym's treadmills, racks and sauna; a tradesperson's tools, test gear and vans), and the
// faults staff report on it. Any product can turn it on (`packs` in its product.ts); it needs no
// other pack.
//
// Everything that is a rule is the host's, declared here as behaviours (ADR 0404):
//   - an item's tag (the code on its sticker) is `unique` among items in or out of service (ADR
//     0502), folded (ADR 0864: case and outer spaces never count, the host keeps it trimmed and
//     upper case): the database refuses a second, however it is written (a form, the assistant,
//     an import). A retired item gives its tag up, for the replacement wearing the old sticker;
//   - a record in a state only tools leave stays out of the Trash but for those tools' hands
//     (ADR 0863): an out-of-service item, or an open fault, is not made to vanish by a member; an
//     open fault holds its item (`holds`), so an item with open faults is a manager's to Trash;
//   - the tag is given when the item is added (by the form or the admin's import) and then
//     changed only by a manager's `correctTag` (`lockedIn` every state, ADR 0865), and a fault's
//     item is the report's (`readOnly`): no retag or re-point frees a sticker or moves a safety
//     risk;
//   - why an item is out, and a fault's severity and words once reported, are written by the
//     pack's tools only (`readOnly`), so a safety risk is never quietly lowered; a manager
//     corrects them with `correctOutReason` and `correctFault`;
//   - an item is in service, out of service or retired (`states`, ADR 0425). Out of service is a
//     move only the tools `takeOut` and `reportFault` make (ADR 0513), for anyone holding
//     `equipment:report`, and an AI's call waits for a person (`personApproves`, ADR 0552). Back
//     in service is a move only `putBack` makes: a person's own act (`humanOnly`), and only with
//     `equipment:manage` (decision 4). Retiring is `retire`'s, a manager's (ADR 0625);
//   - a fault is reported, acknowledged, then fixed, not a fault or a duplicate; every move after
//     the report is `triage`'s, a manager's, and every close says why.
// The tools in tools.ts compose the host's operations and add no rule of their own.
//
// Step 5 opens it to signed-in members (reviewed, ADR 0402): they read the items the business
// lists (`signedIn`), so what is out of order, report a fault on one (reportFaultAsMember, over
// my.create, the host setting them as its reporter) and read their own reports (`customer`); a
// manager alone lists or unlists an item once it is added (setListed).
//
// Step 4 adds service plans and maintenance: a plan is a series on fixed dates (`recurring`'s
// interval rule, ADR 0860) that makes one item's maintenance a year ahead; a maintenance is due,
// then done, missed or cancelled, every move a tool's; an inspection is a maintenance that carries
// a checklist (ADR 0650), overseen by the equipment managers and done before the maintenance is
// (`oversees`, `requiredFor`, `onMissed`, ADR 0861). Step 6 adds the views and the notices for
// overdue maintenance, warranties and renewals. The Task per maintenance, the dashboard and the
// blocks (step 7) come later.
import { defineExtension } from "@composable-os/sdk";
import { equipmentAutomations } from "./automations.ts";
import {
  closeMaintenance,
  correctFault,
  correctOutReason,
  correctTag,
  costs,
  FAULT,
  finishMaintenance,
  finishMaintenanceFor,
  ITEM,
  inspection,
  inspectionCorrect,
  inspectionDone,
  inspectionRuns,
  item,
  MAINTENANCE,
  MANAGE,
  maintenance,
  myMaintenance,
  PLAN,
  putBack,
  REPORT,
  register,
  reportFault,
  reportFaultAsMember,
  reportFaultOnly,
  retire,
  setListed,
  takeOut,
  tick,
  triage,
  WORK,
} from "./tools.ts";

/** The categories a register starts with (decision 1: to be checked with the business). */
const CATEGORIES = [
  { value: "cardio", label: "Cardio" },
  { value: "strength", label: "Strength" },
  { value: "free_weights", label: "Free weights" },
  { value: "studio", label: "Studio" },
  { value: "wet_area", label: "Wet area" },
  { value: "tool", label: "Tool" },
  { value: "test_gear", label: "Test gear" },
  { value: "vehicle", label: "Vehicle" },
  { value: "other", label: "Other" },
];

/** The fault moves `triage` makes: from either open state, each with why. */
const OPEN_FAULT = ["reported", "acknowledged"];

/** The weekdays of a plan in weeks (ISO order, Monday first). */
const WEEKDAYS = [
  { value: "mon", label: "Monday" },
  { value: "tue", label: "Tuesday" },
  { value: "wed", label: "Wednesday" },
  { value: "thu", label: "Thursday" },
  { value: "fri", label: "Friday" },
  { value: "sat", label: "Saturday" },
  { value: "sun", label: "Sunday" },
];

export default defineExtension({
  id: "equipment",
  version: "0.3.0",
  contractVersion: 1,
  tier: "general",
  label: "Equipment",
  description:
    "A register of what the business owns and looks after, with tags, suppliers, costs and " +
    "warranties; faults reported by staff; items taken out of service by any staff member and " +
    "put back by a manager.",
  permissions: {
    // query.sql: the register's one read, items with their supplier and open faults over the
    // rec_* views. organisation: the supplier's name on an item.
    read: ["organisation"],
    // notification.send: the member's report told to the keeper or the admins (automations.ts).
    // me.family: a member's own Person, for the key that holds one open report per member per
    // item (reportFaultAsMember). my.* is not listed: it is granted by object.
    // fieldOptions.list: a location's name in the notice of a member's report.
    // settings.get: the organisation's time zone, for the day a warranty ends and the day an item
    // was retired.
    operations: [
      "query.sql",
      "me.family",
      "notification.send",
      "fieldOptions.list",
      "settings.get",
      // An inspection's checklist (step 4): the host's shared checklist operations.
      "checklist.forRecord",
      "checklist.tick",
      "checklist.complete",
      "checklist.runs",
      "checklist.correct",
    ],
    modules: ["ops"],
  },
  // Reporting (and taking out of service) is every staff member's, and a coach's or a cleaner's
  // when an admin grants it (ADR 0600). Managing is restricted (ADR 0625): admins hold it, and
  // whoever an admin grants it to.
  grantable: [REPORT, WORK, MANAGE],
  restricted: [MANAGE],
  grantableLabels: {
    [REPORT]:
      "Equipment: see the register, report a fault and take an item out of service. For a " +
      "{term:staffmember}, a cleaner or anyone with another role who works on the floor.",
    [WORK]:
      "Equipment: see and finish the maintenance assigned to them, and tick their inspections' " +
      "checklists. For whoever services or checks the equipment.",
    [MANAGE]:
      "Equipment: add service plans, finish or close anyone's maintenance, read how inspections " +
      "went; put items back in service, retire them, acknowledge and close faults, and " +
      "correct a fault's report, why an item is out of service or an item's tag",
  },
  objects: {
    item: {
      label: "Item",
      plural: "Equipment",
      icon: "wrench",
      titleField: "name",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "Add equipment", fields: ["name", "category", "location", "tag"] },
      owner: "keeper",
      description:
        "One thing the business owns and looks after: a machine, a rack, a tool, a van. In " +
        "service, out of service (why, since when) or retired. Its tag is the code on its " +
        "sticker, unique in the register.",
      place: { key: "equipment", order: 70 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        category: {
          type: "select",
          label: "Category",
          editableOptions: true,
          options: CATEGORIES,
        },
        // Where it is (the owner, 2026-12-11): a pick-or-add list like the category, so the same
        // room is written one way and offered next time. It was the free-text `place`, which the
        // menu's places made confusing; a text field does not become a select in place (a lossy
        // type change, ADR 0024), so `location` is new and the core's fieldOptions.carry copies the old values in.
        location: {
          type: "select",
          label: "Location",
          editableOptions: true,
          options: [],
          description:
            "Where it is: a room, an area of the floor, a van. Pick one, or add a new one, which " +
            "is then offered for every item.",
        },
        // Replaced by `location` (0.2.0): kept, out of every form and page, until each client's
        // values are copied (fieldOptions.carry, which the Gym product's setup runs once), then
        // removed in a later version. Nothing but that copy reads it; nothing writes it.
        place: {
          type: "text",
          label: "Place (before Location)",
          readOnly: true,
          internal: true,
          description:
            "The free-text place an item had before Location, copied into Location once.",
        },
        tag: {
          type: "text",
          label: "Tag",
          description:
            "The code on its sticker. No two items in the register share one; an import matches " +
            "on it. Given when the item is added; after that only a manager changes it " +
            "(correctTag).",
          // The sticker stays with its machine (ADR 0865, the review of PR #502): once the item
          // exists, in any state, only the pack's correctTag (a manager's) changes it. So no
          // retag, before or after a take-out or under an open fault, frees it for a new item.
          lockedIn: ["in_service", "out_of_service", "retired"],
        },
        make: { type: "text", label: "Make" },
        model: { type: "text", label: "Model" },
        serial: { type: "text", label: "Serial number" },
        boughtOn: { type: "date", label: "Bought on" },
        cost: {
          type: "currency",
          label: "Cost",
          min: 0,
          description: "What it cost to buy, in the base currency. Seen by every staff member.",
        },
        supplier: {
          type: "relation",
          label: "Supplier",
          to: "organisation",
          description: "Who supplied it, and who services it under warranty.",
        },
        warrantyUntil: { type: "date", label: "Warranty until" },
        warrantyNotes: { type: "longText", label: "Warranty notes" },
        photo: { type: "image", label: "Photo" },
        keeper: {
          type: "user",
          label: "Keeper",
          description: "Who looks after it. Empty: the managers.",
        },
        issuedTo: {
          type: "user",
          label: "Who has it",
          description: "Who has it now (a tool or a van out with someone).",
        },
        renewalDue: {
          type: "date",
          label: "Renewal due",
          description: "A date it must be renewed by (a van's registration).",
        },
        listForMembers: {
          type: "select",
          label: "Listed for {term:customers}",
          default: "not_listed",
          options: [
            { value: "listed", label: "Listed" },
            { value: "not_listed", label: "Not listed" },
          ],
          description:
            "Whether {term:customers} may see it in the out-of-order list and report a fault on it. Not " +
            "listed until someone chooses; after the item is added only a manager changes it " +
            "(setListed); retiring an item unlists it.",
          // Who may hide an item from members is a manager (ADR 0862, step 5): once the item
          // exists, only the pack's setListed (equipment:manage) and retire change it, so nobody
          // unlists a machine that must not be used from the members' Out of order list.
          lockedIn: ["in_service", "out_of_service", "retired"],
        },
        state: {
          type: "select",
          label: "State",
          default: "in_service",
          track: "timeline",
          options: [
            { value: "in_service", label: "In service", color: "green" },
            { value: "out_of_service", label: "Out of service", color: "red" },
            { value: "retired", label: "Retired", color: "gray" },
          ],
        },
        outSince: {
          type: "datetime",
          label: "Out of service since",
          readOnly: true,
          description:
            "When it was taken out of service. Set when it is taken out, cleared when put back.",
        },
        outReason: {
          type: "text",
          label: "Why out of service",
          readOnly: true,
          description:
            "Why it must not be used. Given when it is taken out; written only by the tools " +
            "(a manager corrects it with correctOutReason), cleared when it is put back.",
        },
        notes: { type: "longText", label: "Notes" },
        retiredFlag: {
          type: "formula",
          label: "Retired",
          description: "True once retired: no fault is reported on it any more.",
          expression: 'coalesce(state, "in_service") == "retired"',
        },
      },
      indexes: [
        ["state", "category"],
        ["category"],
        ["keeper"],
        ["warrantyUntil"],
        // The members' read (signedIn): the listed items, out of service first.
        ["listForMembers", "state"],
      ],
      // Every signed-in member reads the items the business lists (decision 5, ADR 0447): their
      // name, category, location, state and since when out of service, and nothing else (no cost,
      // supplier, notes, keeper, tag or why). The Out of order list is those out of service.
      signedIn: {
        read: ["name", "category", "location", "state", "outSince"],
        when: { field: "listForMembers", in: ["listed"] },
      },
      // The code on its sticker names one item in or out of service (ADR 0502): the database
      // refuses the second, whoever writes it, an import included. Folded (ADR 0864): `tm-03 `
      // is `TM-03`. A retired item gives its tag up to its replacement; one without a tag is
      // not compared.
      unique: [{ fields: ["tag"], states: ["in_service", "out_of_service"], fold: true }],
      states: {
        field: "state",
        initial: "in_service",
        moves: [
          // Any staff member with equipment:report, through the two tools only (decision 4);
          // an AI's call waits for a person (personApproves, ADR 0552). Never a record write.
          {
            from: "in_service",
            to: "out_of_service",
            by: ["host"],
            tools: ["takeOut", "reportFault"],
            requires: ["outReason"],
          },
          // Back in service: a person with equipment:manage, never an AI (humanOnly).
          { from: "out_of_service", to: "in_service", by: ["host"], tools: ["putBack"] },
          // Retired: a manager's, with why, and unlisted for members in the same write.
          {
            from: ["in_service", "out_of_service"],
            to: "retired",
            by: ["host"],
            tools: ["retire"],
            requires: ["notes"],
            final: true,
          },
        ],
      },
    },
    fault: {
      label: "Fault",
      plural: "Faults",
      icon: "triangle-alert",
      titleField: "title",
      titleDefault: { from: ["item"], suffix: " fault" },
      description:
        "A report that something is wrong with an item: what is wrong and how bad. Reported by " +
        "staff or a signed-in {term:customer}, then acknowledged and closed as fixed, not a fault or a " +
        "duplicate by a manager.",
      place: { key: "equipment", order: 71 },
      fields: {
        title: { type: "text", label: "Title" },
        // The item the report is about: set by the report tools, never re-pointed (a safety risk
        // does not move to another machine).
        item: {
          type: "relation",
          label: "Item",
          to: "equipment.item",
          readOnly: true,
        },
        // What is wrong and how bad are the report's, written by the report tools only (a
        // manager corrects them with correctFault): a safety risk is never quietly lowered.
        description: {
          type: "longText",
          label: "What is wrong",
          readOnly: true,
          description: "What is wrong with it. Do not describe an injury here.",
        },
        severity: {
          type: "select",
          label: "How bad",
          default: "not_working",
          readOnly: true,
          options: [
            { value: "safety_risk", label: "Safety risk", color: "red" },
            { value: "not_working", label: "Not working", color: "orange" },
            { value: "worn", label: "Worn or cosmetic", color: "gray" },
          ],
        },
        photo: { type: "image", label: "Photo" },
        reportedBy: {
          type: "user",
          label: "Reported by",
          readOnly: true,
          description: "The staff member who reported it, set by the report.",
        },
        reportedByName: {
          type: "text",
          label: "Reported by",
          snapshotOf: "reportedBy",
          readOnly: true,
        },
        // A member who reported it (step 5): set by the host to the caller, never given. Not
        // required, so erasing the member clears it and the fault stays as the item's history.
        reporter: {
          type: "relation",
          label: "Reported by {term:customer}",
          to: "person",
          readOnly: true,
          description: "The signed-in {term:customer} who reported it, set by the host.",
        },
        reportKey: {
          type: "text",
          label: "Report key",
          readOnly: true,
          internal: true,
          description:
            "Set by the report: the same report again, or a retry, finds this fault while it is open.",
        },
        state: {
          type: "select",
          label: "State",
          default: "reported",
          track: "timeline",
          options: [
            { value: "reported", label: "Reported", color: "orange" },
            { value: "acknowledged", label: "Acknowledged", color: "blue" },
            { value: "fixed", label: "Fixed", color: "green" },
            { value: "not_a_fault", label: "Not a fault", color: "gray" },
            { value: "duplicate", label: "Duplicate", color: "gray" },
          ],
        },
        maintenance: {
          type: "relation",
          label: "Repair",
          to: "equipment.maintenance",
          readOnly: true,
          description: "The maintenance that fixed it, named when it is closed as fixed.",
        },
        closedWhy: {
          type: "text",
          label: "Closed because",
          description: "Why it was closed: what fixed it, or why it is not a fault.",
        },
      },
      indexes: [
        ["item", "state"],
        ["state", "severity"],
        // A member's own reports (My reports), newest first.
        ["reporter", "createdAt"],
      ],
      // A member reads their own reports (My reports, decision 2): which item, what they said, how
      // bad, its state and when. Never who else reported, why it was closed, or the staff's
      // notes. They make one only through reportFaultAsMember (the reviewed customer write, ADR
      // 0402), which sets what it says; nothing of it is theirs to change after.
      customer: {
        field: "reporter",
        read: ["item", "description", "severity", "state", "createdAt"],
        write: [],
      },
      // One open fault per report (a retry of a call stopped part way makes no second).
      unique: [{ fields: ["reportKey"], states: OPEN_FAULT }],
      states: {
        field: "state",
        initial: "reported",
        // Nobody reports a fault on a retired item, staff and tools included.
        // Every report names its item (read-only, so `required` is the create rule's).
        create: { closed: "item.retiredFlag", requires: ["item"] },
        // While open, a fault keeps its item out of the Trash but for whoever may triage it (ADR
        // 0863, amended): the safety risk never leaves the register with the item.
        holds: "item",
        // Triage is a manager's (equipment:manage), through `triage` only: a record write cannot
        // close a fault, and an AI's triage waits for a person.
        moves: [
          { from: "reported", to: "acknowledged", by: ["host"], tools: ["triage"] },
          {
            from: OPEN_FAULT,
            to: "fixed",
            by: ["host"],
            tools: ["triage"],
            requires: ["closedWhy"],
            final: true,
          },
          {
            from: OPEN_FAULT,
            to: "not_a_fault",
            by: ["host"],
            tools: ["triage"],
            requires: ["closedWhy"],
            final: true,
          },
          {
            from: OPEN_FAULT,
            to: "duplicate",
            by: ["host"],
            tools: ["triage"],
            requires: ["closedWhy"],
            final: true,
          },
        ],
      },
    },
    plan: {
      label: "Service plan",
      plural: "Service plans",
      icon: "calendar-sync",
      titleField: "title",
      byHand: {
        label: "New service plan",
        help: "Makes this item's maintenance ahead on fixed dates, a year ahead.",
        fields: ["item", "title", "kind", "unit", "every", "firstDate", "time", "assignee"],
      },
      description:
        "A series that makes one item's maintenance on fixed dates: every so many weeks on " +
        "chosen weekdays, every so many months on a day, or every so many years on a date, " +
        "counted from its first date and never from when the last was done. It may name who " +
        "does it, the supplier and a checklist; each maintenance it makes carries them.",
      place: { key: "equipment", order: 72 },
      fields: {
        title: { type: "text", label: "Title", required: true },
        item: { type: "relation", label: "Item", to: "equipment.item", required: true },
        kind: {
          type: "select",
          label: "Kind",
          default: "service",
          options: [
            { value: "service", label: "Service" },
            { value: "inspection", label: "Inspection" },
            { value: "safety_test", label: "Safety test" },
          ],
        },
        unit: {
          type: "select",
          label: "Repeats every",
          default: "month",
          required: true,
          options: [
            { value: "week", label: "Weeks" },
            { value: "month", label: "Months" },
            { value: "year", label: "Years" },
          ],
        },
        every: {
          type: "number",
          label: "How many",
          description: "Every this many weeks, months or years. Empty: every one.",
          min: 1,
          max: 100,
          step: 1,
          default: 1,
        },
        weekdays: {
          type: "multiSelect",
          label: "Weekdays",
          options: WEEKDAYS,
          description: "For a plan in weeks: the days of the week.",
        },
        day: {
          type: "number",
          label: "Day of the month",
          description:
            "For months and years. Empty: the first date's day. In a shorter month, its last day.",
          min: 1,
          max: 31,
          step: 1,
        },
        month: {
          type: "number",
          label: "Month",
          description: "For years: 1 to 12. Empty: the first date's month.",
          min: 1,
          max: 12,
          step: 1,
        },
        time: {
          type: "text",
          label: "Starts at (local time)",
          format: "timeOfDay",
          required: true,
          default: "09:00",
        },
        firstDate: { type: "date", label: "First date", required: true },
        lastDate: { type: "date", label: "Last date", description: "Empty: ongoing." },
        timezone: { type: "timezone", label: "Time zone" },
        windowDays: {
          type: "number",
          label: "Days to do it in",
          description: "How long each maintenance stays open, from its start to its due-by time.",
          min: 1,
          max: 90,
          step: 1,
          default: 7,
          required: true,
        },
        assignee: {
          type: "user",
          label: "Who does it",
          description:
            "Empty: each maintenance is made with nobody on it, for a manager to assign.",
        },
        supplier: {
          type: "relation",
          label: "Supplier",
          to: "organisation",
          description: "The outside company that does it, if one does.",
        },
        // What staff are asked to check: a person's to change (ADR 0650).
        checklist: {
          type: "checklist",
          label: "Checklist",
          description:
            "Ticked off on each maintenance it makes by whoever does it: its inspection record. " +
            "Empty: none.",
          personApproves: true,
        },
        status: {
          type: "select",
          label: "Status",
          default: "active",
          track: "timeline",
          options: [
            { value: "active", label: "Active", color: "green" },
            { value: "ended", label: "Ended", color: "gray" },
          ],
        },
      },
      states: {
        field: "status",
        initial: "active",
        moves: [{ from: "active", to: "ended", by: ["staff"], final: true }],
      },
      // Fixed on the calendar from the first date (decision 6, ADR 0860): a late one never moves
      // the next. Made a year ahead (the host's longest horizon), each once.
      recurring: {
        generates: "maintenance",
        link: "plan",
        rule: {
          unit: "unit",
          every: "every",
          weekdays: "weekdays",
          day: "day",
          month: "month",
          time: "time",
          lengthDays: "windowDays",
          from: "firstDate",
          until: "lastDate",
          zone: "timezone",
        },
        into: { starts: "startsAt", ends: "dueBy", zone: "zone", changed: "changed" },
        copy: {
          title: "title",
          item: "item",
          kind: "kind",
          assignee: "assignee",
          supplier: "supplier",
          checklist: "checklist",
        },
        cancel: "cancelled",
        ended: { field: "status", in: ["ended"] },
        horizonDays: 366,
      },
      indexes: [["status"], ["item"]],
    },
    maintenance: {
      label: "Maintenance",
      plural: "Maintenance",
      icon: "calendar-clock",
      titleField: "title",
      byHand: {
        label: "New maintenance",
        fields: ["item", "title", "kind", "startsAt", "dueBy", "assignee"],
      },
      owner: "assignee",
      description:
        "One dated piece of work on one item: a service, an inspection, a safety test or a " +
        "repair, made by a service plan or by hand. Due, then done (with how it went), missed " +
        "or cancelled. An inspection carries a checklist and is finished only once it is done.",
      place: { key: "equipment", order: 73 },
      fields: {
        title: { type: "text", label: "Title", required: true },
        item: { type: "relation", label: "Item", to: "equipment.item", required: true },
        plan: {
          type: "relation",
          label: "Service plan",
          to: "equipment.plan",
          readOnly: true,
          description: "The plan that made it. Empty for one made by hand.",
        },
        kind: {
          type: "select",
          label: "Kind",
          default: "service",
          options: [
            { value: "service", label: "Service" },
            { value: "inspection", label: "Inspection" },
            { value: "safety_test", label: "Safety test" },
            { value: "repair", label: "Repair" },
          ],
        },
        startsAt: { type: "datetime", label: "Starts", required: true },
        dueBy: { type: "datetime", label: "Due by", required: true },
        // Left empty, the organisation's zone (ADR 0460).
        zone: { type: "timezone", label: "Time zone", required: true },
        assignee: {
          type: "user",
          label: "Who does it",
          description: "Empty: nobody yet.",
        },
        supplier: { type: "relation", label: "Supplier", to: "organisation" },
        checklist: {
          type: "checklist",
          label: "Checklist",
          description: "Ticked off by whoever does it: the inspection record. Empty: none.",
          personApproves: true,
        },
        outcome: {
          type: "select",
          label: "How it went",
          options: [
            { value: "passed", label: "Passed", color: "green" },
            { value: "passed_with_faults", label: "Passed with faults", color: "orange" },
            { value: "failed", label: "Failed", color: "red" },
          ],
        },
        cost: {
          type: "currency",
          label: "Cost",
          min: 0,
          description: "What it cost, in the base currency. Seen by every staff member.",
        },
        reference: {
          type: "text",
          label: "Supplier's reference",
          description: "The supplier's invoice or job number.",
        },
        notes: { type: "longText", label: "Notes" },
        state: {
          type: "select",
          label: "State",
          default: "due",
          track: "timeline",
          options: [
            { value: "due", label: "Due", color: "blue" },
            { value: "done", label: "Done", color: "green" },
            { value: "missed", label: "Missed", color: "red" },
            { value: "cancelled", label: "Cancelled", color: "gray" },
          ],
        },
        changed: {
          type: "boolean",
          label: "Changed from its plan",
          readOnly: true,
          description: "Moved, or its state changed, by hand: its plan no longer changes it.",
        },
      },
      states: {
        field: "state",
        initial: "due",
        moves: [
          // Done: its person's or a manager's, through the tools only, saying how it went; the
          // host refuses it while an inspection's checklist is not done (requiredFor).
          {
            from: "due",
            to: "done",
            by: ["host"],
            tools: ["finishMaintenance", "finishMaintenanceFor"],
            requires: ["outcome"],
            final: true,
          },
          // Missed: the host when its checklist's run is closed missed, or a manager.
          { from: "due", to: "missed", by: ["host"], tools: ["closeMaintenance"], final: true },
          // Cancelled: a manager, or the host when its plan ends or a closure covers it.
          {
            from: "due",
            to: "cancelled",
            by: ["host"],
            tools: ["closeMaintenance"],
            final: true,
          },
        ],
      },
      // Its inspection record (ADRs 0650, 0861): the run its person ticks from its start until 2
      // hours after it is due by, read by them and the equipment managers (not who rosters), and
      // done before the maintenance is; a run closed missed moves it to missed.
      checklists: {
        template: "checklist",
        who: "assignee",
        opens: "startsAt",
        closes: "dueBy",
        live: ["due"],
        oversees: MANAGE,
        requiredFor: ["done"],
        onMissed: "missed",
      },
      indexes: [["item", "startsAt"], ["assignee", "state"], ["state", "dueBy"], ["plan"]],
    },
  },
  recordTabs: {
    itemMaintenance: {
      label: "Maintenance",
      on: ITEM,
      tab: "maintenance",
      view: {
        type: "table",
        object: MAINTENANCE,
        relation: "item",
        columns: ["title", "kind", "startsAt", "dueBy", "assignee", "state", "outcome", "cost"],
        sort: { field: "startsAt", direction: "desc" },
      },
      order: 5,
    },
    itemFaults: {
      label: "Faults",
      on: ITEM,
      tab: "faults",
      view: {
        type: "table",
        object: FAULT,
        relation: "item",
        columns: ["title", "severity", "state", "reportedByName", "createdAt"],
        sort: { field: "createdAt", direction: "desc" },
      },
      order: 10,
    },
  },
  tools: {
    register,
    item,
    reportFault,
    reportFaultOnly,
    takeOut,
    putBack,
    retire,
    triage,
    correctFault,
    correctOutReason,
    correctTag,
    setListed,
    reportFaultAsMember,
    myMaintenance,
    maintenance,
    finishMaintenance,
    finishMaintenanceFor,
    closeMaintenance,
    inspection,
    tick,
    inspectionDone,
    inspectionRuns,
    inspectionCorrect,
    costs,
  },
  views: {
    maintenanceDue: {
      label: "Maintenance due",
      object: MAINTENANCE,
      filter: { field: "state", op: "eq", value: "due" },
      sort: { field: "dueBy", direction: "asc" },
      columns: ["title", "item", "kind", "startsAt", "dueBy", "assignee", "supplier"],
    },
    maintenanceHistory: {
      label: "Maintenance history",
      object: MAINTENANCE,
      filter: { field: "state", op: "in", value: ["done", "missed"] },
      sort: { field: "dueBy", direction: "desc" },
      columns: ["title", "item", "kind", "dueBy", "state", "outcome", "cost", "reference"],
    },
    openFaults: {
      label: "Open faults",
      object: FAULT,
      filter: { field: "state", op: "in", value: OPEN_FAULT },
      sort: { field: "createdAt", direction: "desc" },
      columns: ["title", "item", "severity", "state", "reportedByName", "createdAt"],
    },
    outOfService: {
      label: "Out of service",
      object: ITEM,
      filter: { field: "state", op: "eq", value: "out_of_service" },
      sort: { field: "outSince", direction: "asc" },
      columns: ["name", "category", "location", "outReason", "outSince", "keeper"],
    },
    warranties: {
      label: "Warranties",
      object: ITEM,
      filter: { field: "warrantyUntil", op: "is_not_null" },
      sort: { field: "warrantyUntil", direction: "asc" },
      columns: ["name", "category", "supplier", "warrantyUntil", "state"],
    },
    plans: {
      label: "Service plans",
      object: PLAN,
      columns: ["title", "item", "kind", "every", "unit", "firstDate", "assignee", "status"],
    },
  },
  automations: equipmentAutomations,
});
