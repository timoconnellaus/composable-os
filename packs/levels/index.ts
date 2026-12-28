// Levels and skills (stage 147, ADR 2070): belts, swim levels, beginner to advanced, an induction,
// a licence. One list of sets: levels in order, or one skill. Any business can use it and it needs
// no other pack. Beside Bookings it counts classes attended and shows a class's people by level.
//
// Everything that is a rule is the host's, declared here as behaviours (ADR 0404):
//   - a level reached and a skill done are records nobody rewrites: their only moves are to undone,
//     and for a skill that ran out, to replaced by the new tick (`states`);
//   - a person has one live record of each level and each skill (`unique`), so two staff pressing at
//     once make one;
//   - a person reads their own, and a parent a child's only where the set says parents see it
//     (`customer.guardians.when`, ADR 2072). Nobody but staff writes them;
//   - a level reached here is a certificate where the set gives them (`certificate`, ADR 2351);
//   - a grading only the invited can book is the event's own `needs`, and an invitation is what
//     answers it (ADR 2350). An invited person, or their parent, may say not this time.
import { defineExtension } from "@composable-os/sdk";
import {
  afterAClass,
  afterAOneToOne,
  everyMorning,
  everyMorningWithClasses,
} from "./automations.ts";
import { grade, undoGrade } from "./grade.ts";
import {
  eventChanged,
  inviteAfterAClass,
  inviteEachMorning,
  inviteOnSale,
  inviteOnSkill,
  tellInvited,
  tellNote,
  tellResult,
} from "./grading-automations.ts";
import {
  answerInvitation,
  grading,
  invite,
  myGradings,
  nextGradings,
  setGrading,
  uninvite,
} from "./gradings.ts";
import { DONE, GRADING, INVITATION, LEVEL, SET, SKILL, STANDING } from "./read.ts";
import { levelsRoutineMail } from "./routine-mail.ts";
import {
  COACH,
  classLevels,
  find,
  holds,
  mine,
  move,
  nextClasses,
  people,
  person,
  putBack,
  remove,
  SETUP,
  save,
  sets,
  tickSkill,
  undoMove,
  untick,
} from "./tools.ts";

const YES_NO = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];
const WAYS = [
  { value: "here", label: "By a {term:staffmember}" },
  { value: "elsewhere", label: "Learned elsewhere" },
  { value: "itself", label: "By itself" },
];
/** Who made a record, and their name as it was. */
const BY = {
  by: { type: "user" as const, label: "By", readOnly: true },
  byName: { type: "text" as const, label: "By", snapshotOf: "by", readOnly: true },
};
/** Who made a record of where someone is, and how. */
const HOW = { how: { type: "select" as const, label: "How", options: WAYS }, ...BY };
const PARENTS_SEE = { via: "set", field: "parentsSee", in: ["yes"] };

