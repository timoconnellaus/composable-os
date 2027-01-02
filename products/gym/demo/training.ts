// Programs and courses: an exercise bank of real exercises with themes, levels and equipment; a
// class program and client programs, saved as data through the pack's operation and published;
// assigned weeks ago, with sessions done and sets logged on their days; and two courses, one a
// beginners' course given to members.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  imports,
  localInstant,
  me,
  type Random,
  ref,
  weekday,
} from "@composable-os/demo-data";
import type { Member } from "./members.ts";

type Measure = "reps" | "time" | "hold" | "weight_reps";

export const EXERCISES: readonly {
  key: string;
  name: string;
  theme: "mobility" | "strength" | "handstands" | "skill" | "conditioning";
  level: "beginner" | "intermediate" | "advanced";
  equipment: string[];
  areas: string[];
  measure: Measure;
  cues: string;
}[] = [
  {
    key: "pushup",
    name: "Push up",
    theme: "strength",
    level: "beginner",
    equipment: ["none"],
    areas: ["upper", "core"],
    measure: "reps",
    cues: "Body in one line, elbows at 45 degrees.",
  },
  {
    key: "ringrow",
    name: "Ring row",
    theme: "strength",
    level: "beginner",
    equipment: ["rings"],
    areas: ["upper"],
    measure: "reps",
    cues: "Squeeze the shoulder blades at the top.",
  },
  {
    key: "pullup",
    name: "Pull up",
    theme: "strength",
    level: "intermediate",
    equipment: ["bar"],
    areas: ["upper"],
    measure: "reps",
    cues: "Start from a dead hang, chin over the bar.",
  },
  {
    key: "chinup",
    name: "Chin up",
    theme: "strength",
    level: "beginner",
    equipment: ["bar"],
    areas: ["upper"],
    measure: "reps",
    cues: "Palms facing you, chest to the bar.",
  },
  {
    key: "dip",
    name: "Parallel bar dip",
    theme: "strength",
    level: "intermediate",
    equipment: ["parallettes"],
    areas: ["upper"],
    measure: "reps",
    cues: "Shoulders down, lean slightly forward.",
  },
  {
    key: "ringdip",
    name: "Ring dip",
    theme: "strength",
    level: "advanced",
    equipment: ["rings"],
    areas: ["upper"],
    measure: "reps",
    cues: "Turn the rings out at the top.",
  },
  {
    key: "pikepushup",
    name: "Pike push up",
    theme: "strength",
    level: "beginner",
    equipment: ["none"],
    areas: ["shoulders"],
    measure: "reps",
    cues: "Hips high, head between the hands.",
  },
  {
    key: "pistol",
    name: "Pistol squat",
    theme: "strength",
    level: "advanced",
    equipment: ["none"],
    areas: ["legs"],
    measure: "reps",
    cues: "Heel down, reach the free leg forward.",
  },
  {
    key: "splitsquat",
    name: "Bulgarian split squat",
    theme: "strength",
    level: "beginner",
    equipment: ["box"],
    areas: ["legs"],
    measure: "reps",
    cues: "Front shin vertical, slow down.",
  },
  {
    key: "nordic",
    name: "Nordic curl",
    theme: "strength",
    level: "advanced",
    equipment: ["none"],
    areas: ["legs"],
    measure: "reps",
    cues: "Hips extended the whole way down.",
  },
  {
    key: "lsit",
    name: "L-sit",
    theme: "skill",
    level: "intermediate",
    equipment: ["parallettes"],
    areas: ["core"],
    measure: "hold",
    cues: "Push the floor away, legs straight.",
  },
  {
    key: "hollow",
    name: "Hollow body hold",
    theme: "strength",
    level: "beginner",
    equipment: ["none"],
    areas: ["core"],
    measure: "hold",
    cues: "Lower back pressed to the floor.",
  },
  {
    key: "archhold",
    name: "Arch hold",
    theme: "strength",
    level: "beginner",
    equipment: ["none"],
    areas: ["spine"],
    measure: "hold",
    cues: "Lift chest and legs, long neck.",
  },
  {
    key: "dragonflag",
    name: "Dragon flag",
    theme: "strength",
    level: "advanced",
    equipment: ["none"],
    areas: ["core"],
    measure: "reps",
    cues: "Lower as one piece from the shoulders.",
  },
  {
    key: "tuckplanche",
    name: "Tuck planche",
    theme: "skill",
    level: "advanced",
    equipment: ["parallettes"],
    areas: ["upper", "core"],
    measure: "hold",
    cues: "Round the back, lean the shoulders forward.",
  },
  {
    key: "planchelean",
    name: "Planche lean",
    theme: "skill",
    level: "intermediate",
    equipment: ["none"],
    areas: ["wrists", "upper"],
    measure: "hold",
    cues: "Shoulders past the hands, arms locked.",
  },
  {
    key: "wallhs",
    name: "Chest-to-wall handstand",
    theme: "handstands",
    level: "beginner",
    equipment: ["none"],
    areas: ["shoulders", "wrists"],
    measure: "hold",
    cues: "Ribs in, push tall through the shoulders.",
  },
  {
    key: "freehs",
    name: "Freestanding handstand",
    theme: "handstands",
    level: "advanced",
    equipment: ["none"],
    areas: ["shoulders", "wrists"],
    measure: "hold",
    cues: "Balance with the fingers.",
  },
  {
    key: "kickup",
    name: "Handstand kick up",
    theme: "handstands",
    level: "intermediate",
    equipment: ["none"],
    areas: ["shoulders"],
    measure: "reps",
    cues: "Small kicks, stack the hips.",
  },
  {
    key: "wristprep",
    name: "Wrist prep circuit",
    theme: "mobility",
    level: "beginner",
    equipment: ["none"],
    areas: ["wrists"],
    measure: "time",
    cues: "Rock gently through each position.",
  },
  {
    key: "jeffcurl",
    name: "Jefferson curl",
    theme: "mobility",
    level: "intermediate",
    equipment: ["kettlebell"],
    areas: ["spine", "hips"],
    measure: "weight_reps",
    cues: "Roll down one vertebra at a time.",
  },
  {
    key: "pancake",
    name: "Pancake stretch",
    theme: "mobility",
    level: "beginner",
    equipment: ["none"],
    areas: ["hips"],
    measure: "time",
    cues: "Hinge from the hips, chest forward.",
  },
  {
    key: "cossack",
    name: "Cossack squat",
    theme: "mobility",
    level: "beginner",
    equipment: ["none"],
    areas: ["hips", "legs"],
    measure: "reps",
    cues: "Heel down on the bent leg.",
  },
  {
    key: "shoulderdislocate",
    name: "Band shoulder dislocate",
    theme: "mobility",
    level: "beginner",
    equipment: ["band"],
    areas: ["shoulders"],
    measure: "reps",
    cues: "Straight arms, slow over the top.",
  },
  {
    key: "bridge",
    name: "Bridge",
    theme: "mobility",
    level: "intermediate",
    equipment: ["none"],
    areas: ["spine", "shoulders"],
    measure: "hold",
    cues: "Push the chest towards the wall behind.",
  },
  {
    key: "kbswing",
    name: "Kettlebell swing",
    theme: "conditioning",
    level: "beginner",
    equipment: ["kettlebell"],
    areas: ["hips", "legs"],
    measure: "weight_reps",
    cues: "Snap the hips, arms just guide the bell.",
  },
  {
    key: "kbclean",
    name: "Kettlebell clean",
    theme: "conditioning",
    level: "intermediate",
    equipment: ["kettlebell"],
    areas: ["hips", "upper"],
    measure: "weight_reps",
    cues: "Keep the bell close, soft catch.",
  },
  {
    key: "kbpress",
    name: "Kettlebell press",
    theme: "strength",
    level: "intermediate",
    equipment: ["kettlebell"],
    areas: ["shoulders"],
    measure: "weight_reps",
    cues: "Squeeze the glutes, press in line.",
  },
  {
    key: "gobletsquat",
    name: "Goblet squat",
    theme: "strength",
    level: "beginner",
    equipment: ["kettlebell"],
    areas: ["legs"],
    measure: "weight_reps",
    cues: "Elbows inside the knees at the bottom.",
  },
  {
    key: "tgu",
    name: "Turkish get-up",
    theme: "conditioning",
    level: "intermediate",
    equipment: ["kettlebell"],
    areas: ["shoulders", "core"],
    measure: "weight_reps",
    cues: "Eyes on the bell the whole way.",
  },
  {
    key: "burpee",
    name: "Burpee",
    theme: "conditioning",
    level: "beginner",
    equipment: ["none"],
    areas: ["legs", "upper"],
    measure: "reps",
    cues: "Chest to the floor, jump to finish.",
  },
  {
    key: "boxjump",
    name: "Box jump",
    theme: "conditioning",
    level: "beginner",
    equipment: ["box"],
    areas: ["legs"],
    measure: "reps",
    cues: "Land softly, step down.",
  },
];

