// Rostering (stage 45 step 4, ADR 0626): who works when. Duties that are not classes (cleaning,
// opening up), the weekly pattern of each (a duty series and its regular person), the dated duty
// shifts the host makes from it, and the roster's tools over every shift on the host: Bookings'
// classes too, when it is installed, through the host's own read. It requires nothing: a business
// with shifts and no classes uses it alone, and a cleaner is not a coach.
//
// Everything that is a rule is the host's, declared here (ADR 0404):
//   - a duty series makes its shifts ahead in local time across clock changes (`recurring`, ADR
//     0500), as far ahead as the duty horizon setting says (8 weeks by default, decision 17); a
//     person or time changed by hand on one date stays that date's own (ADR 0620);
//   - a duty shift is its person's shift (`staffed`, ADR 0621): one staff account is never on two
//     overlapping shifts, classes and duties alike, refused by the database for every writer, and
//     each write answers its warnings (away, not qualified for the duty, nobody on it);
//   - offers, takes, the cut-off, unavailability, qualifications, the notices and who may roster
//     are the host's (ADRs 0622 to 0625), read from this pack's settings (`staffing`);
//   - who is on a duty shift, and a duty series' regular person, are a person's to change
//     (`personApproves`): an assistant's change waits for a person.
// The tools in tools.ts compose the host's tool-only `staffing.*` operations (and `checklist.*`
// for a duty shift's checklist) and add no rules.
//
// Who may do what (the permissions are the pack's, ADRs 0600 and 0625):
//   - `rostering:team`: the team role's (a cleaner with no other access): the roster, their own
//     shifts, offers and takes, their unavailability, their calendar feed;
//   - `rostering:roster`: the same tools, grantable, for an account with another role (a coach's
//     `bookings.staffmember`); ordinary staff hold the tools anyway;
//   - `rostering:manage`: restricted, held by admins and by grant only (decision 16, nobody at
//     first): put people on shifts, qualifications, others' unavailability, the uncovered shifts,
//     marking a shift not worked. Its holders are the rosterers the host tells and lets roster
//     (`staffing.rosters`);
//   - `rostering:pay` (step 6, ADR 0627): restricted, held by admins and by grant only: who is
//     counted for pay, the pay periods' totals, lock, reopen and export. Every pay tool is a
//     person's only (`humanOnly`): an assistant never reads or changes pay, whatever is granted.
//     The host holds no rates and no money: hours and counts, which payroll applies rates to.
//   - every rostered person's own totals for a pay period (`myPayPeriods`, `myPay`, the team's;
//     the owner's decision of 2026-11-24): their own hours and shifts only, a person's own read
//     (`humanOnly`), worked out exactly as the pay totals are; nothing about anyone else.
//   - the time worked and leave (stage 58 step 5, ADRs 0850, 0851 and 0853), once the business
//     switches recording on (`recordsTime`): the team record their own time (`clockIn`,
//     `clockOut`, `enterTime`, `editTime`, `withdrawTime`, `myTime`) and ask for leave
//     (`leaveTypes`, `requestLeave`, `cancelLeave`, `myLeave`, `myBalances`); whoever rosters
//     approves time and leave (`timeWaiting`, `differences`, `approveTime`, `rejectTime`,
//     `reopenTime`, `enterTimeFor`, `leavePending`, `approveLeave`, `declineLeave`,
//     `requestLeaveFor`, `cancelApprovedLeave`); whoever handles pay sets leave types and balances
//     (`saveLeaveType`, `leaveBalances`, `setBalance`, `adjustBalance`). Every one but the list of
//     leave types and saving a type is a person's at the screen (`humanOnly`): no assistant
//     records, decides or reads anyone's time or leave. The host holds every rule and every word
//     its notices say.
//   - every rostered person's own private calendar feed (step 5, ADR 0628): `feed`, `feedRotate`
//     and `feedRevoke`, the team's, a person's own acts; the host serves the feed and keeps only
//     its token's hash.
// The screens (step 7, ADR 0629) are this pack's blocks (blocks/) over its headless entry
// (client/): they show what the tools answer and decide nothing.
//
// A duty may carry a checklist (step 4b, ADR 0650): a template the business writes in Settings →
// Checklists, picked on the duty (`checklist`, a person's to change). Each of its shifts gets a run
// of it, made by the host, which the shift's person ticks off (`checklist`, `tick`,
// `checklistDone`), and whoever rosters reads how they went (`checklistRuns`) and adds corrections
// (`checklistCorrect`). Who ticks, the window, a done run never changing, and who reads a run are
// the host's (the `checklists` declaration below); every checklist tool is a person's own.
//
// Certificates (stage 186, ADR 2460): what the business asks its staff for (first aid, a working
// with children check), needed or nice to have, by kind of work or by role; what each person holds;
// and what one that has run out does (`certificateRule`). The records and every rule are the
// host's (`staffing.certificates.*`); the tools are certificate-tools.ts.
import { defineExtension } from "@composable-os/sdk";
import {
  certificateCheck,
  certificateDrop,
  certificateHold,
  certificateRemove,
  certificateSave,
  certificateShow,
  certificatesAsked,
  certificatesPerson,
  certificatesTeam,
} from "./certificate-tools.ts";
import {
  addException,
  hoursWeek,
  setUsualHours,
  undoException,
  usualHours,
} from "./hours-tools.ts";
import {
  adjustBalance,
  approveLeave,
  approveTime,
  assign,
  away,
  awayFor,
  awayList,
  back,
  cancelApprovedLeave,
  cancelLeave,
  candidates,
  check,
  checklist,
  checklistCorrect,
  checklistDone,
  checklistRuns,
  clockIn,
  clockOut,
  declineLeave,
  differences,
  editTime,
  enterTime,
  enterTimeFor,
  exportPeriod,
  feed,
  feedRevoke,
  feedRotate,
  follow,
  leaveBalances,
  leavePending,
  leaveTypes,
  lock,
  markNotWorked,
  me,
  mine,
  myAway,
  myBalances,
  myLeave,
  myPay,
  myPayPeriods,
  myTime,
  offer,
  offers,
  patterns,
  payBases,
  payBasis,
  people,
  periods,
  periodTotals,
  planCheck,
  qualifications,
  qualify,
  rejectTime,
  reopen,
  reopenTime,
  requestLeave,
  requestLeaveFor,
  saveLeaveType,
  setBalance,
  setPattern,
  take,
  tick,
  timeWaiting,
  uncovered,
  week,
  withdraw,
  withdrawTime,
} from "./tools.ts";