export default defineExtension({
  id: "levels",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Levels and skills",
  description:
    "Levels people move up through in order (belts, swim levels, beginner to advanced) and single " +
    "skills (an induction, a licence): what each takes, where each person is, and what is left.",
  permissions: {
    // person: the names on every list, and finding someone to give a level to. settings.timezone:
    // the business's own day, which a skill runs out on. me.family: whose levels a parent may see. record.usedBy: what
    // needs a level or skill, asked before it is taken off the list. public.list: the events and class types a customer may see,
    // for their invitations and what a level opens.
    read: ["person"],
    write: [],
    operations: ["settings.timezone", "me.family", "record.usedBy", "public.list"],
    // routine-mail and email-send: telling people of an invitation and a result (ADR 0590).
    modules: ["ops", "routine-mail", "email-send"],
  },
  // Ticking and moving is every staff member's and the coach role's. Setting levels up is any staff
  // member's too, and a coach's when an admin grants it.
  grantable: [SETUP],
  grantableLabels: {
    [SETUP]: "Levels: set up the levels and skills, and what each takes",
  },
  roles: {
    staffmember: {
      label: "{Term:staffmember}",
      description:
        "Levels: sees where everyone is on each set of levels, ticks skills and moves people up; " +
        "does not change what a level takes.",
      permissions: [COACH],
      read: [],
    },
  },
  objects: {
    set: {
      label: "Levels",
      plural: "Levels and skills",
      icon: "signal",
      titleField: "name",
      description:
        "One entry of the list: levels in order, or one skill on its own. Set up on its own screen.",
      navigation: "settings",
      place: { key: "people", order: 40 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        kind: {
          type: "select",
          label: "Kind",
          required: true,
          default: "levels",
          options: [
            { value: "levels", label: "Levels in order" },
            { value: "skill", label: "One skill" },
          ],
        },
        style: {
          type: "select",
          label: "Drawn as",
          default: "mark",
          options: [
            { value: "belt", label: "A belt" },
            { value: "mark", label: "A coloured mark" },
          ],
        },
        // A select, so the visibility seam can ask it of a child's records (ADR 2072).
        parentsSee: {
          type: "select",
          label: "Parents see it",
          required: true,
          default: "yes",
          options: YES_NO,
        },
        inviteWhen: {
          type: "select",
          label: "Invite when ready",
          default: "staff",
          options: [
            { value: "staff", label: "By a {term:staffmember}" },
            { value: "itself", label: "By itself" },
          ],
          description: "Who invites people to a grading once they have done all a level takes.",
        },
        certificate: {
          type: "select",
          label: "Certificate",
          default: "no",
          options: YES_NO,
          description: "People can open and save a certificate for a level they reached here.",
        },
        order: { type: "number", label: "Order", min: 0, step: 1, internal: true },
      },
      signedIn: { read: ["name", "kind", "style", "order", "certificate"] },
    },
    level: {
      label: "Level",
      plural: "Levels",
      icon: "signal",
      titleField: "name",
      description: "One level of a set, in its order, and what it takes to reach it.",
      navigation: "settings",
      place: { key: "people", order: 41 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        set: { type: "relation", label: "Set", to: SET, required: true },
        color: { type: "text", label: "Colour" },
        stripes: { type: "number", label: "Stripes", min: 0, max: 4, step: 1 },
        order: { type: "number", label: "Order", required: true, min: 0, step: 1 },
        timeCount: {
          type: "number",
          label: "Time at the level before",
          min: 1,
          max: 120,
          step: 1,
          description: "So many weeks or months. Empty: none.",
        },
        timeUnit: {
          type: "select",
          label: "Counted in",
          default: "months",
          options: [
            { value: "weeks", label: "Weeks" },
            { value: "months", label: "Months" },
          ],
        },
        movedBy: {
          type: "select",
          label: "Who moves them up",
          required: true,
          default: "coach",
          options: [
            { value: "coach", label: "A {term:staffmember}, any time" },
            { value: "grading", label: "At a grading" },
            { value: "itself", label: "By itself" },
          ],
        },
      },
      signedIn: {
        read: ["name", "set", "color", "stripes", "order", "timeCount", "timeUnit", "movedBy"],
      },
      // Something else can need it first (ADR 2170): this level or a higher one of its set.
      needed: {
        by: STANDING,
        as: "level",
        person: "person",
        states: ["given"],
        in: "set",
        order: "order",
      },
      indexes: [["set", "order"]],
    },
    skill: {
      label: "Skill",
      plural: "Skills",
      icon: "check",
      titleField: "name",
      description: "One thing a person can do: part of what a level takes, or a set of its own.",
      navigation: "settings",
      place: { key: "people", order: 42 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        set: { type: "relation", label: "Set", to: SET, required: true },
        level: {
          type: "relation",
          label: "Level",
          to: LEVEL,
          description: "The level it is needed for. Empty: it stands alone.",
        },
        video: { type: "url", label: "Video" },
        order: { type: "number", label: "Order", min: 0, step: 1, internal: true },
        runsOutAfter: {
          type: "number",
          label: "Runs out after",
          min: 1,
          max: 120,
          step: 1,
          description: "Months from the day it was done. Empty: never.",
        },
      },
      signedIn: {
        read: ["name", "set", "level", "video", "order", "runsOutAfter"],
      },
      // Something else can need it first (ADR 2170), until the day it runs out.
      needed: {
        by: DONE,
        as: "skill",
        person: "person",
        states: ["done"],
        in: "set",
        until: "runsOut",
        from: ["fromClass", "fromOneToOne"],
      },
      indexes: [["set", "order"]],
    },
    standing: {
      label: "Level reached",
      plural: "Levels reached",
      icon: "signal",
      titleField: "name",
      description:
        "That a person reached a level: when, and by whom. The highest one a person holds is the " +
        "level they are at. Made by moving someone up; a mistake is undone and kept.",
      place: { key: "people", order: 43 },
      live: ["person", "set"],
      fields: {
        name: { type: "text", label: "Level", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        set: { type: "relation", label: "Set", to: SET, required: true },
        level: { type: "relation", label: "The level", to: LEVEL, required: true },
        since: { type: "date", label: "Since", required: true },
        how: {
          type: "select",
          label: "How",
          options: [...WAYS, { value: "grading", label: "Passed at a grading" }],
        },
        ...BY,
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "given", label: "Reached" },
            { value: "undone", label: "Undone" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "given",
        moves: [{ from: "given", to: "undone", by: ["staff"], final: true }],
      },
      unique: [{ fields: ["person", "level"], states: ["given"] }],
      customer: {
        field: "person",
        read: ["name", "person", "set", "level", "since", "how", "byName", "state"],
        write: [],
        guardians: { when: PARENTS_SEE },
      },
      // A level reached here is a certificate, where the set gives them (ADR 2351).
      certificate: {
        what: "name",
        on: "since",
        by: "byName",
        colour: "level.color",
        states: ["given"],
        when: { path: "set.certificate", in: ["yes"] },
        says: {
          field: "how",
          words: {
            grading: "has passed the grading for",
            here: "has reached",
            itself: "has reached",
          },
        },
      },
      timelineLinks: ["person"],
      indexes: [["person", "set"], ["set"]],
    },
    done: {
      label: "Skill done",
      plural: "Skills done",
      icon: "check",
      titleField: "name",
      description:
        "That a person has a skill: the day they did it, who said so, and the day it runs out. A " +
        "mistake is undone and kept, and one that ran out is replaced and kept.",
      place: { key: "people", order: 44 },
      live: ["person", "set"],
      fields: {
        name: { type: "text", label: "Skill", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        set: { type: "relation", label: "Set", to: SET, required: true },
        skill: { type: "relation", label: "The skill", to: SKILL, required: true },
        on: { type: "date", label: "Done", required: true },
        runsOut: {
          type: "date",
          label: "Runs out",
          description: "The first day it no longer counts. Empty: never.",
        },
        ...HOW,
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "done", label: "Done" },
            { value: "replaced", label: "Done again since" },
            { value: "undone", label: "Undone" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "done",
        moves: [
          { from: "done", to: "undone", by: ["staff"], final: true },
          { from: "done", to: "replaced", by: ["staff"] },
          // The new tick was refused, so the one it was to replace is theirs still.
          { from: "replaced", to: "done", by: ["staff"] },
        ],
      },
      unique: [{ fields: ["person", "skill"], states: ["done"] }],
      customer: {
        field: "person",
        read: ["name", "person", "set", "skill", "on", "runsOut", "state"],
        write: [],
        guardians: { when: PARENTS_SEE },
      },
      timelineLinks: ["person"],
      indexes: [["person", "set"], ["set"], ["runsOut"]],
    },
    // A grading (stage 175, ADR 2352): an event people are passed at. The event is Ticketing's; its
    // name and time are kept here as they are now, for what a member and a parent are told.
    grading: {
      label: "Grading",
      plural: "Gradings",
      icon: "award",
      titleField: "name",
      navigation: "settings",
      place: { key: "people", order: 45 },
      description:
        "What an event grades people for: a set of levels, and which of them. Set on the event.",
      fields: {
        name: { type: "text", label: "Name", required: true },
        event: {
          type: "text",
          label: "Event",
          readOnly: true,
          description: "The event's id.",
        },
        startsAt: { type: "datetime", label: "Starts", readOnly: true },
        timezone: { type: "timezone", label: "Time zone", readOnly: true },
        set: { type: "relation", label: "Grading for", to: SET, required: true },
        levels: {
          type: "relation",
          label: "Levels",
          to: LEVEL,
          many: true,
          description: "Which of the set's levels. Empty: any.",
        },
        who: {
          type: "select",
          label: "Who can book",
          required: true,
          default: "invited",
          options: [
            { value: "invited", label: "Only the invited" },
            { value: "everybody", label: "Everybody" },
          ],
        },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "on", label: "On" },
            { value: "off", label: "Off" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "on",
        moves: [
          { from: "on", to: "off", by: ["staff"] },
          { from: "off", to: "on", by: ["staff"] },
        ],
      },
      unique: [{ fields: ["event"] }],
      // An event only the invited can book needs one of these first (ADR 2350).
      needed: {
        by: INVITATION,
        as: "grading",
        person: "person",
        states: ["invited", "declined"],
        called: "an invitation",
      },
      customerVia: {
        from: INVITATION,
        field: "grading",
        read: ["name", "event", "startsAt", "timezone", "set", "state"],
      },
      indexes: [["state", "startsAt"], ["event"]],
    },
    invitation: {
      label: "Invitation to a grading",
      plural: "Invitations to gradings",
      icon: "mail",
      titleField: "name",
      navigation: "settings",
      place: { key: "people", order: 46 },
      description:
        "That a person was invited to a grading, for one level. Somebody who said not this time may " +
        "still book.",
      live: ["person", "grading"],
      fields: {
        name: { type: "text", label: "Level", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        grading: { type: "relation", label: "Grading", to: GRADING, required: true },
        level: { type: "relation", label: "The level", to: LEVEL, required: true },
        ...BY,
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "invited", label: "Invited" },
            { value: "declined", label: "Not this time" },
            { value: "withdrawn", label: "Taken back" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "invited",
        moves: [
          { from: "invited", to: "declined", by: ["staff", "customer"] },
          { from: "declined", to: "invited", by: ["staff", "customer"] },
          { from: ["invited", "declined"], to: "withdrawn", by: ["staff"], final: true },
        ],
      },
      unique: [{ fields: ["person", "grading"], states: ["invited", "declined"] }],
      // A parent answers for their child, whether or not the set shows parents a level: what they
      // are asked is to bring them.
      customer: {
        field: "person",
        read: ["name", "person", "grading", "level", "state"],
        write: ["state"],
        guardians: { write: true },
      },
      timelineLinks: ["person"],
      indexes: [["grading", "state"], ["person"]],
    },
    result: {
      label: "Grading result",
      plural: "Grading results",
      icon: "award",
      titleField: "name",
      navigation: "settings",
      place: { key: "people", order: 47 },
      description:
        "That a person passed a level, or not yet: when, and who said so. A mistake is undone and kept.",
      live: ["person", "grading"],
      fields: {
        name: { type: "text", label: "Level", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        set: { type: "relation", label: "Set", to: SET, required: true },
        level: { type: "relation", label: "The level", to: LEVEL, required: true },
        grading: {
          type: "relation",
          label: "Grading",
          to: GRADING,
          description: "Empty: passed on another day.",
        },
        standing: {
          type: "relation",
          label: "The level given",
          to: STANDING,
          description: "What undoing it takes back. Empty: they had the level already.",
        },
        on: { type: "date", label: "Day", required: true },
        outcome: {
          type: "select",
          label: "Result",
          required: true,
          options: [
            { value: "passed", label: "Passed" },
            { value: "not_yet", label: "Not yet" },
          ],
        },
        note: { type: "longText", label: "Staff note" },
        said: {
          type: "longText",
          label: "Note they can read",
          description: "Read by the person and, where parents see the levels, their parents.",
        },
        noteTold: {
          type: "boolean",
          label: "Told of the note",
          readOnly: true,
          description: "They were sent the note they can read. They are sent one once.",
        },
        ...BY,
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "given", label: "Given" },
            { value: "undone", label: "Undone" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "given",
        moves: [{ from: "given", to: "undone", by: ["staff"], final: true }],
      },
      unique: [{ fields: ["person", "grading"], states: ["given"] }],
      customer: {
        field: "person",
        read: ["name", "person", "set", "level", "on", "outcome", "said", "byName", "state"],
        write: [],
        guardians: { when: PARENTS_SEE },
      },
      timelineLinks: ["person"],
      indexes: [["person", "set"], ["grading", "state"], ["standing"]],
    },
  },
  routineMail: levelsRoutineMail,
  tools: {
    sets,
    save,
    remove,
    putBack,
    people,
    person,
    find,
    tickSkill,
    untick,
    move,
    undoMove,
    grade,
    undoGrade,
    holds,
    mine,
  },
  automations: { everyMorning, tellResult, tellNote },
  parts: {
    // Gradings on events (stage 175), on whenever Ticketing is: a business without events still
    // passes people from their own page.
    gradings: {
      label: "Grading days",
      description:
        "Makes an event a grading: who is ready, who is invited, and a pass or not yet for each.",
      needs: ["ticketing"],
      permissions: {
        read: ["ticketing.event", "ticketing.ticket"],
        write: ["ticketing.event"],
      },
      tools: {
        grading,
        setGrading,
        invite,
        uninvite,
        nextGradings,
        myGradings,
        answerInvitation,
      },
      automations: { tellInvited, inviteOnSale, inviteEachMorning, inviteOnSkill, eventChanged },
      screens: {
        grading: {
          label: "Grading",
          block: "levels-grading",
          export: "GradingDay",
          skeleton: "list",
          width: "standard",
          opens: ["grading", "grade"],
          uses: ["ticketing"],
          record: { object: "ticketing.event", as: "eventId", tab: "grading", order: 20 },
        },
      },
    },
    gradingClasses: {
      label: "Invited after a class",
      description: "Invites somebody to a grading as soon as the last class they needed is ticked.",
      needs: ["ticketing", "bookings"],
      permissions: {
        read: ["ticketing.event", "bookings.booking", "bookings.class"],
      },
      automations: { inviteAfterAClass },
    },
    // Everything about classes, on whenever Bookings is: a business without a timetable has levels,
    // skills and time, and no mention of a class.
    classes: {
      label: "Classes",
      description:
        "Counts the classes a person attended towards their next level or a skill, and shows a " +
        "class's people by level.",
      needs: ["bookings"],
      permissions: {
        read: [
          "bookings.booking",
          "bookings.class",
          "bookings.classtype",
          "bookings.service",
          "bookings.appointment",
        ],
        // What each class type needs, for the classes a new level opens.
        operations: ["needs.check"],
      },
      fields: {
        set: {
          classTypes: {
            type: "relation",
            label: "Class types",
            readWith: ["signedIn"],
            to: "bookings.classtype",
            many: true,
            description: "The class types it is for. Empty: any.",
          },
        },
        level: {
          classesNeeded: {
            type: "number",
            label: "Classes at the level before",
            readWith: ["signedIn"],
            min: 1,
            max: 1000,
            step: 1,
            description: "How many to attend. Empty: none.",
          },
          classTypes: {
            type: "relation",
            label: "Class types counted",
            readWith: ["signedIn"],
            to: "bookings.classtype",
            many: true,
            description: "Empty: the set's.",
          },
        },
        skill: {
          autoClasses: {
            type: "number",
            label: "Done by itself after",
            readWith: ["signedIn"],
            min: 1,
            max: 500,
            step: 1,
            description: "Classes attended. Empty: a person ticks it.",
          },
          autoTypes: {
            type: "relation",
            label: "Class types counted",
            readWith: ["signedIn"],
            to: "bookings.classtype",
            many: true,
            description: "Empty: any.",
          },
          // Where people get it, said to whoever is refused without it (ADR 2170).
          fromClass: {
            type: "relation",
            label: "People get it in this class type",
            readWith: ["signedIn"],
            to: "bookings.classtype",
            description: "Empty, with no one to one either: they ask.",
          },
          fromOneToOne: {
            type: "relation",
            label: "People get it in this one to one",
            readWith: ["signedIn"],
            to: "bookings.service",
            description: "Empty, with no class type either: they ask.",
          },
          autoOneToOne: {
            type: "boolean",
            label: "Done by itself after that one to one",
            readWith: ["signedIn"],
            description: "Once they came to it (a first assessment). Off: a person ticks it.",
          },
        },
      },
      tools: { classLevels, nextClasses },
      automations: { afterAClass, afterAOneToOne, everyMorningWithClasses },
      screens: {
        classLevels: {
          label: "Levels",
          block: "levels-class",
          export: "ClassLevels",
          width: "wide",
          skeleton: "table",
          opens: ["classLevels", "move"],
          uses: ["bookings"],
          record: { object: "bookings.class", as: "classId", tab: "bookings", order: 5 },
        },
      },
    },
  },
  screens: {
    // The set-up page (a set-up page, S1 to S4): the list with no record, one set with one.
    setup: {
      label: "Levels and skills",
      block: "levels-setup",
      export: "LevelsSetup",
      width: "standard",
      skeleton: "list",
      opens: ["save"],
      writes: [SET],
      page: { object: SET },
    },
    // Who is at each level, with no class needed (a day's-work screen).
    people: {
      label: "Levels",
      block: "levels-people",
      export: "LevelsPeople",
      width: "wide",
      skeleton: "list",
      place: { key: "people", order: 40 },
      opens: ["people", "move"],
    },
    person: {
      label: "Levels and skills",
      block: "levels-person",
      export: "PersonLevels",
      width: "standard",
      skeleton: "list",
      opens: ["person", "move"],
      record: { object: "person", as: "personId", tab: "training", order: 10 },
    },
  },
  portal: {
    mine: {
      label: "Levels",
      web: { block: "levels-mine", export: "MyLevels" },
      native: { block: "levels-native-mine", export: "MyLevelsScreen" },
      order: 25,
      has: [STANDING, DONE, INVITATION],
    },
  },
});
