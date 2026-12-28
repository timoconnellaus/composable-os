// Programs (stage 41): one bank of exercises, programs built from it, published as versions,
// assigned to a person or to a class type as dated sessions, and a log of every set done
// against its target. Any product can turn it on (`packs` in its product.ts); a product that
// does not list it has none of this.
//
// Everything that is a rule is the host's, declared here as behaviours (ADR 0404):
//   - a program's layout is one document checked against LAYOUT_SCHEMA on every write
//     (`document`, ADR 0445), and its sessions' plans against SESSION_PLAN_SCHEMA;
//   - a program has a working copy and published versions (`publishable`, ADR 0446): coaches
//     edit freely, a person with the publish permission publishes, and an assignment pins one;
//   - a person's assignments, sessions and logs are theirs (`customer`), and a class type's are
//     read by every signed-in member (`signedIn`, ADR 0447); the bank is read by every
//     signed-in member; a member writes a log only against a session they can see;
//   - an assignment and a session move through fixed states (`states`), each move made from a
//     current read (ADR 0437);
//   - a session is an assignment's, or one brought in from before by an import (`source`), whose
//     writes start no automation and send no message (the import door, ADR 0470).
// The class types are Bookings' (`bookings.classtype`, stage 78, ADR 0980): Programs is a domain
// pack for a gym's training and requires Bookings, a general pack; Bookings never requires it.
// The tools in tools.ts compose the host's operations and add no rules of their own.
import { defineExtension } from "@composable-os/sdk";
import { programsAutomations } from "./automations.ts";
import { clientDid, clientProgram, clientRefresh, clients, clientUndo } from "./client-tools.ts";
import { programsDashboards } from "./dashboards.ts";
import { EXERCISE_OPTIONS } from "./exercise-options.ts";
import {
  LAYOUT_RULES,
  LAYOUT_SCHEMA,
  LIBRARY_SCHEMA,
  PROGRESSION_LEVELS_SCHEMA,
  SESSION_PLAN_SCHEMA,
  WARMUP_SCHEMA,
} from "./layout.ts";
import { START_RULE_SCHEMA } from "./online.ts";
import { keyDateSet, onlineList, onlineStartWaiting, startsMine } from "./online-tools.ts";
import { GOAL_NUMBERS_SCHEMA } from "./own.ts";
import {
  goalSet,
  ownBank,
  ownDelete,
  ownSave,
  ownTraining,
  workoutDelete,
  workoutSave,
} from "./own-tools.ts";
import { BODY_NUMBER_SEEDS, RESULT_MEASURE_OPTIONS, SCAN_NUMBERS_SCHEMA } from "./results.ts";
import {
  clientScanAdd,
  clientScanRemove,
  clientTargetRemove,
  clientTargetSave,
  resultRemove,
  resultSave,
  scanAdd,
  scanRemove,
  scans,
  targetRemove,
  targetSave,
  targets,
  tests,
  workoutResult,
} from "./results-tools.ts";
import { programsRoutineMail } from "./routine-mail.ts";
import { PHASE_COLOUR_OPTIONS, PHASE_SEEDS } from "./timetable.ts";
import {
  assign,
  bankUsage,
  classMove,
  classNext,
  classQueue,
  classRefresh,
  classToday,
  classUnqueue,
  draft,
  exercisesUpsert,
  history,
  levelCounts,
  levelMove,
  levelPick,
  levelSet,
  levels,
  libraryFind,
  librarySave,
  logAdd,
  logRemove,
  logUpdate,
  phaseDelete,
  phaseList,
  programCopy,
  programGet,
  programSave,
  progress,
  progressionWrite,
  screenClass,
  sessionComplete,
  sessionGet,
  standing,
  today,
} from "./tools.ts";
import { areaOptions, typeOptions } from "./training.ts";
import {
  ANSWERS_SCHEMA,
  DUE_HOURS,
  hourWords,
  NOTE_MAX,
  QUESTIONS_SCHEMA,
  REPLY_MAX,
} from "./updates.ts";
import { updatesAutomations } from "./updates-automations.ts";
import { planUpdateSetUp, planUpdatesDaily, updatePlanSave, updatePlans } from "./updates-plans.ts";
import {
  updateExcuse,
  updateHistory,
  updateMessage,
  updateReply,
  updateSave,
  updateSend,
  updateSetUps,
  updates,
  updatesMine,
  updatesShare,
} from "./updates-tools.ts";

export {
  type Item,
  LAYOUT_SCHEMA,
  type Layout,
  type Level,
  type Prescription,
  type SetTarget,
} from "./layout.ts";
// The pack's public entry: the layout's schema and types, and a program as data (what
// `x.programs.programSave` takes and `x.programs.programGet` returns).
export { PROGRAM_DATA, type ProgramData, type ProgramProblem } from "./program-data.ts";

/**
 * Where a session or a set came from: left empty for a program's, `import` for before the
 * platform, `own` for a workout the member made themselves (stage 143). Only the member and the
 * coach they are with now read an `own` one (`customer.private`, ADR 2030).
 */
const source = {
  type: "select",
  label: "Where it came from",
  description:
    "Imported: brought in from before the platform; it started nothing when it was. Their own: a " +
    "workout the member made themselves, read by them and the coach they are with now.",
  options: [
    { value: "import", label: "Imported" },
    { value: "own", label: "Their own" },
  ],
} as const;

/** The records only their member and the coach they are with now read (ADR 2030). */
const OWN = { field: "source", in: ["own"] } as const;

/** The key a member's phone gives what it makes, so a save sent twice makes it once. */
const phoneKey = {
  type: "text",
  label: "Key",
  readOnly: true,
  internal: true,
  description: "Made on the member's phone: one record per key and member.",
} as const;
/** When the phone last changed it, in milliseconds: an older save never undoes a newer one. */
const changedAt = {
  type: "number",
  label: "Changed at",
  internal: true,
  min: 0,
  step: 1,
  description: "The phone's clock when the member last changed it, in milliseconds.",
} as const;

/** How often an update is asked for (stage 176). */
const everyOptions = [
  { value: "day", label: "Every day" },
  { value: "week", label: "Every week" },
  { value: "fortnight", label: "Every 2 weeks" },
  { value: "month", label: "Every month" },
] as const;
const weekdayOptions = [
  { value: "mon", label: "Monday" },
  { value: "tue", label: "Tuesday" },
  { value: "wed", label: "Wednesday" },
  { value: "thu", label: "Thursday" },
  { value: "fri", label: "Friday" },
  { value: "sat", label: "Saturday" },
  { value: "sun", label: "Sunday" },
] as const;
const questions = {
  type: "document",
  label: "Questions",
  description: "What is asked, in order: 1 to 5, a number, yes or no, words, a photo.",
  schema: QUESTIONS_SCHEMA,
  maxBytes: 16_384,
} as const;

const kind = {
  type: "select",
  label: "For",
  readOnly: true,
  description: "A person's own, or a class type's (read by every signed-in member).",
  options: [
    { value: "personal", label: "A person" },
    { value: "class", label: "A class type" },
  ],
} as const;