const WEEKDAYS = [
  { value: "mon", label: "Monday" },
  { value: "tue", label: "Tuesday" },
  { value: "wed", label: "Wednesday" },
  { value: "thu", label: "Thursday" },
  { value: "fri", label: "Friday" },
  { value: "sat", label: "Saturday" },
  { value: "sun", label: "Sunday" },
];

/** Why someone does not work a weekday, when a reason was given (stage 104 step 8). */
const DAY_OFF_REASONS = [
  { value: "tafe", label: "TAFE" },
  { value: "training", label: "Training" },
  { value: "rdo", label: "RDO" },
  { value: "other", label: "Other" },
];

const COLOURS = ["slate", "red", "orange", "amber", "green", "teal", "blue", "violet", "pink"].map(
  (value) => ({ value, label: value[0]?.toUpperCase() + value.slice(1) }),
);

export default defineExtension({
  id: "rostering",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Rostering",
  description:
    "Who works when: duties that are not classes, their weekly pattern and dated shifts, and the " +
    "roster of every shift, with offers, takes and time off.",
  permissions: {
    operations: [
      "staffing.week",
      "staffing.check",
      "staffing.assign",
      "staffing.offer",
      "staffing.withdraw",
      "staffing.take",
      "staffing.offers",
      "staffing.away",
      "staffing.back",
      "staffing.awayList",
      "staffing.qualify",
      "staffing.qualifications",
      "staffing.uncovered",
      "staffing.markNotWorked",
      "staffing.payBasis",
      "staffing.payBases",
      "staffing.payPeriod.list",
      "staffing.payPeriod.totals",
      "staffing.payPeriod.lock",
      "staffing.payPeriod.reopen",
      "staffing.payPeriod.export",
      "staffing.myPay.periods",
      "staffing.myPay",
      "staffing.me",
      "staffing.hours.set",
      "staffing.hours.clear",
      "staffing.hours.list",
      "staffing.candidates",
      "staffing.people",
      "staffing.patterns",
      "staffing.setPattern",
      "staffing.follow",
      "staffing.planCheck",
      "staffing.feed.status",
      "staffing.feed.rotate",
      "staffing.feed.revoke",
      "staffing.time.clockIn",
      "staffing.time.clockOut",
      "staffing.time.enter",
      "staffing.time.edit",
      "staffing.time.withdraw",
      "staffing.time.mine",
      "staffing.time.waiting",
      "staffing.time.differences",
      "staffing.time.approve",
      "staffing.time.reject",
      "staffing.time.reopen",
      "staffing.time.enterFor",
      "staffing.leave.types",
      "staffing.leave.saveType",
      "staffing.leave.request",
      "staffing.leave.requestFor",
      "staffing.leave.cancel",
      "staffing.leave.mine",
      "staffing.leave.pending",
      "staffing.leave.approve",
      "staffing.leave.decline",
      "staffing.leave.cancelApproved",
      "staffing.leave.balances",
      "staffing.leave.setBalance",
      "staffing.leave.adjust",
      "staffing.certificates.asked",
      "staffing.certificates.save",
      "staffing.certificates.remove",
      "staffing.certificates.team",
      "staffing.certificates.person",
      "staffing.certificates.hold",
      "staffing.certificates.check",
      "staffing.certificates.show",
      "staffing.certificates.drop",
      "checklist.forRecord",
      "checklist.tick",
      "checklist.complete",
      "checklist.runs",
      "checklist.correct",
    ],
    modules: ["ops"],
  },
  objects: {
    duty: {
      label: "Duty",
      plural: "Duties",
      icon: "clipboard-list",
      titleField: "name",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New duty", fields: ["name", "lengthMinutes", "colour"] },
      description:
        "A kind of work that is not a class: cleaning, opening up. Its shifts are made by duty " +
        "series; who may do it is a qualification.",
      navigation: "settings",
      place: { key: "team" },
      fields: {
        name: { type: "text", label: "Name", required: true },
        colour: { type: "select", label: "Colour", options: COLOURS },
        lengthMinutes: {
          type: "number",
          label: "Usual length (minutes)",
          min: 5,
          max: 1440,
          step: 1,
          default: 60,
        },
        place: { type: "text", label: "Where" },
        instructions: { type: "longText", label: "What to do" },
        // A checklist its shifts' people tick off (step 4b, ADR 0650): what staff are asked to
        // do, so a person's to change (an assistant's change waits for a person).
        checklist: {
          type: "checklist",
          label: "Checklist",
          description: "Ticked off on each of its shifts by whoever is on it. Empty: none.",
          personApproves: true,
        },
        active: { type: "boolean", label: "Active", default: true },
      },
    },
    dutyseries: {
      label: "Duty series",
      plural: "Duty series",
      icon: "calendar-sync",
      titleField: "title",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: {
        label: "New weekly duty",
        help: "Makes the duty's shifts on these days every week, eight weeks ahead.",
        fields: ["duty", "weekdays", "time", "length", "firstDate", "staff"],
      },
      titleDefault: { from: ["duty"] },
      description:
        "A duty on chosen weekdays at a local time, from a date, with its regular person. The " +
        "host makes its shifts ahead.",
      place: { key: "team", order: 96 },
      fields: {
        title: { type: "text", label: "Title" },
        duty: { type: "relation", label: "Duty", to: "rostering.duty", required: true },
        weekdays: { type: "multiSelect", label: "Weekdays", options: WEEKDAYS, required: true },
        time: {
          type: "text",
          label: "Starts at (local time)",
          description: "In the series' time zone.",
          format: "timeOfDay",
          required: true,
        },
        length: {
          type: "number",
          label: "Length (minutes)",
          required: true,
          min: 5,
          max: 1440,
          step: 1,
        },
        firstDate: { type: "date", label: "First date", required: true },
        lastDate: { type: "date", label: "Last date", description: "Empty: ongoing." },
        timezone: { type: "timezone", label: "Time zone" },
        // The pattern's person: a person's to change (an assistant's change waits for a person).
        staff: {
          type: "user",
          label: "Regular person",
          description: "Who works it every week. Empty: each shift is made with nobody on it.",
          personApproves: true,
        },
        state: {
          type: "select",
          label: "State",
          track: "timeline",
          options: [
            { value: "active", label: "Active" },
            { value: "ended", label: "Ended" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "active",
        moves: [{ from: "active", to: "ended", by: ["staff"], final: true }],
      },
      recurring: {
        generates: "shift",
        link: "series",
        rule: {
          weekdays: "weekdays",
          time: "time",
          length: "length",
          from: "firstDate",
          until: "lastDate",
          zone: "timezone",
        },
        into: { starts: "startsAt", ends: "endsAt", zone: "timezone", changed: "changed" },
        copy: { title: "title", duty: "duty", staff: "staff" },
        cancel: "cancelled",
        ended: { field: "state", in: ["ended"] },
        // Eight weeks ahead (decision 17), unless the duty horizon setting says otherwise.
        horizonDays: 56,
        horizonSetting: "dutyHorizonDays",
      },
      indexes: [["state"], ["duty"]],
    },
    shift: {
      label: "Duty shift",
      plural: "Duty shifts",
      icon: "calendar-clock",
      titleField: "title",
      // What its records are about in time: its list's calendar (ADR 1051).
      calendar: { date: "startsAt", end: "endsAt" },
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "Add a shift", fields: ["duty", "startsAt", "endsAt", "staff"] },
      titleDefault: { from: ["duty"] },
      description:
        "One dated duty shift: made by a duty series, or a one-off. Its person works it; nobody " +
        "is ever on two shifts at once.",
      place: { key: "team", order: 95 },
      // Live (stage 74, ADR 1030): a change to a duty's shifts tells whoever reads the roster that
      // it changed, never what.
      live: ["duty"],
      fields: {
        title: { type: "text", label: "Title" },
        // Which duty, and so which checklist, a shift is: a person's to change (ADR 0650).
        duty: {
          type: "relation",
          label: "Duty",
          to: "rostering.duty",
          required: true,
          personApproves: true,
        },
        series: {
          type: "relation",
          label: "Duty series",
          to: "rostering.dutyseries",
          readOnly: true,
          description: "The series that made it. Empty for a one-off shift.",
        },
        startsAt: { type: "datetime", label: "Starts", required: true },
        endsAt: { type: "datetime", label: "Ends", required: true },
        // Left empty, the organisation's zone (ADR 0460).
        timezone: { type: "timezone", label: "Time zone", required: true },
        // Who works it: a person's to change (ADR 0626). Empty: nobody (uncovered).
        staff: { type: "user", label: "Person", personApproves: true },
        notes: { type: "longText", label: "Notes" },
        state: {
          type: "select",
          label: "State",
          track: "timeline",
          options: [
            { value: "scheduled", label: "Scheduled" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
        changed: {
          type: "boolean",
          label: "Changed from its series",
          readOnly: true,
          description:
            "Moved, or its state changed, by hand: its series no longer changes it. A person " +
            "changed by hand alone stays this shift's own, and later changes to its series still " +
            "reach the rest.",
        },
      },
      states: {
        field: "state",
        initial: "scheduled",
        moves: [
          { from: "scheduled", to: "cancelled", by: ["staff", "host"] },
          { from: "cancelled", to: "scheduled", by: ["staff"] },
        ],
      },
      // A duty shift is its person's shift (ADR 0621): the time claim, the warnings, offers and
      // takes are the host's, across classes and duties alike.
      staffed: {
        who: { field: "staff" },
        starts: "startsAt",
        ends: "endsAt",
        zone: "timezone",
        kind: "duty",
        live: ["scheduled"],
        place: "duty.place",
        pattern: { link: "series", who: "staff" },
      },
      // Its duty's checklist, ticked off by its person from its start until 2 hours after its end
      // (ADR 0650): the runs, who ticks, a done run kept unchanged and who reads it are the host's.
      checklists: {
        template: "duty.checklist",
        who: "staff",
        opens: "startsAt",
        closes: "endsAt",
        live: ["scheduled"],
      },
      indexes: [["startsAt"], ["staff"], ["state", "startsAt"], ["series"]],
    },
    // A day of the week someone does not work, with why (stage 104 step 8, ADR 1389): Liam's
    // Thursdays at TAFE. Part of a person's usual hours and set with them. The reason is one
    // of four plain kinds, not private words: staff who read records can read it, and nobody
    // held to a role can (issue #1048: an object only its pack's tools write).
    dayoff: {
      label: "Day not worked",
      plural: "Days not worked",
      icon: "calendar-off",
      titleField: "title",
      description:
        "A weekday someone does not usually work, and the reason when one was given (TAFE, " +
        "training, a rostered day off). Set in the person's usual hours.",
      navigation: "none",
      fields: {
        title: { type: "text", label: "Title" },
        staff: { type: "user", label: "Person", required: true },
        weekday: { type: "select", label: "Day", options: WEEKDAYS, required: true },
        reason: { type: "select", label: "Reason", options: DAY_OFF_REASONS, required: true },
      },
      unique: [{ fields: ["staff", "weekday"] }],
      indexes: [["staff"]],
    },
  },
  views: {
    shifts: {
      label: "Duty shifts",
      object: "rostering.shift",
      sort: { field: "startsAt", direction: "asc" },
      columns: ["title", "startsAt", "endsAt", "staff", "state", "changed"],
    },
    series: {
      label: "Duty series",
      object: "rostering.dutyseries",
      columns: ["title", "duty", "weekdays", "time", "length", "staff", "firstDate", "state"],
    },
  },
  // The roster's numbers (decisions 17 and 21; the uncovered window a guess): a person's to change.
  settingsPlace: "team",
  settings: {
    offerCutoffMinutes: {
      type: "number",
      label: "Offers close (minutes before a shift)",
      description:
        "A shift can be offered and taken in the app until this many minutes before it starts; " +
        "then its offer lapses and whoever rosters reassigns it.",
      default: 60,
      min: 0,
      max: 1440,
      personApproves: true,
    },
    uncoveredDays: {
      type: "number",
      label: "Warn about shifts with nobody on them (days ahead)",
      description:
        "Whoever rosters hears of shifts with nobody on them this many days ahead, every morning " +
        "and at once when one becomes uncovered.",
      default: 14,
      min: 1,
      max: 62,
      personApproves: true,
    },
    dutyHorizonDays: {
      type: "number",
      label: "Duty shifts are made (days ahead)",
      description: "How far ahead each duty series' shifts are made: 56 days is eight weeks.",
      default: 56,
      min: 7,
      max: 120,
      personApproves: true,
    },
    // The pay period (decision 20, ADR 0627): fortnightly by default, from a date the business
    // chooses (until it is set, nothing is totalled), or monthly from a day of the month.
    payPeriod: {
      type: "select",
      label: "Pay period",
      description: "How long each pay period is. Totals are made per period, for payroll.",
      options: [
        { value: "weekly", label: "Weekly" },
        { value: "fortnightly", label: "Fortnightly" },
        { value: "monthly", label: "Monthly" },
      ],
      default: "fortnightly",
      personApproves: true,
    },
    payPeriodStart: {
      type: "text",
      label: "A pay period starts on (weekly or fortnightly)",
      description:
        "The date one pay period starts, YYYY-MM-DD (it fixes the weekday). Until it is set, " +
        "nothing is totalled.",
      personApproves: true,
    },
    payPeriodDay: {
      type: "number",
      label: "A monthly pay period starts on day",
      description: "The day of the month each monthly pay period starts, 1 to 28.",
      default: 1,
      min: 1,
      max: 28,
      personApproves: true,
    },
    // Recording the time worked (stage 58, ADRs 0850 and 0851): off until the business switches it
    // on, so nothing changes for one that does not use it. Each a person's to change.
    recordsTime: {
      type: "boolean",
      label: "Staff record the time they work",
      description:
        "Staff start and finish their time in the app, or enter it afterwards, and whoever " +
        "rosters approves what differs from the roster. Off: nobody records time.",
      default: false,
      personApproves: true,
    },
    matchMinutes: {
      type: "number",
      label: "Time that matches the roster (minutes either way)",
      description:
        "Recorded time that starts and finishes within this many minutes of its shift is " +
        "approved on its own; the rest waits for whoever rosters. Exact minutes are always kept.",
      default: 5,
      min: 0,
      max: 30,
      personApproves: true,
    },
    enterDays: {
      type: "number",
      label: "Time can be entered afterwards (days back)",
      description:
        "How many days back staff may enter time they forgot to record. Earlier time is entered " +
        "for them by whoever rosters.",
      default: 14,
      min: 0,
      max: 62,
      personApproves: true,
    },
    finishMissingHours: {
      type: "number",
      label: "A finish is missing (hours after the shift ends)",
      description:
        "Time started on a shift and not finished this many hours after the shift ends (14 " +
        "hours after it started, with no shift) is marked as missing its finish, and the person " +
        "is asked to enter it. No finish is ever made up.",
      default: 4,
      min: 1,
      max: 24,
      personApproves: true,
    },
    // Pay counts approved recorded hours from this date (stage 58, ADR 0852): empty, pay counts
    // the roster as it always has. Only a date after the last locked pay period ends.
    recordedFrom: {
      type: "text",
      label: "Pay counts recorded hours from",
      description:
        "From this date (YYYY-MM-DD), staff paid by the hour are paid from the hours they " +
        "recorded and had approved; a shift with nothing recorded counts its rostered time and " +
        "is flagged for review. Leave it empty to pay from the roster. It must be after the last " +
        "locked pay period ends.",
      personApproves: true,
    },
    // Certificates (stage 186, ADR 2460): what one that has run out does, and when its holder and
    // whoever rosters are reminded.
    certificateRule: {
      type: "select",
      label: "When a certificate is out of date",
      description:
        "What happens when someone without a certificate they need is put on work that needs it. " +
        "Work they already have stays theirs, and is listed so you can find a stand-in.",
      options: [
        { value: "warn", label: "Warn whoever rosters" },
        { value: "block", label: "They can't be put on" },
      ],
      default: "warn",
      personApproves: true,
    },
    certificateRemindFirst: {
      type: "number",
      label: "First reminder (days before a certificate ends)",
      description: "Its holder and whoever rosters are reminded this many days before it ends.",
      default: 60,
      min: 1,
      max: 365,
      personApproves: true,
    },
    certificateRemindLast: {
      type: "number",
      label: "Last reminder (days before a certificate ends)",
      description: "They are reminded again this many days before it ends.",
      default: 14,
      min: 1,
      max: 365,
      personApproves: true,
    },
  },
  // The host's roster rules read these (ADRs 0626 and 0627): who rosters, who handles pay, and
  // the settings above.
  staffing: {
    rosters: "rostering:manage",
    pays: "rostering:pay",
    settings: {
      offerCutoffMinutes: "offerCutoffMinutes",
      uncoveredDays: "uncoveredDays",
      payPeriod: "payPeriod",
      payPeriodStart: "payPeriodStart",
      payPeriodDay: "payPeriodDay",
      recordsTime: "recordsTime",
      matchMinutes: "matchMinutes",
      enterDays: "enterDays",
      finishMissingHours: "finishMissingHours",
      recordedFrom: "recordedFrom",
      certificateRule: "certificateRule",
      certificateRemindFirst: "certificateRemindFirst",
      certificateRemindLast: "certificateRemindLast",
    },
  },
  // Someone rostered who has no other access (a cleaner): the roster and their own shifts, offers
  // and takes, their time off, nothing else (ADR 0436). No record reads: only its tools.
  roles: {
    team: {
      label: "Rostered team",
      description:
        "Sees the roster and their own shifts, offers and takes shifts, says when they are away, " +
        "records their time and asks for leave, sees their own leave balances, has their own " +
        "calendar feed and sees their own hours for each pay period, and keeps their own " +
        "certificates. Nothing else: no records, no people, no settings.",
      permissions: ["rostering:team"],
      read: [],
      // A photo or file of their own certificate (stage 186).
      uploads: true,
    },
    // A coach's own shifts (stage 79 step 12, ADR 0990: one role with Bookings' and Programs'
    // coach): what the rostered team gets, so every coach is rostered without a grant.
    staffmember: {
      label: "{Term:staffmember}",
      description:
        "Shifts: sees the roster and their own shifts, offers and takes shifts, says when they " +
        "are away, records their time and asks for leave, sees their own leave balances, has " +
        "their own calendar feed, sees their own hours for each pay period and keeps their own " +
        "certificates.",
      permissions: ["rostering:team"],
      read: [],
      uploads: true,
    },
  },
  // The team's tools for an account with another role (a coach), and the rosterers' permission
  // (decision 16: the owner and admins hold it; it is granted to nobody at first).
  grantable: ["rostering:roster", "rostering:manage", "rostering:pay"],
  grantableLabels: {
    "rostering:roster":
      "Rostering: see the roster and their own shifts, offer and take shifts, say when they are " +
      "away, record their time and ask for leave, have their own calendar feed and see their " +
      "own hours. For a {term:staffmember} or anyone with another role who is rostered.",
    "rostering:manage":
      "Rostering, rosters others: put people on shifts, say who may do which work, check " +
      "certificates, record " +
      "others' time off, see shifts with nobody on them, mark a shift not worked, see everyone's " +
      "checklists, and approve time and leave. Admins hold it.",
    "rostering:pay":
      "Rostering, pay: say who is counted for pay, see each pay period's hours and shifts, lock, " +
      "reopen and export them for payroll, and set leave types and balances. No rates or money " +
      "are held. Admins hold it.",
  },
  // Held by admins and by grant only (ADR 0625): a member does not hold the rosterers' tools or
  // pay.
  restricted: ["rostering:manage", "rostering:pay"],
  tools: {
    me,
    usualHours,
    setUsualHours,
    hoursWeek,
    addException,
    undoException,
    week,
    mine,
    offers,
    offer,
    withdraw,
    take,
    away,
    back,
    myAway,
    feed,
    feedRotate,
    feedRevoke,
    myPayPeriods,
    myPay,
    assign,
    check,
    qualify,
    qualifications,
    awayFor,
    awayList,
    uncovered,
    markNotWorked,
    candidates,
    checklist,
    tick,
    checklistDone,
    checklistRuns,
    checklistCorrect,
    follow,
    people,
    patterns,
    setPattern,
    planCheck,
    payBasis,
    payBases,
    periods,
    periodTotals,
    lock,
    reopen,
    export: exportPeriod,
    clockIn,
    clockOut,
    enterTime,
    editTime,
    withdrawTime,
    myTime,
    leaveTypes,
    requestLeave,
    cancelLeave,
    myLeave,
    myBalances,
    timeWaiting,
    differences,
    approveTime,
    rejectTime,
    reopenTime,
    enterTimeFor,
    leavePending,
    approveLeave,
    declineLeave,
    requestLeaveFor,
    cancelApprovedLeave,
    saveLeaveType,
    leaveBalances,
    setBalance,
    adjustBalance,
    certificatesAsked,
    certificateSave,
    certificateRemove,
    certificatesTeam,
    certificatesPerson,
    certificateHold,
    certificateCheck,
    certificateShow,
    certificateDrop,
  },
  // Staff screens in the product's admin (stage 47, ADR 0660), each gated by the tools that decide
  // who may use it (its main read and the write it is for; the host refuses the rest): the team's screens for the rostered team (the
  // `rostering.team` role, `rostering:roster` granted to another role, and any member, who holds
  // the team's tools); the rosterers' for admins and those granted `rostering:manage`
  // (restricted); pay for admins and those granted `rostering:pay` (restricted, a person's only).
  // The roster's assign controls show inside the week for a rosterer, from the host's `me`.
  screens: {
    // Team home (stage 96 step 4): what waits on whoever runs the team, for those who approve.
    home: {
      label: "Team home",
      block: "rostering-home",
      export: "TeamHome",
      width: "standard",
      skeleton: "cards",
      place: { key: "team", order: 5 },
      opens: ["timeWaiting", "leavePending"],
    },
    roster: {
      label: "Roster",
      block: "rostering-week",
      export: "RosterWeek",
      width: "wide",
      skeleton: "calendar",
      place: { key: "team", order: 10 },
      opens: ["week"],
    },
    myShifts: {
      label: "My shifts",
      // My shifts with each duty's checklist under it (step 4b) and My hours.
      block: "rostering-checklist",
      export: "MyShiftsWithChecklist",
      width: "narrow",
      skeleton: "list",
      place: { key: "team", order: 20 },
      opens: ["mine", "offer"],
    },
    offers: {
      label: "Offers",
      block: "rostering-offers",
      export: "OffersToMe",
      width: "narrow",
      skeleton: "list",
      place: { key: "team", order: 30 },
      opens: ["offers", "take"],
    },
    myTimeOff: {
      label: "My time off",
      block: "rostering-my-availability",
      export: "MyAvailability",
      width: "narrow",
      skeleton: "list",
      place: { key: "team", order: 40 },
      opens: ["myAway", "away"],
    },
    myCalendar: {
      label: "My calendar",
      block: "rostering-my-calendar",
      export: "MyCalendar",
      width: "narrow",
      skeleton: "form",
      place: { key: "team", order: 50 },
      opens: ["feed", "feedRotate"],
    },
    // Usual hours (stage 104 step 8, ADR 1389): for a business whose people work the same hours
    // every week. A product shows it in place of the roster.
    hours: {
      label: "Hours",
      block: "rostering-hours",
      export: "Hours",
      width: "wide",
      skeleton: "table",
      place: { key: "team", order: 11 },
      opens: ["hoursWeek", "usualHours", "setUsualHours", "addException", "undoException"],
    },
    patterns: {
      label: "Patterns",
      block: "rostering-patterns",
      export: "Patterns",
      width: "narrow",
      skeleton: "list",
      place: { key: "team", order: 60 },
      opens: ["patterns", "setPattern"],
    },
    qualifications: {
      label: "Who may do what",
      block: "rostering-qualifications",
      export: "Qualifications",
      width: "wide",
      skeleton: "table",
      place: { key: "team", order: 70 },
      opens: ["qualifications", "qualify"],
    },
    // Certificates (stage 186): how everyone stands, one person's, and what the business asks for;
    // and, for the team, one's own.
    certificates: {
      label: "Certificates",
      block: "rostering-certificates",
      export: "Certificates",
      width: "standard",
      skeleton: "table",
      place: { key: "team", order: 72 },
      opens: ["certificatesTeam", "certificateCheck"],
    },
    certificateSetup: {
      label: "Certificates you ask for",
      block: "rostering-certificates",
      export: "CertificateSetup",
      width: "narrow",
      skeleton: "form",
      place: { key: "team", order: 101 },
      opens: ["certificatesAsked", "certificateSave", "certificateRemove"],
    },
    myCertificates: {
      label: "My certificates",
      block: "rostering-certificates",
      export: "MyCertificates",
      width: "narrow",
      skeleton: "list",
      place: { key: "team", order: 45 },
      opens: ["certificatesPerson", "certificateHold"],
    },
    timeOff: {
      label: "Time off",
      block: "rostering-away",
      export: "TimeOff",
      width: "wide",
      skeleton: "table",
      place: { key: "team", order: 80 },
      opens: ["awayList", "awayFor"],
    },
    pay: {
      label: "Pay",
      block: "rostering-pay",
      export: "Pay",
      width: "wide",
      skeleton: "table",
      place: { key: "team", order: 90 },
      opens: ["periods", "lock"],
    },
    // Team settings (Tradies' Team slice): Rostering's settings as sentences, then the duties.
    // Gated as the rosterers' screens (rostering:manage) and by the duties it adds; the settings'
    // own change is an admin's (extensions:manage), which the host refuses to anyone else.
    settings: {
      label: "Team settings",
      block: "rostering-settings",
      export: "TeamSettings",
      width: "narrow",
      skeleton: "form",
      place: { key: "team", order: 100 },
      opens: ["setPattern"],
      writes: ["rostering.duty"],
    },
    // The duties' checklists by checklist and date (step 4b): the rosterers' (rostering:manage).
    checklists: {
      label: "Checklists",
      block: "rostering-checklists",
      export: "ChecklistRuns",
      width: "narrow",
      skeleton: "list",
      place: { key: "team", order: 85 },
      opens: ["checklistRuns", "checklistCorrect"],
    },
  },
});