type Rx = readonly [name: string, amount: number, unit?: "sec"];
const MEASURE = new Map<string, Measure>(EXERCISES.map((e) => [e.name, e.measure]));

/** An exercise's sets as data: one a round, reps or seconds (a hold when the bank measures one). */
function prescription([name, amount, unit]: Rx, sets: number) {
  const target =
    unit === "sec"
      ? {
          kind: MEASURE.get(name) === "hold" ? ("hold" as const) : ("time" as const),
          seconds: amount,
        }
      : { kind: "reps" as const, reps: amount };
  return { exercise: name, sets: Array.from({ length: sets }, () => ({ ...target })) };
}
/** An item for everyone. */
const all = (label: string, rx: Rx) => (rounds: number) => ({
  label,
  exercises: [prescription(rx, rounds)],
});
/** An item with levels, its heading shown to members. */
const levels =
  (label: string, heading: string, list: readonly [number, Rx][]) => (rounds: number) => ({
    label,
    levels: list.map(([level, rx]) => ({ level, exercises: [prescription(rx, rounds)] })),
    notes: [{ text: heading, members: true }],
  });
const block = (label: string, rounds: number, items: ((rounds: number) => unknown)[]) => ({
  label,
  rounds,
  items: items.map((item) => item(rounds)),
});