export default defineExtension({
  id: "programs",
  version: "0.1.0",
  contractVersion: 1,
  tier: "domain",
  label: "Programs",
  description:
    "An exercise bank, programs built from it as one layout (weeks, sessions, blocks, items, " +
    "levels, typed sets), published versions, assignments to a person or a class type as dated " +
    "sessions, and a log of every set against its target. Class types are Bookings'.",
  // A class program is assigned to Bookings' class type (stage 78, ADR 0980): the host installs
  // Programs only beside Bookings. A domain pack may require a general one, never the reverse.
  requires: ["bookings"],
  permissions: {
    // person.get: the name an assignment is titled with. bookings.classtype: the class type a
    // class program is assigned to, its name on the assignment. bookings.series: the weekly
    // classes of a class type and the session number each runs (Programs' own field on it, stage
    // 93 step 20); written only by the one-off move (`classMove`), which sets that number.
    // bookings.class: a dated class's weekly class, the session classToday answers for it.
    read: ["person", "bookings.classtype", "bookings.series", "bookings.class"],
    write: ["bookings.series"],
    // settings.timezone: the organisation's time zone alone, for the gym's day each tool counts
    // today from, for every caller (stage 100; ADR 0402 amended 2026-12-22).
    // record.usedBy: the programs whose published versions in use name a phase, asked by
    // phaseDelete before it writes anything (ADR 1340, the review of the class builder).
    // extensionSettings.mine: this pack's own settings, for a member's call (ADR 2031): whether
    // members make their own workouts and the weekly goal they begin with.
    // settings.helpLine: the crisis line of the business's country, under a weekly update's last
    // question (ADR 2362). subscription.list and staffing.now: whether a week counts, by a paused
    // membership or a coach on leave, and the coach's name (ADR 2361). record.adultMayKeep: no scan
    // is kept for anyone under 18 (ADR 2320), and none is asked for an update (ADR 2360).
    // notification.send: the coach told once.
    operations: [
      "settings.timezone",
      "record.usedBy",
      "extensionSettings.mine",
      "settings.helpLine",
      "subscription.list",
      "staffing.now",
      "record.adultMayKeep",
      "notification.send",
    ],
    modules: ["ops", "ai", "routine-mail", "email-send"],
  },
  // The session number each weekly class runs of its class type's current program (stage 93 step
  // 20, ADR 1290). Programs' own field on Bookings' series: absent where Programs is not
  // installed, and Bookings never reads it.
  fields: {
    "bookings.series": {
      sessionNumber: {
        type: "number",
        label: "Program session",
        min: 1,
        max: 14,
        step: 1,
        description:
          "The session of its class type's program this class runs each week: 1, 2, 3. Empty " +
          "runs session 1. A number the week does not have runs no session.",
        // A member reads it with the weekly class's identity (Bookings' signedIn), so the
        // session their class runs is answered from it (issue #909, ADR 0402 amended 2026-12-22).
        readWith: ["signedIn"],
      },
    },
  },
  objects: {
    exercise: {
      label: "Exercise",
      plural: "Exercises",
      icon: "dumbbell",
      titleField: "name",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New exercise", fields: ["name", "type", "measure"] },
      description: "One exercise of the bank every program is built from.",
      place: { key: "programs", order: 20 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        video: { type: "url", label: "Demo video" },
        cues: { type: "longText", label: "Coaching cues" },
        theme: {
          type: "select",
          label: "Theme",
          editableOptions: true,
          options: [...EXERCISE_OPTIONS.theme],
        },
        level: {
          type: "select",
          label: "Level",
          options: [...EXERCISE_OPTIONS.level],
        },
        equipment: {
          type: "multiSelect",
          label: "Equipment",
          editableOptions: true,
          options: [...EXERCISE_OPTIONS.equipment],
        },
        // The kind of training it is (stage 93 step 1, ADR 1270): one of ten fixed keys, with an
        // optional second that is never the main one (`differ`). Exercises from before have none
        // and are counted as "No type" until a coach gives them one.
        type: {
          type: "select",
          label: "Training type",
          description: "The main kind of training it is: one of ten, the same in every gym.",
          options: typeOptions(),
        },
        secondType: {
          type: "select",
          label: "Second type",
          description: "Another kind of training it also is, never the main one. Counts half.",
          options: typeOptions(),
        },
        area: {
          type: "multiSelect",
          label: "Body areas",
          description: "What it works: one or two of push, pull, legs, core and full body.",
          options: areaOptions(),
        },
        // The gym's own list of joints and regions, once "Body areas" (decision 15): kept for
        // filtering the bank, never charted. Its values moved across with the field.
        joints: {
          type: "multiSelect",
          label: "Joints and regions",
          editableOptions: true,
          renamedFrom: "bodyAreas",
          options: [...EXERCISE_OPTIONS.joints],
        },
        measure: {
          type: "select",
          label: "Measured by",
          required: true,
          default: "reps",
          description: "What one set of it records.",
          options: [...EXERCISE_OPTIONS.measure],
        },
        easier: {
          type: "relation",
          label: "Easier versions",
          to: "programs.exercise",
          many: true,
        },
        harder: {
          type: "relation",
          label: "Harder versions",
          to: "programs.exercise",
          many: true,
        },
        // A member's own (stage 143): the bank's have neither, and every signed-in member reads
        // those. Set by the member's own tools alone, once.
        owner: {
          type: "relation",
          label: "Whose own",
          to: "person",
          readOnly: true,
          description: "The member who added it for themselves; empty for one of the bank's.",
        },
        source: {
          type: "select",
          label: "Where it came from",
          readOnly: true,
          description:
            "Their own: a member added it for their own workouts. It is never in the bank, and " +
            "only they and the coach they are with now read it.",
          options: [{ value: "own", label: "Their own" }],
        },
        ownKey: phoneKey,
      },
      // A member's own exercise: theirs, and their coach's to read (ADR 2030).
      customer: {
        field: "owner",
        read: [
          "name",
          "video",
          "cues",
          "theme",
          "level",
          "equipment",
          "type",
          "secondType",
          "area",
          "joints",
          "measure",
          "easier",
          "harder",
          "source",
          "ownKey",
        ],
        write: [],
        private: OWN,
      },
      unique: [{ fields: ["owner", "ownKey"] }],
      // Every signed-in member reads the bank a program of theirs is built from.
      signedIn: {
        read: [
          "name",
          "video",
          "cues",
          "theme",
          "level",
          "equipment",
          "type",
          "secondType",
          "area",
          "joints",
          "measure",
          "easier",
          "harder",
        ],
      },
      differ: [["type", "secondType"]],
      indexes: [["theme"], ["measure"], ["type"], ["owner"]],
    },
    program: {
      label: "Program",
      plural: "Programs",
      icon: "clipboard-list",
      titleField: "title",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New program", fields: ["title", "kind", "layout"] },
      description:
        "A plan of weeks of sessions, built from the bank: a class program, a client's own, or " +
        "an online program, sold as a course and done by each person from the day they join. " +
        "Coaches edit the working copy; people are given a published version.",
      place: { key: "programs", order: 21 },
      fields: {
        title: { type: "text", label: "Title", required: true },
        kind: {
          type: "select",
          label: "Kind",
          required: true,
          default: "client",
          options: [
            { value: "class", label: "Class" },
            { value: "client", label: "Client" },
            // Online (stage 93 step 19, decision 32): stage 42's kind for a course's sessions,
            // its stored key kept.
            { value: "course", label: "Online" },
          ],
        },
        person: {
          type: "relation",
          label: "For",
          to: "person",
          description:
            "Whose program it is, for a client program written for one person. Left empty, a " +
            "client program is one to reuse: it can be given to several people unchanged.",
        },
        classType: {
          type: "relation",
          label: "Class",
          to: "bookings.classtype",
          description: "The class a class program is written for.",
        },
        // A client's own program (stage 101, ADR 1360): one person's or a small group's. It has no
        // Publish: a change reaches the sessions its people have not done yet.
        client: {
          type: "relation",
          label: "Client",
          to: "programs.client",
          description:
            "The client it is written for: one person or a small group. Its sessions follow " +
            "the working copy, with no Publish.",
        },
        theme: { type: "text", label: "Theme" },
        // An online program's set-up (decision 36): how often, where, and how each person's
        // starting level on a progression is set.
        sessionsPerWeek: {
          type: "number",
          label: "Sessions a week",
          min: 1,
          max: 7,
          step: 1,
          description:
            "Online: how the sessions' suggested days are spread from the day a person joins.",
        },
        where: {
          type: "select",
          label: "Where",
          options: [
            { value: "home", label: "At home" },
            { value: "gym", label: "At the gym" },
          ],
        },
        startLevel: {
          type: "select",
          label: "Starting level",
          description:
            "Online: how each person's starting level on a progression is set. A test on day 1 " +
            "comes with assessments.",
          options: [
            { value: "pick", label: "Each person picks" },
            { value: "test", label: "A test on day 1" },
            { value: "first", label: "Everyone at level 1" },
          ],
        },
        // A class that does one session all week (stage 100, the owner, 2026-12-20): every class
        // runs session 1, whatever number its timetable line names.
        sameSession: {
          type: "boolean",
          label: "Same session every day",
          description:
            "A class program: every class of the week runs session 1, whatever number its " +
            "timetable line names.",
        },
        // A list of sessions that rotates across the class's dates (ADR 1680): four sessions
        // over three classes a week, each class taking the next.
        inTurn: {
          type: "boolean",
          label: "Next session every class",
          description:
            "A class program: its sessions are one list, and each class of the week takes the " +
            "next, starting again after the last. Never on with Same session every day.",
        },
        // When each person starts an online program (stage 101, ADR 1360). Not part of what is
        // published: it is a setting of how the program is run, changed on the Online screen.
        starts: {
          type: "select",
          label: "Starts",
          description:
            "Online: when each person starts. Their first day (the day they get it), one date " +
            "for everyone, or so long before or after a date of theirs.",
          options: [
            { value: "join", label: "Each person's first day" },
            { value: "date", label: "On a date" },
            { value: "rule", label: "Before or after a date" },
          ],
        },
        startsOn: {
          type: "date",
          label: "Start date",
          description: "Online, starting on a date: the day everyone starts.",
        },
        startRule: {
          type: "document",
          label: "Start rule",
          description:
            "Online, starting before or after a date: { n, unit: days|weeks, side: before|after, " +
            "from: gym|got|finish|own, program?, own?, late: fit|first }. From the day they " +
            "joined the gym, got the program, finished another program (program), or a date " +
            "kept for them by name (own, such as Competition).",
          schema: START_RULE_SCHEMA,
          maxBytes: 2_048,
        },
        after: {
          type: "relation",
          label: "Next program",
          to: "programs.program",
          description: "Online: the program each person goes on to when they finish this one.",
        },
        // Reuse (decision 39): the program it was copied from, and whether it is in the library.
        copiedFrom: { type: "relation", label: "Copied from", to: "programs.program" },
        library: {
          type: "boolean",
          label: "In the program library",
          description:
            "A named program to start others from, or to give to several people as it is.",
        },
        guidance: {
          type: "longText",
          label: "Guidance for coaches",
          description: "For whoever runs it. Never shown to members.",
        },
        layout: {
          type: "document",
          label: "Layout",
          required: true,
          description:
            "Weeks of sessions of blocks of items, each item bank exercises with typed sets, " +
            "or up to five levels; notes for coaches unless marked as shown to members.",
          schema: LAYOUT_SCHEMA,
          maxBytes: 524_288,
          paths: { weekCount: { label: "Weeks", path: "weeks", count: true } },
          // Checked by the host on every write and at publish (ADR 1340, issues #907 and #908).
          rules: LAYOUT_RULES,
        },
        importKey: {
          type: "text",
          label: "Import key",
          readOnly: true,
          internal: true,
          description:
            "The key it was saved under (its document's name in the source): one program per key.",
        },
        importedHash: {
          type: "text",
          label: "Imported content",
          readOnly: true,
          internal: true,
          description:
            "What was last saved under its key, so a save again never overwrites an edit.",
        },
      },
      publishable: {
        content: [
          "title",
          "kind",
          "theme",
          "guidance",
          "layout",
          "sessionsPerWeek",
          "where",
          "startLevel",
          "sameSession",
          "inTurn",
        ],
        // The versions live assignments run (a class's running or queued program, a person's):
        // a phase one of them names is not deleted (#908, ADR 1340 amended 2026-12-22).
        pinnedBy: {
          object: "assignment",
          field: "program",
          version: "programVersion",
          live: { field: "state", in: ["generating", "active"] },
        },
      },
      // `x.programs.programSave` with a key: one live program per key, however many run at once.
      unique: [{ fields: ["importKey"] }],
      indexes: [["kind"], ["person"], ["classType"], ["library"], ["client"]],
    },
    // A coach's client (stage 101, ADR 1360): one person, or a small group that trains together
    // on one program. The training days are the client's, never the program's: with none, their
    // sessions are numbered and done in order.
    client: {
      label: "Client",
      plural: "Clients",
      icon: "user-round",
      titleField: "name",
      description:
        "Someone a coach writes programs for: one person, or a small group that trains " +
        "together on one program. Holds the days they train.",
      navigation: "none",
      fields: {
        name: {
          type: "text",
          label: "Name",
          required: true,
          description: "The person's name, or the group's.",
        },
        people: {
          type: "relation",
          label: "People",
          to: "person",
          many: true,
          required: true,
          description: "Who it is: one person, or each person of a small group.",
        },
        days: {
          type: "multiSelect",
          label: "Training days",
          description:
            "The days they train. Their program's sessions fall on these days, in order. " +
            "Empty: the sessions are numbered and done in order, whenever they train.",
          options: [
            { value: "mon", label: "Monday" },
            { value: "tue", label: "Tuesday" },
            { value: "wed", label: "Wednesday" },
            { value: "thu", label: "Thursday" },
            { value: "fri", label: "Friday" },
            { value: "sat", label: "Saturday" },
            { value: "sun", label: "Sunday" },
          ],
        },
        sessionsPerWeek: {
          type: "number",
          label: "Sessions a week",
          min: 1,
          max: 7,
          step: 1,
          description: "How many sessions a week a new program of theirs starts with.",
        },
      },
      // Who looks after a client is the host's link on their program (`assignment.coach`, its
      // `team`, ADR 0831): the client record keeps no coach of its own.
    },
    // A date kept for a person (stage 101): a competition, a holiday. An online program may start
    // so long before or after it.
    keydate: {
      label: "Date",
      plural: "Dates",
      icon: "calendar-heart",
      titleField: "name",
      description:
        "A date kept for a person, by name: a competition, a holiday. An online program may " +
        "start a number of days or weeks before or after it.",
      navigation: "none",
      fields: {
        name: {
          type: "text",
          label: "Name",
          required: true,
          description: "What the date is: Competition.",
        },
        person: { type: "relation", label: "Person", to: "person", required: true },
        date: { type: "date", label: "Date", required: true },
      },
      unique: [{ fields: ["person", "name"] }],
      // A member reads and sets their own (x.programs.keyDateSet), never another person's.
      customer: { field: "person", read: ["name", "date"], write: [] },
      timelineLinks: ["person"],
      indexes: [["person"]],
    },
    assignment: {
      label: "Assignment",
      plural: "Assignments",
      icon: "calendar-range",
      titleField: "title",
      description:
        "A published version of a program given to a person or to a class type from a start " +
        "date: its dated sessions are made from that version and keep it.",
      place: { key: "programs", order: 22 },
      fields: {
        title: { type: "text", label: "Title", required: true },
        program: { type: "relation", label: "Program", to: "programs.program", required: true },
        programVersion: {
          type: "number",
          label: "Version",
          readOnly: true,
          description: "The program's published version this follows.",
        },
        kind,
        person: { type: "relation", label: "Person", to: "person" },
        classType: { type: "relation", label: "Class type", to: "bookings.classtype" },
        // A client's program (stage 101): the client it was given to, so the people of a small
        // group are on one program together. Its sessions follow the program's working copy.
        client: {
          type: "relation",
          label: "Client",
          to: "programs.client",
          readOnly: true,
          description:
            "The client whose program this is. Its sessions that are not done follow the " +
            "program as it is changed, with no Publish.",
        },
        startDate: { type: "date", label: "Starts", required: true },
        endDate: { type: "date", label: "Ends" },
        sessionCount: { type: "number", label: "Sessions", readOnly: true, min: 0, step: 1 },
        // A class program from a start week (stage 93 step 20, ADR 1290): one of its class type's
        // queue, each class running the session its series names; not dated by weekday.
        weekly: {
          type: "boolean",
          label: "Runs by session number",
          readOnly: true,
          description:
            "A class program in its class type's queue: each weekly class runs the session its " +
            "timetable line names, from the start week until the next program starts.",
        },
        // The program's "Same session every day" as it was queued (stage 100): every class runs
        // session 1.
        sameSession: { type: "boolean", label: "Same session every day", readOnly: true },
        // The program's "Next session every class" as it was queued (ADR 1680).
        inTurn: { type: "boolean", label: "Next session every class", readOnly: true },
        // The session numbers the class type's classes named when it was queued ("1,2,3"): the
        // slots its sessions were dealt over, kept so a later change to the timetable does not
        // move the weeks, the end date or a session already run.
        turnNumbers: { type: "text", label: "Session numbers in turn", readOnly: true },
        // An online program's (stage 93 step 19): its sessions are done in order on any day, and
        // how a person's starting level is set, as the assigned version had it.
        numbered: { type: "boolean", label: "Done in order", readOnly: true },
        startLevel: {
          type: "select",
          label: "Starting level",
          readOnly: true,
          options: [
            { value: "pick", label: "Each person picks" },
            { value: "test", label: "A test on day 1" },
            { value: "first", label: "Everyone at level 1" },
          ],
        },
        state: {
          type: "select",
          label: "State",
          track: "timeline",
          options: [
            { value: "generating", label: "Making sessions" },
            // An online program that starts from a date the person does not have yet.
            { value: "waiting", label: "Waiting for a date" },
            // Its date is known and it is being started: still theirs to wait on until the
            // program is given (a run that stops part-way leaves them here, never on nothing).
            { value: "starting", label: "Starting" },
            { value: "active", label: "Active" },
            { value: "ended", label: "Ended" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
        assignedBy: { type: "user", label: "Assigned by" },
        assignedByName: { type: "text", label: "Assigned by", snapshotOf: "assignedBy" },
        // While it waits for a date (stage 101): which date, so the person can be told.
        waitingOn: {
          type: "select",
          label: "Waiting for",
          readOnly: true,
          options: [
            { value: "own", label: "A date of their own" },
            { value: "finish", label: "Another program finished" },
            { value: "gym", label: "The day they joined" },
          ],
        },
        claimedOn: {
          type: "date",
          label: "Being started on",
          readOnly: true,
          internal: true,
          description:
            "The gym's day a run took this entry to start it; tried again from the next.",
        },
        startingFrom: {
          type: "date",
          label: "Started from",
          readOnly: true,
          internal: true,
          description:
            "The gym's day it was first taken to be started: a later try gives the program from " +
            "the same day, so it is the same program given, not a second.",
        },
        waitingName: {
          type: "text",
          label: "Waiting for (name)",
          readOnly: true,
          description: "The date's name (Competition), or the other program's title.",
        },
        coach: {
          type: "user",
          label: "Coach",
          description:
            "Who looks after this client on it. With the coach role, they see and log this " +
            "person's training while it is active, and no one else's. A person chooses it: " +
            "anyone else's change waits for a person.",
          // Who reaches whose training is access (ADR 0889): a person's to set.
          personApproves: true,
        },
      },
      requireOneOf: [["person", "classType"]],
      // Who looks after whom (ADR 0831): a client's coach while their program is live. What the
      // coach role reaches through it is the host's (`roles.staffmember.looksAfter`, ADR 0889).
      team: { person: "person", staff: ["coach"], live: ["generating", "active"] },
      states: {
        field: "state",
        initial: "generating",
        moves: [
          { from: "generating", to: "active", by: ["staff"] },
          { from: "generating", to: "waiting", by: ["staff"] },
          { from: "waiting", to: "starting", by: ["staff"] },
          { from: "starting", to: "waiting", by: ["staff"] },
          { from: "active", to: "ended", by: ["staff"], final: true },
          {
            from: ["generating", "waiting", "starting", "active"],
            to: "cancelled",
            by: ["staff"],
            final: true,
          },
        ],
      },
      customer: {
        field: "person",
        read: [
          "title",
          "programVersion",
          "kind",
          "classType",
          "startDate",
          "endDate",
          "state",
          "numbered",
          "startLevel",
          "weekly",
          "sameSession",
          "inTurn",
          "waitingOn",
          "waitingName",
          // Who gave them the program: `today` names them on a day with nothing planned.
          "assignedByName",
          // Who coaches them now: who a weekly update of theirs is sent to (stage 176).
          "coach",
        ],
        write: [],
      },
      signedIn: {
        read: [
          "title",
          "programVersion",
          "kind",
          "classType",
          "startDate",
          "endDate",
          "state",
          "weekly",
          "sameSession",
          "inTurn",
        ],
        when: { field: "kind", in: ["class"] },
      },
      timelineLinks: ["person"],
      // A member reads their own (person) or the shared (kind): one index for each side of the OR.
      // The coach's People are read on every call of the coach role: one index for it.
      indexes: [
        ["person", "state"],
        ["kind", "state"],
        ["classType", "state"],
        ["program"],
        ["coach", "state"],
        ["client", "state"],
      ],
    },
    session: {
      label: "Session",
      plural: "Sessions",
      icon: "calendar-check",
      titleField: "name",
      // What its records are about in time: its list's calendar (ADR 1051).
      calendar: { date: "date" },
      description:
        "One dated session of an assignment: its plan as the assigned version had it, and " +
        "whether it was done. Or one done before the platform, brought in by an import, or a " +
        "workout the member made themselves.",
      navigation: "none",
      fields: {
        name: { type: "text", label: "Name", required: true },
        assignment: {
          type: "relation",
          label: "Assignment",
          to: "programs.assignment",
          description: "Every session but an imported one and a member's own is an assignment's.",
        },
        program: { type: "relation", label: "Program", to: "programs.program" },
        programVersion: { type: "number", label: "Version", readOnly: true },
        kind,
        person: { type: "relation", label: "Person", to: "person" },
        classType: { type: "relation", label: "Class type", to: "bookings.classtype" },
        programTitle: {
          type: "text",
          label: "Program",
          snapshotOf: "program",
          readOnly: true,
          description:
            "The program's title in the assigned version, so a member reads it with the session.",
        },
        classTypeName: {
          type: "text",
          label: "Class type",
          snapshotOf: "classType",
          readOnly: true,
        },
        date: { type: "date", label: "Date", required: true },
        week: { type: "number", label: "Week", readOnly: true, min: 1, max: 52, step: 1 },
        // Session 1, 2, 3 of the assignment, in order (decisions 33 and 38); of its week, for a
        // class program in the queue (`weekly`, stage 93 step 20).
        number: { type: "number", label: "Session", readOnly: true, min: 1, step: 1 },
        weekly: {
          type: "boolean",
          label: "Run at every class of its week",
          readOnly: true,
          description:
            "A queued class program's session: dated by its week's first day, run on any day of " +
            "that week by the classes whose series names its number.",
        },
        day: {
          type: "number",
          label: "Day of the week",
          format: "weekday",
          readOnly: true,
          min: 1,
          max: 7,
          step: 1,
        },
        position: {
          type: "number",
          label: "Place in its week",
          readOnly: true,
          internal: true,
          description: "The session's index in its week of the layout, from 0.",
        },
        key: {
          type: "text",
          label: "Key",
          readOnly: true,
          internal: true,
          description: "Assignment, week and place: one session per place.",
        },
        focus: { type: "text", label: "Focus" },
        plan: {
          type: "document",
          label: "Plan",
          readOnly: true,
          description: "The session of the layout, as the assigned version had it.",
          schema: SESSION_PLAN_SCHEMA,
          maxBytes: 65_536,
        },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "planned", label: "Planned" },
            { value: "done", label: "Done" },
            { value: "skipped", label: "Skipped" },
          ],
        },
        completedAt: { type: "datetime", label: "Marked at" },
        completedBy: { type: "user", label: "Marked by" },
        completedByName: { type: "text", label: "Marked by", snapshotOf: "completedBy" },
        source,
        // A workout of the member's own (stage 143): what their phone called it, when they began,
        // how long it took, and the saved workout it was made from.
        ownKey: phoneKey,
        changedAt,
        startedAt: { type: "datetime", label: "Started at" },
        minutes: { type: "number", label: "Minutes", min: 0, max: 1440, step: 1 },
        workoutKey: {
          type: "text",
          label: "Saved workout",
          internal: true,
          description: "The key of the member's saved workout it was made from.",
        },
        // Done before the platform: only staff move it back (a member reopening it is not theirs).
        imported: {
          type: "formula",
          label: "Imported",
          expression: 'coalesce(source, "") = "import"',
        },
      },
      // An assignment's, brought in from before (`source: import`) or the member's own (`own`).
      requireOneOf: [["assignment", "source"]],
      states: {
        field: "state",
        initial: "planned",
        moves: [
          { from: "planned", to: "done", by: ["staff", "customer"] },
          { from: "planned", to: "skipped", by: ["staff", "customer"] },
          {
            from: ["done", "skipped"],
            to: "planned",
            by: ["staff", "customer"],
            staffOnly: "imported",
          },
        ],
      },
      // A workout done counts towards a challenge (stage 184, ADR 2440).
      counted: {
        as: "workout",
        when: { field: "state", in: ["done"] },
        at: "date",
        title: "name",
      },
      customer: {
        field: "person",
        read: [
          "name",
          "assignment",
          // Stage 42: which program it is, so a course's session lesson finds the student's own.
          "program",
          "programVersion",
          "kind",
          "classType",
          "programTitle",
          "classTypeName",
          "date",
          "week",
          "number",
          "weekly",
          "day",
          "position",
          "focus",
          "plan",
          "state",
          "completedAt",
          "source",
          "ownKey",
          "changedAt",
          "startedAt",
          "minutes",
          "workoutKey",
        ],
        write: [],
        // A member takes back a workout of their own (`x.programs.ownDelete`), never a session of
        // a program: to the Trash, where no staff account reads it.
        delete: "private",
        private: OWN,
      },
      unique: [{ fields: ["person", "ownKey"] }],
      // A class type's sessions are read by every signed-in member; marking one done is not theirs.
      signedIn: {
        read: [
          "name",
          "assignment",
          "programVersion",
          "kind",
          "classType",
          "programTitle",
          "classTypeName",
          "date",
          "week",
          "number",
          "weekly",
          "day",
          "position",
          "focus",
          "plan",
        ],
        when: { field: "kind", in: ["class"] },
      },
      indexes: [
        ["person", "date"],
        ["kind", "date"],
        ["classType", "date"],
        ["assignment", "week"],
        ["key"],
      ],
    },
    // A progression and each person's level on it (stage 93 step 2, ADR 1270): an ordered list of
    // levels, each a bank exercise; one position per person and progression; every change a move.
    progression: {
      label: "Progression",
      plural: "Progressions",
      icon: "trending-up",
      titleField: "name",
      byHand: { label: "New progression", fields: ["name", "ladder"] },
      description:
        "An ordered list of levels, each an exercise of the bank (tuck, advanced tuck, straddle, " +
        "full). A program item names one, and each person does their own level.",
      place: { key: "programs", order: 24 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        description: { type: "longText", label: "Description" },
        ladder: {
          type: "document",
          label: "Levels",
          required: true,
          description:
            "2 to 12 levels in order, each a bank exercise, with the standard to move on.",
          schema: PROGRESSION_LEVELS_SCHEMA,
        },
      },
      // Every signed-in member reads a progression's name and levels, as the bank (ADR 0447).
      signedIn: { read: ["name", "description", "ladder"] },
    },
    position: {
      label: "Level",
      plural: "Levels",
      icon: "signal",
      titleField: "label",
      description:
        "One person's current level on one progression. Changed only by the level operations; " +
        "every change is a move.",
      place: { key: "programs", order: 25 },
      fields: {
        label: { type: "text", label: "Level", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        progression: {
          type: "relation",
          label: "Progression",
          to: "programs.progression",
          required: true,
        },
        level: { type: "number", label: "Level", required: true, min: 1, max: 12, step: 1 },
        changedBy: { type: "user", label: "Changed by (coach)" },
        changedByName: { type: "text", label: "Changed by" },
        changedAt: { type: "datetime", label: "Changed" },
      },
      unique: [{ fields: ["person", "progression"] }],
      customer: {
        field: "person",
        read: ["label", "progression", "level", "changedByName", "changedAt"],
        write: [],
      },
      timelineLinks: ["person"],
      indexes: [["progression", "level"]],
    },
    move: {
      label: "Level change",
      plural: "Level changes",
      icon: "history",
      titleField: "label",
      description:
        "One change of a person's level on a progression: from, to, who and why. A position's history.",
      place: { key: "programs", order: 26 },
      fields: {
        label: { type: "text", label: "Change", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        progression: {
          type: "relation",
          label: "Progression",
          to: "programs.progression",
          required: true,
        },
        from: { type: "number", label: "From level", min: 1, max: 12, step: 1 },
        to: { type: "number", label: "To level", required: true, min: 1, max: 12, step: 1 },
        byUser: { type: "user", label: "By (coach)" },
        byName: { type: "text", label: "By" },
        byRole: {
          type: "select",
          label: "By whom",
          required: true,
          options: [
            { value: "coach", label: "A coach" },
            { value: "member", label: "Themselves" },
          ],
        },
        reason: {
          type: "select",
          label: "Why",
          required: true,
          options: [
            { value: "set", label: "Set" },
            { value: "up", label: "Up a level" },
            { value: "down", label: "Down a level" },
          ],
        },
        note: { type: "text", label: "Note" },
        at: { type: "datetime", label: "When", required: true },
      },
      customer: {
        field: "person",
        read: ["label", "progression", "from", "to", "byName", "byRole", "reason", "note", "at"],
        write: [],
      },
      timelineLinks: ["person"],
      indexes: [["person", "progression", "at"]],
    },
    // The gym's phases (stage 93 step 21, ADR 1300): one list, like labels, each a name, a colour
    // and what it is for. A program's phases name them, so a change here shows in every program.
    // Deleting one a program uses goes through `phaseDelete`, which names its replacement.
    phase: {
      label: "Phase",
      plural: "Phases",
      icon: "tag",
      titleField: "name",
      byHand: { label: "New phase", fields: ["name", "colour", "purpose"] },
      description:
        "One of the gym's phases (Base, Build, Peak): a name, a colour and what it is for. A " +
        "program's weeks are put in them, and they look the same in every program.",
      place: { key: "programs", order: 27 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        colour: {
          type: "select",
          label: "Colour",
          required: true,
          default: "sky",
          options: PHASE_COLOUR_OPTIONS,
        },
        purpose: { type: "text", label: "What it is for" },
        order: { type: "number", label: "Order", min: 0, step: 1, internal: true },
        // Set by `phaseDelete` before the phase goes (ADR 1340): a restored version that names
        // the deleted phase names this one.
        replacedBy: {
          type: "relation",
          label: "Replaced by",
          to: "programs.phase",
          readOnly: true,
          internal: true,
        },
      },
      replacedBy: "replacedBy",
      // A member reads a program's phases by name, as the bank (ADR 0447).
      signedIn: { read: ["name", "colour", "purpose"] },
      unique: [{ fields: ["name"] }],
      seed: PHASE_SEEDS,
    },
    // Saved warm-ups (stage 93 step 21, ADR 1300): one written once and reused by reference from
    // any session; assigning a program copies its words into each session made.
    warmup: {
      label: "Warm-up",
      plural: "Warm-ups",
      icon: "flame",
      titleField: "name",
      byHand: { label: "New warm-up", fields: ["name", "content"] },
      description: "A warm-up written once and reused by sessions of any program.",
      place: { key: "programs", order: 28 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        content: {
          type: "document",
          label: "Warm-up",
          required: true,
          description: "Its words and its exercises with their sets.",
          schema: WARMUP_SCHEMA,
          maxBytes: 65_536,
        },
      },
      signedIn: { read: ["name", "content"] },
    },
    // The library (stage 100): a block or a whole session saved once and added to any program.
    // What is added is the program's own from then on; changing the library changes no program.
    libraryitem: {
      label: "Library item",
      plural: "Library",
      icon: "library",
      titleField: "name",
      byHand: { label: "New block", fields: ["name", "kind", "content"] },
      description:
        "A block or a whole session saved to the gym's library, to add to any program. What is " +
        "added is that program's own from then on: changing the library changes no program.",
      place: { key: "programs", order: 29 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        kind: {
          type: "select",
          label: "Kind",
          required: true,
          default: "block",
          options: [
            { value: "block", label: "Block" },
            { value: "session", label: "Session" },
          ],
        },
        content: {
          type: "document",
          label: "Blocks",
          required: true,
          description:
            "Its blocks, written as a program's: one for a block, a session's for a session.",
          schema: LIBRARY_SCHEMA,
          maxBytes: 131_072,
        },
        savedBy: { type: "user", label: "Saved by (coach)" },
        savedByName: { type: "text", label: "Saved by", snapshotOf: "savedBy" },
      },
      // Two blocks, or two sessions, never share a name.
      unique: [{ fields: ["kind", "name"] }],
      indexes: [["kind"]],
    },
    log: {
      label: "Logged set",
      plural: "Logged sets",
      icon: "list-checks",
      titleField: "label",
      description:
        "One set someone did: the exercise, the target and what was done, how hard it felt, " +
        "the level taken, and who recorded it. The table training data comes from.",
      place: { key: "programs", order: 23 },
      fields: {
        label: { type: "text", label: "Set", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        session: { type: "relation", label: "Session", to: "programs.session", required: true },
        assignment: { type: "relation", label: "Assignment", to: "programs.assignment" },
        exercise: { type: "relation", label: "Exercise", to: "programs.exercise", required: true },
        exerciseName: {
          type: "text",
          label: "Exercise",
          snapshotOf: "exercise",
          description:
            "The exercise's name when the set was logged, so a member reads it with the set.",
        },
        item: { type: "text", label: "Item", description: "The item's label: A1." },
        setNumber: { type: "number", label: "Set number", min: 1, max: 30, step: 1 },
        level: { type: "number", label: "Level taken", min: 1, max: 5, step: 1 },
        progression: {
          type: "relation",
          label: "Progression",
          to: "programs.progression",
          description: "The progression a set of a progression item was on (stage 93 step 2).",
        },
        progressionLevel: {
          type: "number",
          label: "Progression level",
          min: 1,
          max: 12,
          step: 1,
          description: "The person's level on that progression when they did the set.",
        },
        date: { type: "date", label: "Date", required: true },
        targetReps: { type: "number", label: "Target reps", min: 0, max: 999, step: 1 },
        targetSeconds: { type: "number", label: "Target seconds", min: 0, max: 7200, step: 1 },
        targetLoad: { type: "number", label: "Target load (kg)", min: 0, max: 1000, step: 0.25 },
        actualReps: { type: "number", label: "Reps", min: 0, max: 999, step: 1 },
        actualSeconds: { type: "number", label: "Seconds", min: 0, max: 7200, step: 1 },
        actualLoad: { type: "number", label: "Load (kg)", min: 0, max: 1000, step: 0.25 },
        actualDistance: {
          type: "number",
          label: "Distance (m)",
          min: 0,
          max: 1_000_000,
          step: 1,
        },
        rpe: {
          type: "number",
          label: "Effort (RPE)",
          description: "1 to 10, in halves.",
          min: 1,
          max: 10,
          step: 0.5,
        },
        note: { type: "text", label: "Note" },
        recordedAs: {
          type: "select",
          label: "Recorded by",
          options: [
            { value: "self", label: "Themselves" },
            { value: "staff", label: "A coach" },
          ],
        },
        recordedBy: { type: "user", label: "Recorded by (coach)" },
        recordedByName: {
          type: "text",
          label: "Recorded by (coach)",
          snapshotOf: "recordedBy",
        },
        setKey: {
          type: "text",
          label: "Set key",
          internal: true,
          description:
            "Session, item, exercise and set number: one row per set and person, however many " +
            "saves of it arrive.",
        },
        source,
      },
      // One row per set and person (ADR 0448, amended 2026-11-24): a retried save, or two at once,
      // changes the set instead of logging it twice. Rows logged before the key have none and are
      // not counted; `x.programs.logAdd` finds those by their fields.
      unique: [{ fields: ["person", "setKey"] }],
      customer: {
        field: "person",
        read: [
          "label",
          "session",
          "assignment",
          "exercise",
          "exerciseName",
          "item",
          "setNumber",
          "level",
          "progression",
          "progressionLevel",
          "date",
          "targetReps",
          "targetSeconds",
          "targetLoad",
          "actualReps",
          "actualSeconds",
          "actualLoad",
          "actualDistance",
          "rpe",
          "note",
          "recordedAs",
          "recordedByName",
          "source",
        ],
        write: ["actualReps", "actualSeconds", "actualLoad", "actualDistance", "rpe", "note"],
        // A set ticked by mistake is taken back (`x.programs.logRemove`): to the Trash.
        delete: true,
        // A set of a workout of their own is as private as the workout.
        private: OWN,
      },
      timelineLinks: ["person"],
      indexes: [
        ["person", "exercise", "date"],
        ["session"],
        ["exercise", "date"],
        ["person", "date"],
      ],
    },
    // A workout a member keeps to do again (stage 143): its name and its exercises with their
    // sets. Theirs alone: their coach reads what they did, never what they keep to do.
    workout: {
      label: "Saved workout",
      plural: "Saved workouts",
      icon: "dumbbell",
      titleField: "name",
      description:
        "A workout a member keeps to do again: its name, its exercises and their sets. Read by " +
        "them alone.",
      navigation: "none",
      fields: {
        name: { type: "text", label: "Name", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        plan: {
          type: "document",
          label: "Exercises",
          description: "Its exercises and sets, as a session's plan holds them.",
          schema: SESSION_PLAN_SCHEMA,
          maxBytes: 65_536,
        },
        ownKey: phoneKey,
        changedAt,
      },
      unique: [{ fields: ["person", "ownKey"] }],
      customer: {
        field: "person",
        read: ["name", "plan", "ownKey", "changedAt"],
        write: ["name", "plan", "changedAt"],
        delete: true,
        private: "alone",
      },
      indexes: [["person"]],
    },
    // How many workouts a week a member goes for (stage 143), with every number they have had and
    // the week each began: a new number never undoes the weeks already met.
    goal: {
      label: "Weekly goal",
      plural: "Weekly goals",
      icon: "target",
      titleField: "label",
      description: "How many workouts a week a member goes for, by the week each number began.",
      navigation: "none",
      fields: {
        label: { type: "text", label: "Name", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        perWeek: {
          type: "number",
          label: "Workouts a week",
          required: true,
          min: 1,
          max: 7,
          step: 1,
        },
        numbers: {
          type: "document",
          label: "Numbers so far",
          internal: true,
          description: "Each number and the Monday it began.",
          schema: GOAL_NUMBERS_SCHEMA,
          maxBytes: 16_384,
        },
      },
      unique: [{ fields: ["person"] }],
      customer: {
        field: "person",
        read: ["label", "perWeek", "numbers"],
        write: ["perWeek", "numbers"],
        private: "alone",
      },
      indexes: [["person"]],
    },
    // The gym's tests (stage 172): what it measures people in, and how often.
    test: {
      label: "Test",
      plural: "Tests",
      icon: "timer",
      titleField: "name",
      byHand: { label: "New test", fields: ["name", "measure", "better", "againEvery"] },
      description:
        "Something the gym tests people on (2 km row, max pull-ups): how it is measured, whether " +
        "a higher or a lower result is better, and how often it is done again.",
      place: { key: "programs", order: 30 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        measure: {
          type: "select",
          label: "Measured in",
          required: true,
          options: RESULT_MEASURE_OPTIONS,
        },
        better: {
          type: "select",
          label: "Which is better",
          required: true,
          default: "higher",
          options: [
            { value: "higher", label: "Higher" },
            { value: "lower", label: "Lower" },
          ],
        },
        againEvery: {
          type: "number",
          label: "Again every (weeks)",
          description: "Left empty, no next test is shown.",
          min: 1,
          max: 104,
          step: 1,
        },
        coachesOnly: {
          type: "boolean",
          label: "Only coaches add results",
          default: false,
        },
      },
      unique: [{ fields: ["name"] }],
      signedIn: { read: ["name", "measure", "better", "againEvery", "coachesOnly"] },
    },
    // One person's result in a test, or of a whole workout (stage 172). Read as a logged set is.
    result: {
      label: "Result",
      plural: "Results",
      icon: "medal",
      titleField: "label",
      description:
        "What a person got in one of the gym's tests, or for a whole workout done for time or " +
        "for rounds: the number, the weight used and whether it was done as written.",
      place: { key: "programs", order: 31 },
      fields: {
        label: { type: "text", label: "Result", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        test: { type: "relation", label: "Test", to: "programs.test" },
        session: { type: "relation", label: "Session", to: "programs.session" },
        workoutName: { type: "text", label: "Workout" },
        workoutKey: {
          type: "text",
          label: "Workout key",
          internal: true,
          description: "Names the work itself, so the same workout finds its last result.",
        },
        measure: {
          type: "select",
          label: "Measured in",
          required: true,
          description: "The test's when it was done.",
          options: RESULT_MEASURE_OPTIONS,
        },
        value: {
          type: "number",
          label: "Number",
          required: true,
          description:
            "In the measure's unit: kilograms, reps, seconds, metres. Rounds and reps are kept " +
            "as rounds times 1,000 plus the reps.",
          min: 0,
          max: 1_000_000,
        },
        weightUsed: { type: "text", label: "Weight used" },
        scaling: {
          type: "select",
          label: "How it was done",
          options: [
            { value: "written", label: "As written" },
            { value: "changed", label: "Changed" },
          ],
        },
        date: { type: "date", label: "Date", required: true },
        note: { type: "text", label: "Note" },
        recordedAs: {
          type: "select",
          label: "Recorded by",
          options: [
            { value: "self", label: "Themselves" },
            { value: "staff", label: "A coach" },
          ],
        },
        recordedBy: { type: "user", label: "Recorded by (coach)" },
        recordedByName: {
          type: "text",
          label: "Recorded by (coach)",
          snapshotOf: "recordedBy",
        },
        resultKey: {
          type: "text",
          label: "Result key",
          internal: true,
          description: "One result a test a day, and one a session, however many saves arrive.",
        },
      },
      requireOneOf: [["test", "session"]],
      unique: [{ fields: ["person", "resultKey"] }],
      // The best one in a test counts in a challenge about that test (stage 184, ADR 2440).
      counted: {
        as: "result",
        at: "date",
        kind: "test",
        title: "label",
        amount: "value",
        better: "test.better",
      },
      customer: {
        field: "person",
        read: [
          "label",
          "test",
          "session",
          "workoutName",
          "workoutKey",
          "measure",
          "value",
          "weightUsed",
          "scaling",
          "date",
          "note",
          "recordedAs",
          "recordedByName",
          "resultKey",
        ],
        // Written by the pack's tools alone, which hold a test only coaches add to.
        write: [],
        delete: true,
      },
      timelineLinks: ["person"],
      indexes: [["person", "date"], ["person", "workoutKey", "date"], ["test"], ["session"]],
    },
    // The numbers a gym takes from a body scan (stage 172): it ticks the ones it uses.
    bodynumber: {
      label: "Body number",
      plural: "Body scan numbers",
      icon: "ruler",
      titleField: "name",
      byHand: { label: "New number", fields: ["name", "unit", "used"] },
      description:
        "A number read off a body scan (weight, body fat, muscle), with its unit. A gym ticks " +
        "the ones it uses and adds its own.",
      place: { key: "programs", order: 32 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        unit: {
          type: "text",
          label: "Unit",
          description: "kg, %, cm. Left empty for a plain number.",
        },
        used: { type: "boolean", label: "We use this", default: true },
        order: { type: "number", label: "Order", min: 0, step: 1, internal: true },
      },
      unique: [{ fields: ["name"] }],
      signedIn: { read: ["name", "unit", "used", "order"] },
      seed: BODY_NUMBER_SEEDS,
    },
    // A person's body scan (stage 172, ADR 2321): seen by them and the coach they are with now,
    // and by nobody else, ever. Its file goes with it.
    scan: {
      label: "Body scan",
      plural: "Body scans",
      icon: "scan-line",
      titleField: "label",
      description:
        "One body scan: its day, the numbers a person read off it and, if they kept it, the file. " +
        "Read by the person and the coach they are with now alone.",
      navigation: "none",
      fields: {
        label: { type: "text", label: "Name", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        date: { type: "date", label: "Date", required: true },
        numbers: {
          type: "document",
          label: "Numbers",
          required: true,
          description: "Each with its name and unit as they were that day.",
          schema: SCAN_NUMBERS_SCHEMA,
          maxBytes: 16_384,
        },
        file: { type: "file", label: "File", members: "private" },
        addedAs: {
          type: "select",
          label: "Added by",
          options: [
            { value: "self", label: "Themselves" },
            { value: "staff", label: "A coach" },
          ],
        },
        addedByName: { type: "text", label: "Added by (coach)" },
        scanKey: { type: "text", label: "Key", internal: true },
      },
      unique: [{ fields: ["person", "scanKey"] }],
      customer: {
        field: "person",
        read: ["label", "date", "numbers", "file", "addedAs", "addedByName", "scanKey"],
        write: ["file"],
        createOnly: ["file"],
        delete: "private",
        private: true,
        teamWrites: true,
        adults: true,
      },
      indexes: [["person", "date"]],
    },
    // Something a person is working towards (stage 172). `goal` is the weekly goal's.
    target: {
      label: "Goal",
      plural: "Goals",
      icon: "flag",
      titleField: "words",
      description:
        "A goal of one person's: in words, or a number to reach in an exercise or a test, perhaps " +
        "by a day. Read by the person and the coach they are with now alone.",
      navigation: "none",
      fields: {
        words: { type: "text", label: "Goal", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        exercise: { type: "relation", label: "Exercise", to: "programs.exercise" },
        test: { type: "relation", label: "Test", to: "programs.test" },
        measure: { type: "select", label: "Measured in", options: RESULT_MEASURE_OPTIONS },
        better: {
          type: "select",
          label: "Which is better",
          options: [
            { value: "higher", label: "Higher" },
            { value: "lower", label: "Lower" },
          ],
        },
        target: { type: "number", label: "Number to reach", min: 0, max: 1_000_000 },
        start: { type: "number", label: "Best when it was set", min: 0, max: 1_000_000 },
        by: { type: "date", label: "By" },
        doneOn: {
          type: "date",
          label: "Done on",
          description: "A goal in words, once it is done.",
        },
        setAs: {
          type: "select",
          label: "Set by",
          options: [
            { value: "self", label: "Themselves" },
            { value: "staff", label: "A coach" },
          ],
        },
        setByName: { type: "text", label: "Set by (coach)" },
        setOn: { type: "date", label: "Set on" },
        targetKey: { type: "text", label: "Key", internal: true },
      },
      unique: [{ fields: ["person", "targetKey"] }],
      customer: {
        field: "person",
        read: [
          "words",
          "exercise",
          "test",
          "measure",
          "better",
          "target",
          "start",
          "by",
          "doneOn",
          "setAs",
          "setByName",
          "setOn",
          "targetKey",
        ],
        write: [],
        delete: "private",
        private: true,
        teamWrites: true,
      },
      indexes: [["person"]],
    },
    // A coach's few questions, how often and by when (stage 176): one client's, or everyone's on a
    // membership plan (the part below). It holds no answer.
    update: {
      label: "Update asked for",
      plural: "Updates asked for",
      icon: "message-circle-question",
      titleField: "label",
      description:
        "The questions a coach asks a client every day, week, 2 weeks or month, and the day and " +
        "hour the answers are due.",
      navigation: "none",
      fields: {
        label: { type: "text", label: "Name", required: true },
        person: { type: "relation", label: "Person", to: "person" },
        every: { type: "select", label: "How often", required: true, options: everyOptions },
        day: { type: "select", label: "Due on", required: true, options: weekdayOptions },
        hour: {
          type: "number",
          label: "Due by (hour)",
          required: true,
          min: 9,
          max: 22,
          step: 1,
          description: "The hour of the business's day: 18 is 6:00 pm.",
        },
        from: {
          type: "date",
          label: "Set on",
          internal: true,
          description: "Which weeks one asked for every 2 weeks falls on is counted from here.",
        },
        questions,
        on: { type: "boolean", label: "On" },
      },
      timelineLinks: ["person"],
      indexes: [["person"], ["on"]],
    },
    // One update, due on a day: what was asked, whether it was sent, and nothing of what was
    // answered. So what happens by itself may read it, and no automation reads an answer.
    updatedue: {
      label: "Update due",
      plural: "Updates due",
      icon: "calendar-clock",
      titleField: "title",
      description:
        "An update a client was asked for on a day: sent, missed or excused. Never what they " +
        "answered.",
      navigation: "none",
      fields: {
        title: { type: "text", label: "Name", required: true },
        update: { type: "relation", label: "Asked for by", to: "programs.update", readOnly: true },
        person: {
          type: "relation",
          label: "Person",
          to: "person",
          required: true,
        },
        personName: { type: "text", label: "Person's name", snapshotOf: "person", readOnly: true },
        // Written by this pack's automations: who asks, and the names as they were.
        coach: { type: "user", label: "Coach", readOnly: true },
        coachName: { type: "text", label: "Coach's name", snapshotOf: "coach", readOnly: true },
        every: { type: "select", label: "How often", readOnly: true, options: everyOptions },
        day: { type: "date", label: "Day", required: true },
        opensAt: { type: "datetime", label: "Asked at", readOnly: true, zoneField: "timezone" },
        dueAt: { type: "datetime", label: "Due", readOnly: true, zoneField: "timezone" },
        timezone: { type: "timezone", label: "Time zone", readOnly: true },
        questions: { ...questions, readOnly: true },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "waiting", label: "Not sent yet" },
            { value: "sent", label: "Sent" },
            { value: "missed", label: "Missed" },
            { value: "excused", label: "Excused" },
          ],
        },
        repliedAt: { type: "datetime", label: "Replied at", readOnly: true, zoneField: "timezone" },
        note: {
          type: "text",
          label: "Coach's message",
          readOnly: true,
          maxLength: NOTE_MAX,
          description: "What the coach wrote after several were missed.",
        },
        noteAt: {
          type: "datetime",
          label: "Message sent at",
          readOnly: true,
          zoneField: "timezone",
        },
        notice: {
          type: "text",
          label: "Notice",
          readOnly: true,
          maxLength: NOTE_MAX,
          description: "The business's own words, sent after several were missed.",
        },
        noticeAt: {
          type: "datetime",
          label: "Notice sent at",
          readOnly: true,
          zoneField: "timezone",
        },
      },
      unique: [{ fields: ["update", "person", "day"] }],
      states: {
        field: "state",
        initial: "waiting",
        moves: [
          // Late ones too, and one that did not count: a client may always send the newest.
          { from: ["waiting", "missed", "excused"], to: "sent", by: ["customer"], final: true },
          { from: ["waiting", "excused"], to: "missed", by: ["staff"] },
          { from: ["waiting", "missed"], to: "excused", by: ["staff"] },
          { from: "excused", to: "waiting", by: ["staff"] },
        ],
      },
      customer: {
        field: "person",
        read: [
          "title",
          "update",
          "coach",
          "coachName",
          "every",
          "day",
          "opensAt",
          "dueAt",
          "timezone",
          "questions",
          "state",
          "repliedAt",
          "note",
          "noteAt",
          "notice",
          "noticeAt",
        ],
        write: [],
      },
      indexes: [
        ["person", "dueAt"],
        ["coach", "dueAt"],
        ["update", "dueAt"],
        ["opensAt"],
        ["dueAt"],
      ],
    },
    // What a client answered, read by them and the coach they sent it to while they are their
    // coach (ADR 2360): never other staff, an assistant, search or an export.
    updateanswer: {
      label: "Update",
      plural: "Updates",
      icon: "message-circle",
      titleField: "label",
      description:
        "What a client answered their coach, with the reply. Read by the two of them alone.",
      navigation: "none",
      fields: {
        label: { type: "text", label: "Name", required: true },
        due: { type: "relation", label: "Update due", to: "programs.updatedue", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        day: { type: "date", label: "Day" },
        coach: { type: "user", label: "Sent to" },
        sentAt: { type: "datetime", label: "Sent at", readOnly: true },
        shownTo: {
          type: "user",
          label: "Also shown to",
          description: "A later coach the client chose to show it to.",
        },
        answers: {
          type: "document",
          label: "Answers",
          description: "Each question as it was asked, with its answer.",
          schema: ANSWERS_SCHEMA,
          maxBytes: 65_536,
        },
        photo: { type: "file", label: "Photo", members: "private" },
        reply: { type: "text", label: "Reply", multiline: true, maxLength: REPLY_MAX },
        repliedAt: { type: "datetime", label: "Replied at" },
      },
      unique: [{ fields: ["due"] }],
      customer: {
        field: "person",
        read: [
          "label",
          "due",
          "day",
          "coach",
          "shownTo",
          "sentAt",
          "answers",
          "photo",
          "reply",
          "repliedAt",
        ],
        write: [],
        private: true,
        // Only a coach reads it: a parent or the gym could not, so nobody under 18 is asked.
        adults: true,
        carers: { named: ["coach", "shownTo"], write: ["reply", "repliedAt"] },
      },
      indexes: [["person"], ["due"]],
    },
  },
  settings: {
    plateStep: {
      type: "select",
      label: "Round weights to",
      description:
        "A set written as a percentage of someone's best shows in kilos, to the nearest weight " +
        "your plates make.",
      options: [
        { value: "1", label: "1 kg" },
        { value: "2.5", label: "2.5 kg" },
        { value: "5", label: "5 kg" },
      ],
      default: "2.5",
    },
    // Off for a real gym until a lawyer has looked at scans as health information (issue #1155),
    // so a person turns either on: an assistant's change waits for one (ADR 2321).
    bodyScans: {
      type: "boolean",
      label: "Body scans",
      description:
        "Body scans are health information, and the law has rules about keeping it. Talk to a " +
        "lawyer before you turn this on. Only the {term:customer} and their coach see one, and " +
        "nobody under 18 has any.",
      default: false,
      personApproves: true,
    },
    memberScans: {
      type: "boolean",
      label: "{Term:customers} add their own scans",
      description: "Off, only their coach adds them.",
      default: false,
      personApproves: true,
    },
    ownWorkouts: {
      type: "boolean",
      label: "{Term:customers} can make their own workouts",
      description:
        "They pick exercises, tick off sets and save it, with no program. What they have made " +
        "stays theirs when this is turned off.",
      default: true,
    },
    ownExercises: {
      type: "boolean",
      label: "They can add an exercise you don't have",
      description: "It is seen by them and their coach, and never goes in your exercise bank.",
      default: true,
    },
    weeklyGoal: {
      type: "number",
      label: "Weekly goal to begin with",
      description: "Workouts a week. Each {term:customer} can pick their own number.",
      default: 3,
      min: 1,
      max: 7,
    },
    // Weekly updates (stage 176): off until the business turns them on.
    updates: {
      type: "boolean",
      label: "Weekly updates",
      description:
        "A {term:staffmember} asks their {term:customers} a few questions each week and answers " +
        "them. Only the two of them read the answers.",
      default: false,
    },
    updatesEvery: {
      type: "select",
      label: "How often",
      description: "What a new one starts with. The {term:staffmember} can change it.",
      options: everyOptions,
      default: "week",
    },
    updatesDay: { type: "select", label: "Due on", options: weekdayOptions, default: "sun" },
    updatesHour: {
      type: "select",
      label: "Due by",
      options: DUE_HOURS.map((h) => ({ value: String(h), label: hourWords(h) })),
      default: "18",
    },
    updatesTellAfter: {
      type: "number",
      label: "Tell the {term:staffmember} after this many missed in a row",
      default: 2,
      min: 1,
      max: 10,
    },
    updatesNotice: {
      type: "boolean",
      label: "Send a notice after more are missed",
      default: false,
    },
    updatesNoticeAfter: {
      type: "number",
      label: "Send it after this many missed in a row",
      default: 4,
      min: 1,
      max: 20,
    },
    updatesNoticeWords: {
      type: "text",
      label: "What the notice says",
      // Sent as it stands, with nobody asked: a person's words (ADR 0590).
      personApproves: true,
      description: "Up to 300 letters, with no links or phone numbers.",
      default:
        "You've missed your last few updates. Send one in the next 7 days, or tell us why you can't.",
    },
  },
  settingsPlace: "programs",
  routineMail: programsRoutineMail,
  views: {
    // A theme is a category, not something an exercise moves through: a table sorted by it, not
    // a board (ADR 1051).
    bankByTheme: {
      label: "Bank by theme",
      object: "programs.exercise",
      filter: { field: "source", op: "is_null" },
      sort: { field: "theme", direction: "asc" },
      columns: ["name", "theme", "measure", "level", "equipment"],
    },
    programsPublished: {
      label: "Published programs",
      object: "programs.program",
      filter: { field: "publishedVersion", op: "is_not_null" },
      sort: { field: "publishedAt", direction: "desc" },
      columns: ["title", "kind", "weekCount", "publishedVersion", "publishedAt"],
    },
    activeAssignments: {
      label: "Active assignments",
      object: "programs.assignment",
      filter: { field: "state", op: "eq", value: "active" },
      sort: { field: "startDate", direction: "desc" },
      columns: ["title", "kind", "person", "classType", "startDate", "endDate", "sessionCount"],
    },
    sessionsThisWeek: {
      label: "Sessions this week",
      object: "programs.session",
      filter: {
        and: [
          { field: "date", op: "gte", value: { $relative: "startOfWeek" } },
          { field: "date", op: "lt", value: { $relative: "startOfNextWeek" } },
        ],
      },
      sort: { field: "date", direction: "asc" },
      columns: ["name", "date", "kind", "person", "classType", "state"],
    },
    sessionsCalendar: {
      label: "Sessions calendar",
      object: "programs.session",
      type: "calendar",
      dateField: "date",
      mode: "week",
      cardFields: ["person", "classType", "state"],
    },
    setsThisWeek: {
      label: "Sets logged this week",
      object: "programs.log",
      filter: {
        and: [
          { field: "date", op: "gte", value: { $relative: "startOfWeek" } },
          { field: "date", op: "lt", value: { $relative: "startOfNextWeek" } },
        ],
      },
      sort: { field: "date", direction: "desc" },
      columns: [
        "person",
        "exercise",
        "label",
        "level",
        "targetReps",
        "actualReps",
        "targetLoad",
        "actualLoad",
        "actualSeconds",
        "rpe",
        "recordedAs",
      ],
    },
  },
  dashboards: programsDashboards,
  // A client's Person page: their sets (the Training tab), their assignments and their sessions.
  recordTabs: {
    personTraining: {
      label: "Logged sets",
      on: "person",
      tab: "training",
      view: {
        type: "table",
        object: "programs.log",
        relation: "person",
        columns: [
          "date",
          "exercise",
          "label",
          "level",
          "targetReps",
          "actualReps",
          "targetLoad",
          "actualLoad",
          "actualSeconds",
          "rpe",
          "recordedAs",
        ],
        sort: { field: "date", direction: "desc" },
      },
      order: 40,
    },
  },
  recordPanels: {
    personAssignments: {
      label: "Assigned programs",
      on: "person",
      tab: "training",
      view: {
        type: "table",
        object: "programs.assignment",
        relation: "person",
        columns: ["title", "startDate", "endDate", "state"],
        sort: { field: "startDate", direction: "desc" },
      },
      order: 40,
    },
    personSessions: {
      label: "Sessions",
      on: "person",
      tab: "training",
      view: {
        type: "table",
        object: "programs.session",
        relation: "person",
        columns: ["name", "date", "state"],
        sort: { field: "date", direction: "desc" },
      },
      order: 41,
    },
  },
  // The coach role (ADR 0889; stage 79 step 12, ADR 1001): a coach's own clients, in the app:
  // their sessions and sets, logging and marking for them, their history and progress. And
  // building programs for them: a coach makes and changes any client program, the client
  // programs being shared templates (the owner, 2026-12-01), never a class or course one; assigns
  // only to a client they look after; and adds exercises to the bank without changing what is
  // there. Only the People an active assignment names them coach of; no class sessions, no
  // settings. One role with Bookings' and Rostering's coach (ADR 0990: the same key).
  roles: {
    staffmember: {
      label: "{Term:staffmember}",
      description:
        "Clients: sees the clients they coach (an active program naming them their coach), " +
        "their sessions, sets, history and progress, and logs sets and marks sessions for " +
        "them; asks them for updates and answers them; sets and moves their levels on progressions; " +
        "adds their test results, body scans and goals; builds and changes client programs " +
        "(shared templates) and assigns them to their clients, and adds to the exercise bank " +
        "and the progressions; no other clients, and no class programs.",
      permissions: ["programs:coach", "programs:assign", "programs:bank"],
      read: [
        "programs.assignment",
        "programs.session",
        "programs.exercise",
        "programs.progression",
        "programs.phase",
        "programs.warmup",
        "programs.test",
        "programs.bodynumber",
        "programs.update",
        "programs.updatedue",
      ],
      looksAfter: {
        "programs.update": "person",
        "programs.updatedue": "person",
        "programs.updateanswer": "person",
        "programs.assignment": "person",
        "programs.session": "person",
        "programs.log": "person",
        "programs.position": "person",
        "programs.move": "person",
        "programs.result": "person",
        "programs.scan": "person",
        "programs.target": "person",
      },
      writes: {
        "programs.program": {
          where: { kind: ["client"] },
          create: true,
          // Every client program, as shared templates (the owner, 2026-12-01; ADR 1001 as amended).
          change: { any: true },
        },
        "programs.exercise": { create: true },
        // Progressions as the bank: a coach adds one, and changes none already there.
        "programs.progression": { create: true },
      },
    },
  },
  automations: { ...programsAutomations, ...updatesAutomations },
  tools: {
    assign,
    today,
    sessionGet,
    classToday,
    logAdd,
    logRemove,
    logUpdate,
    sessionComplete,
    history,
    progress,
    standing,
    bankUsage,
    draft,
    exercisesUpsert,
    programSave,
    programGet,
    screenClass,
    progressionWrite,
    levelSet,
    levelMove,
    levels,
    levelCounts,
    levelPick,
    programCopy,
    classQueue,
    classMove,
    phaseList,
    phaseDelete,
    librarySave,
    libraryFind,
    classNext,
    classRefresh,
    classUnqueue,
    // A coach's clients (stage 101, ADR 1360).
    clients,
    clientProgram,
    clientRefresh,
    clientUndo,
    clientDid,
    onlineList,
    onlineStartWaiting,
    keyDateSet,
    startsMine,
    // A member's own workouts (stage 143).
    ownTraining,
    ownBank,
    ownSave,
    ownDelete,
    workoutSave,
    workoutDelete,
    goalSet,
    // Tests, results of whole workouts, body scans and goals (stage 172).
    tests,
    resultSave,
    resultRemove,
    workoutResult,
    scans,
    scanAdd,
    clientScanAdd,
    scanRemove,
    clientScanRemove,
    targets,
    targetSave,
    clientTargetSave,
    targetRemove,
    clientTargetRemove,
    // Weekly updates (stage 176).
    updatesMine,
    updateSend,
    updatesShare,
    updates,
    updateHistory,
    updateReply,
    updateExcuse,
    updateMessage,
    updateSetUps,
    updateSave,
  },
  parts: {
    // Weekly updates for everyone on a membership plan (stage 176), on whenever Memberships is: a
    // business without memberships asks its clients one by one.
    planUpdates: {
      label: "Updates for a whole plan",
      description: "Asks everyone on a membership plan who has a coach for the same updates.",
      needs: ["memberships"],
      fields: {
        update: {
          plan: {
            type: "relation",
            label: "Membership plan",
            to: "memberships.plan",
            description: "Everyone on it who has a coach is asked.",
          },
        },
      },
      permissions: { read: ["memberships.plan", "memberships.membership"] },
      tools: { updatePlans, updatePlanSave },
      automations: { planUpdatesDaily, planUpdateSetUp },
    },
  },
  // Staff screens in the product's admin (stage 47, ADR 0660), each gated by what it writes or
  // calls: the bank its exercises and the builder its programs (core record writes: any member,
  // and a coach through the role's writes, ADR 1001, never a viewer); the client view, a tab on Person, by
  // logging and completing a client's sessions (`programs:coach`, which the coach role holds too,
  // ADR 0889; the role never opens a Person's page).
  screens: {
    bank: {
      label: "Exercise bank",
      block: "programs-bank",
      export: "ExerciseBank",
      width: "wide",
      skeleton: "table",
      place: { key: "programs", order: 10 },
      writes: ["programs.exercise"],
    },
    // The programs and the builder one opens in: the list, then the program edited where it
    // stands. It is a program's page (ADR 1260), so a link to a program from search, an
    // assignment or a session opens the builder on it.
    builder: {
      label: "Programs",
      block: "programs-builder",
      export: "ProgramWorkspace",
      width: "wide",
      skeleton: "calendar",
      place: { key: "programs", order: 5 },
      // Whoever makes or changes programs (a coach too, ADR 1001); its draft is
      // offered to whoever may call them (`access.mine`).
      writes: ["programs.program"],
      page: { object: "programs.program" },
    },
    // The classes' programs along the weeks, and where a class's next one is added (stage 100).
    plan: {
      label: "Plan",
      block: "programs-builder",
      export: "ClassPlan",
      width: "wide",
      skeleton: "calendar",
      place: { key: "programs", order: 6 },
      opens: ["classQueue", "classNext", "classUnqueue"],
    },
    // The blocks and sessions saved to add to any program, made and changed on their own screen
    // (stage 100). It is a library item's page, so a link to one opens it here.
    library: {
      label: "Library",
      block: "programs-builder",
      export: "LibraryScreen",
      width: "wide",
      skeleton: "table",
      place: { key: "programs", order: 7 },
      writes: ["programs.libraryitem"],
      page: { object: "programs.libraryitem" },
    },
    // A coach's clients, one person or a small group, and each one's program (stage 101).
    clients: {
      label: "Clients",
      block: "programs-builder",
      export: "ClientsScreen",
      width: "wide",
      skeleton: "table",
      place: { key: "programs", order: 8 },
      writes: ["programs.client"],
      opens: ["clients", "clientProgram", "clientRefresh", "clientUndo", "clientDid"],
    },
    // The gym's online programs: how each is offered, when people start and who is on it.
    online: {
      label: "Online",
      block: "programs-builder",
      export: "OnlineScreen",
      width: "wide",
      skeleton: "table",
      place: { key: "programs", order: 9 },
      writes: ["programs.program"],
      opens: ["onlineList", "onlineStartWaiting", "keyDateSet"],
    },
    // Their clients' weekly updates (stage 176): answers to read and reply to, who missed several,
    // and what each is asked.
    updates: {
      label: "Weekly updates",
      block: "programs-updates",
      export: "UpdatesScreen",
      width: "standard",
      skeleton: "list",
      place: { key: "programs", order: 9 },
      opens: [
        "updates",
        "updateReply",
        "updateExcuse",
        "updateMessage",
        "updateSetUps",
        "updateSave",
      ],
    },
    // On Today: once for each client who has missed several, and how many wait for a reply.
    updatesToday: {
      label: "Weekly updates",
      block: "programs-updates",
      export: "UpdatesToday",
      width: "standard",
      skeleton: "list",
      onToday: { order: 35 },
      opens: ["updates"],
    },
    client: {
      label: "Programs",
      block: "programs-coach-client",
      export: "CoachClient",
      width: "standard",
      skeleton: "list",
      opens: ["logAdd", "logRemove", "sessionComplete"],
      record: { object: "person", as: "personId", tab: "training" },
    },
  },
  // Its section of My account (stage 48, ADR 0710): a member's progress, shown once they have a
  // program or a logged set.
  portal: {
    training: {
      label: "Training",
      web: { block: "programs-progress", export: "Progress" },
      native: { block: "programs-native-progress", export: "ProgressScreen" },
      order: 50,
      has: ["programs.assignment", "programs.log"],
    },
  },
  // A class's program on a screen on the wall (stage 83 step 5; ADRs 1030 and 1032): about no one
  // person (only notes written for everyone), so the TV's remote may choose it and page through it.
  screenViews: {
    class: {
      label: "Program",
      description: "Today's session of a class type, a block at a time, to coach from the wall.",
      block: "programs-screen-class",
      export: "ClassProgramView",
      read: "screenClass",
      selfSelect: true,
    },
  },
});
