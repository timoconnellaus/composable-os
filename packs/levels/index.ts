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
//     (`customer.guardians.when`, ADR 2072). Nobody but staff writes them.
import { defineExtension } from "@composable-os/sdk";
import {
  afterAClass,
  afterAOneToOne,
  everyMorning,
  everyMorningWithClasses,
} from "./automations.ts";
import { DONE, LEVEL, SET, SKILL, STANDING } from "./read.ts";
import {
  COACH,
  classLevels,
  find,
  holds,
  mine,
  move,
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

/** Who made a record of where someone is, and how. */
const HOW = {
  how: {
    type: "select" as const,
    label: "How",
    options: [
      { value: "here", label: "By a {term:staffmember}" },
      { value: "elsewhere", label: "Learned elsewhere" },
      { value: "itself", label: "By itself" },
    ],
  },
  by: { type: "user" as const, label: "By", readOnly: true },
  byName: { type: "text" as const, label: "By", snapshotOf: "by", readOnly: true },
};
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
    // needs a level or skill, asked before it is taken off the list.
    read: ["person"],
    write: [],
    operations: ["settings.timezone", "me.family", "record.usedBy"],
    modules: ["ops"],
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
          options: [
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ],
        },
        order: { type: "number", label: "Order", min: 0, step: 1, internal: true },
      },
      signedIn: { read: ["name", "kind", "style", "order"] },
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
        ...HOW,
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
        read: ["name", "person", "set", "level", "since", "state"],
        write: [],
        guardians: { when: PARENTS_SEE },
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
  },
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
    holds,
    mine,
  },
  automations: { everyMorning },
  parts: {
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
      tools: { classLevels },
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
      has: [STANDING, DONE],
    },
  },
});