/** The class program, as data (ADR 0448, amended 2026-12-09: programs are data, not text). */
const CLASS_PROGRAM = {
  title: "Bodyweight Strength, this block",
  kind: "class" as const,
  guidance: "Reps are a guide; pick the level that leaves two good reps in reserve.",
  weeks: [
    {
      sessions: [
        {
          name: "Push and pull",
          warmup: {
            text: "Wrists and shoulders",
            exercises: [
              prescription(["Wrist prep circuit", 60, "sec"], 1),
              prescription(["Band shoulder dislocate", 10], 1),
            ],
          },
          blocks: [
            block("A", 4, [
              levels("A1", "Push", [
                [1, ["Push up", 8]],
                [3, ["Parallel bar dip", 6]],
                [5, ["Ring dip", 5]],
              ]),
              levels("A2", "Pull", [
                [1, ["Ring row", 8]],
                [3, ["Chin up", 5]],
                [5, ["Pull up", 6]],
              ]),
            ]),
            block("B", 3, [
              all("B1", ["Hollow body hold", 30, "sec"]),
              all("B2", ["Arch hold", 30, "sec"]),
            ]),
          ],
        },
        {
          name: "Legs",
          blocks: [
            block("A", 4, [
              levels("A1", "Legs", [
                [1, ["Bulgarian split squat", 8]],
                [3, ["Cossack squat", 8]],
                [5, ["Pistol squat", 4]],
              ]),
              all("A2", ["Pike push up", 8]),
            ]),
            block("B", 3, [all("B1", ["L-sit", 15, "sec"]), all("B2", ["Nordic curl", 4])]),
          ],
        },
        {
          name: "Skills",
          blocks: [
            block("A", 5, [all("A1", ["Planche lean", 15, "sec"]), all("A2", ["Chin up", 6])]),
            block("B", 3, [all("B1", ["Dragon flag", 4]), all("B2", ["Bridge", 30, "sec"])]),
          ],
        },
      ],
    },
  ],
};

/** Two sessions a week, each one block of two items. */
const twice = (
  first: { name: string; day: number; rounds: number; a1: Rx; a2: Rx },
  second: { name: string; day: number; rounds: number; a1: Rx; a2: Rx },
  label?: string,
) => ({
  ...(label ? { label } : {}),
  sessions: [first, second].map((s) => ({
    name: s.name,
    day: s.day,
    blocks: [block("A", s.rounds, [all("A1", s.a1), all("A2", s.a2)])],
  })),
});

const CLIENT_PROGRAMS = [
  {
    key: "handstand",
    program: {
      title: "Handstand foundations",
      kind: "client" as const,
      guidance: "Short, frequent sessions. Stop when the line breaks.",
      weeks: [
        {
          sessions: [
            {
              name: "Tuesday",
              day: 2,
              warmup: {
                text: "Wrists",
                exercises: [prescription(["Wrist prep circuit", 90, "sec"], 1)],
              },
              blocks: [
                block("A", 5, [
                  all("A1", ["Chest-to-wall handstand", 30, "sec"]),
                  all("A2", ["Hollow body hold", 30, "sec"]),
                ]),
              ],
            },
            {
              name: "Saturday",
              day: 6,
              blocks: [
                block("A", 6, [
                  all("A1", ["Handstand kick up", 5]),
                  all("A2", ["Pike push up", 8]),
                ]),
              ],
            },
          ],
        },
        twice(
          {
            name: "Tuesday",
            day: 2,
            rounds: 5,
            a1: ["Chest-to-wall handstand", 40, "sec"],
            a2: ["Planche lean", 15, "sec"],
          },
          {
            name: "Saturday",
            day: 6,
            rounds: 6,
            a1: ["Handstand kick up", 6],
            a2: ["Pike push up", 10],
          },
        ),
      ],
    },
  },
  {
    key: "strength",
    program: {
      title: "First pull up",
      kind: "client" as const,
      guidance: "Twice a week, at least two days apart.",
      weeks: [
        twice(
          { name: "Monday", day: 1, rounds: 4, a1: ["Ring row", 10], a2: ["Chin up", 3] },
          {
            name: "Thursday",
            day: 4,
            rounds: 4,
            a1: ["Ring row", 10],
            a2: ["Hollow body hold", 30, "sec"],
          },
        ),
        twice(
          { name: "Monday", day: 1, rounds: 4, a1: ["Chin up", 4], a2: ["Arch hold", 30, "sec"] },
          {
            name: "Thursday",
            day: 4,
            rounds: 4,
            a1: ["Pull up", 2],
            a2: ["Hollow body hold", 40, "sec"],
          },
        ),
      ],
    },
  },
  {
    key: "mobility",
    program: {
      title: "Hips and spine",
      kind: "client" as const,
      guidance: "Slow and controlled; breathe into each position.",
      weeks: [
        twice(
          {
            name: "Wednesday",
            day: 3,
            rounds: 3,
            a1: ["Cossack squat", 8],
            a2: ["Pancake stretch", 60, "sec"],
          },
          {
            name: "Sunday",
            day: 7,
            rounds: 3,
            a1: ["Jefferson curl", 8],
            a2: ["Bridge", 30, "sec"],
          },
        ),
      ],
    },
  },
] as const;

/** The gym's tests, and how a member's results in one go: where they begin, and what each adds. */
const TESTS = [
  {
    key: "row",
    values: { name: "2 km row", measure: "time", better: "lower", againEvery: 12 },
    from: [480, 580],
    step: [-14, -4],
  },
  {
    key: "pullups",
    values: { name: "Max pull ups", measure: "reps", better: "higher", againEvery: 8 },
    from: [2, 9],
    step: [0, 2],
  },
  {
    key: "deadlift",
    values: { name: "Heaviest deadlift", measure: "weight", better: "higher", againEvery: 12 },
    from: [28, 44],
    step: [1, 3],
    // The gym's plates make steps of 2.5 kg.
    unit: 2.5,
  },
] as const;

const doc = (text: string) => ({
  blocks: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

export function trainingSteps(o: DemoOptions, r: Random, list: Member[]): DemoStep[] {
  const at = (days: number, time = "09:00") =>
    localInstant(addDays(o.anchor, days), time, o.timeZone);
  const steps: DemoStep[] = [
    ...imports(
      "programs.exercise",
      EXERCISES.map((e) => ({
        key: `exercise:${e.key}`,
        values: {
          name: e.name,
          theme: e.theme,
          level: e.level,
          equipment: e.equipment,
          joints: e.areas,
          measure: e.measure,
          cues: e.cues,
        },
      })),
      { at: at(-70) },
    ),
  ];
  // The class program and client programs, saved as data and published.
  const programs = [
    { key: "class", program: CLASS_PROGRAM },
    ...CLIENT_PROGRAMS.map((p) => ({ key: p.key, program: p.program })),
  ];
  for (const p of programs) {
    steps.push({
      key: `program:${p.key}`,
      op: "x.programs.programSave",
      input: { program: p.program, key: `demo-${p.key}` },
      at: at(-60),
      makes: { object: "programs.program", idField: "programId" },
    });
    steps.push({
      key: `publish:${p.key}`,
      op: "record.publish",
      input: { object: "programs.program", id: ref(`program:${p.key}`), note: "First version" },
      at: at(-59),
    });
  }
  // The class program on Bodyweight Strength from the Monday four weeks back (a class program
  // starts on a Monday, the first day of its first week).
  const fourWeeksBack = addDays(o.anchor, -28);
  const classStart = addDays(fourWeeksBack, -weekday(fourWeeksBack));
  steps.push({
    key: "assign:class",
    op: "x.programs.assign",
    input: {
      programId: ref("program:class"),
      classTypeId: ref("classtype:strength"),
      startDate: classStart,
    },
    at: at(-35),
    makes: { object: "programs.assignment", idField: "assignmentId" },
  });
  // Client programs to a dozen regulars, two weeks long each: half began this week, half last week,
  // so everyone's is under way when they open the app.
  const clients = list.filter((m) => m.habit === "regular").slice(0, 12);
  for (const [i, m] of clients.entries()) {
    const program = CLIENT_PROGRAMS[i % CLIENT_PROGRAMS.length];
    if (!program) continue;
    // From a Monday, the day its first session is named for.
    const start = -weekday(o.anchor) - (i % 2 === 0 ? 7 : 0);
    steps.push({
      key: `assign:${m.n}`,
      op: "x.programs.assign",
      input: {
        programId: ref(`program:${program.key}`),
        personId: ref(m.key),
        startDate: addDays(o.anchor, start),
      },
      at: at(start - 1),
      makes: { object: "programs.assignment", idField: "assignmentId" },
      together: "clients",
    });
  }
  // The gym's tests, and three rounds of them for the same regulars: the last a few weeks back.
  steps.push(
    ...imports(
      "programs.test",
      TESTS.map((t) => ({ key: `test:${t.key}`, values: t.values })),
      { at: at(-190) },
    ),
  );
  for (const [i, m] of clients.entries()) {
    const test = TESTS[i % TESTS.length];
    if (!test) continue;
    let value = r.int(test.from[0], test.from[1]);
    const last = -r.int(12, 40);
    for (const [n, days] of [last - 140, last - 70, last].entries()) {
      steps.push({
        key: `result:${m.n}:${n + 1}`,
        op: "x.programs.resultSave",
        input: {
          testId: ref(`test:${test.key}`),
          personId: ref(m.key),
          date: addDays(o.anchor, days),
          value: value * ("unit" in test ? test.unit : 1),
        },
        makes: { object: "programs.result", idField: "id" },
        together: "results",
      });
      value += r.int(test.step[0], test.step[1]);
    }
  }
  steps.push(...updateSteps(clients));
  return steps;
}

/**
 * Weekly updates (stage 176), turned on, and asked of three clients whoever loads the demo coaches:
 * two each week and one a short one every day. Nobody has answered: only a member can send one.
 * The setting stays when the demo is cleared, as the door's do.
 */
function updateSteps(clients: readonly Member[]): DemoStep[] {
  const steps: DemoStep[] = [
    {
      key: "updates:on",
      op: "extensionSettings.update",
      input: { extension: "programs", values: { updates: true } },
    },
  ];
  const training = {
    id: "training",
    kind: "rating",
    words: "How did training go?",
    low: "Tough",
    high: "Great",
  };
  const sleep = {
    id: "sleep",
    kind: "rating",
    words: "How did you sleep?",
    low: "Badly",
    high: "Well",
  };
  const weekly = {
    every: "week",
    day: "sun",
    hour: 18,
    questions: [
      training,
      sleep,
      { id: "sore", kind: "words", words: "Anything sore?" },
      { id: "need", kind: "words", words: "What do you need from me?" },
    ],
  };
  const daily = {
    every: "day",
    day: "sun",
    hour: 20,
    questions: [
      sleep,
      { id: "hours", kind: "number", words: "How many hours did you sleep?", unit: "hours" },
    ],
  };
  for (const [i, m] of clients.slice(0, 3).entries()) {
    steps.push({
      key: `coach:${m.n}`,
      op: "record.update",
      input: { object: "programs.assignment", id: ref(`assign:${m.n}`), values: { coach: me } },
    });
    steps.push({
      key: `update:${m.n}`,
      op: "x.programs.updateSave",
      input: { personId: ref(m.key), ...(i === 2 ? daily : weekly) },
      makes: { object: "programs.update" },
    });
  }
  return steps;
}

/** The courses: a beginners' course given to members, and a handstand course on sale. */
export function courseSteps(o: DemoOptions, list: Member[]): DemoStep[] {
  const at = (days: number) => localInstant(addDays(o.anchor, days), "10:00", o.timeZone);
  const lesson = (key: string, title: string, body: string, minutes: number) => ({
    kind: "text",
    key,
    title,
    duration: minutes,
    body: doc(body),
  });
  const courses = [
    {
      key: "basics",
      title: "Movement basics",
      summary: "Four weeks to learn the positions every class builds on.",
      price: 120,
      level: 1,
      sections: [
        {
          key: "week-1",
          title: "Week 1: wrists and shoulders",
          lessons: [
            lesson("wrists", "Wrist prep", "Rock through each position for ten breaths.", 10),
            lesson("hollow", "The hollow position", "Ribs in, lower back down, legs long.", 12),
          ],
        },
        {
          key: "week-2",
          title: "Week 2: pushing",
          lessons: [lesson("pushup", "The push up", "One straight line from heels to head.", 15)],
        },
        {
          key: "week-3",
          title: "Week 3: pulling",
          lessons: [lesson("rows", "Ring rows", "Squeeze the shoulder blades at the top.", 15)],
        },
      ],
    },
    {
      key: "handstands",
      title: "Handstands from zero",
      summary: "From the wall to your first free balance.",
      price: 180,
      level: 2,
      sections: [
        {
          key: "wall",
          title: "At the wall",
          lessons: [
            lesson("chest", "Chest to the wall", "Walk up, stack the hips, push tall.", 12),
            lesson("shapes", "Shapes", "Straight, tuck and straddle against the wall.", 14),
          ],
        },
        {
          key: "kick",
          title: "Kicking up",
          lessons: [lesson("kicks", "Small kicks", "Kick just enough to stack the hips.", 12)],
        },
      ],
    },
  ];
  const steps: DemoStep[] = [
    ...imports("courses.theme", [
      {
        key: "theme:foundations",
        values: { name: "Foundations", order: 1, summary: "Where everyone starts" },
      },
      {
        key: "theme:skills",
        values: { name: "Skills", order: 2, summary: "Handstands, levers and more" },
      },
    ]),
    ...imports(
      "courses.course",
      courses.map((c) => ({
        key: `course:${c.key}`,
        values: {
          title: c.title,
          theme: ref(c.key === "basics" ? "theme:foundations" : "theme:skills"),
          level: c.level,
          summary: c.summary,
          description: doc(c.summary),
          price: c.price,
          outline: { sections: c.sections },
        },
      })),
      { at: at(-45) },
    ),
  ];
  for (const c of courses) {
    steps.push({
      key: `publish:course:${c.key}`,
      op: "record.publish",
      input: { object: "courses.course", id: ref(`course:${c.key}`), note: "Launched" },
      at: at(-44),
    });
  }
  steps.push(
    ...imports("courses.bundle", [
      {
        key: "bundle:both",
        values: {
          title: "Basics and handstands",
          summary: "Both courses, for less.",
          description: doc("Both courses, for less."),
          price: 260,
        },
      },
    ]),
  );
  // Members new this term are given the basics course.
  const newcomers = list.filter((m) => m.joined < 60 && m.holding !== null).slice(0, 14);
  for (const m of newcomers) {
    steps.push({
      key: `enrol:${m.n}`,
      op: "x.courses.enrol",
      input: {
        personId: ref(m.key),
        courseId: ref("course:basics"),
        reason: "Included with joining",
      },
      at: at(-Math.min(m.joined, 40)),
      makes: { object: "courses.enrolment", idField: "enrolmentId" },
      tolerate: ["refused"],
      together: "enrolments",
    });
  }
  return steps;
}
