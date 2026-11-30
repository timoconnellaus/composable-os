// Programs and courses: an exercise bank of real exercises with themes, levels and equipment; a
// class program and client programs, written in the shorthand coaches type and published;
// assigned weeks ago, with sessions done and sets logged on their days; and two courses, one a
// beginners' course given to members.
import { imports } from "../build.ts";
import type { Random } from "../random.ts";
import { addDays, localInstant } from "../time.ts";
import type { DemoOptions, DemoStep } from "../types.ts";
import { ref } from "../types.ts";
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

const CLASS_PROGRAM = `Title: Bodyweight Strength, this block
Kind: class
Guidance: Reps are a guide; pick the level that leaves two good reps in reserve.

Session: Monday
Warm-up: Wrists and shoulders
- Wrist prep circuit x 60 sec
- Band shoulder dislocate x 10
Block A: 4 rounds
A1: Push
  1: Push up x 8
  3: Parallel bar dip x 6
  5: Ring dip x 5
A2: Pull
  1: Ring row x 8
  3: Chin up x 5
  5: Pull up x 6
Block B: 3 rounds
B1: Hollow body hold x 30 sec
B2: Arch hold x 30 sec

Session: Wednesday
Block A: 4 rounds
A1: Legs
  1: Bulgarian split squat x 8
  3: Cossack squat x 8
  5: Pistol squat x 4
A2: Pike push up x 8
Block B: 3 rounds
B1: L-sit x 15 sec
B2: Nordic curl x 4

Session: Friday
Block A: 5 rounds
A1: Planche lean x 15 sec
A2: Chin up x 6
Block B: 3 rounds
B1: Dragon flag x 4
B2: Bridge x 30 sec
`;

const CLIENT_PROGRAMS = [
  {
    key: "handstand",
    title: "Handstand foundations",
    text: `Title: Handstand foundations
Kind: client
Guidance: Short, frequent sessions. Stop when the line breaks.

Week: 1
Session: Tuesday
Warm-up: Wrists
- Wrist prep circuit x 90 sec
Block A: 5 rounds
A1: Chest-to-wall handstand x 30 sec
A2: Hollow body hold x 30 sec
Session: Saturday
Block A: 6 rounds
A1: Handstand kick up x 5
A2: Pike push up x 8

Week: 2
Session: Tuesday
Block A: 5 rounds
A1: Chest-to-wall handstand x 40 sec
A2: Planche lean x 15 sec
Session: Saturday
Block A: 6 rounds
A1: Handstand kick up x 6
A2: Pike push up x 10
`,
  },
  {
    key: "strength",
    title: "First pull up",
    text: `Title: First pull up
Kind: client
Guidance: Twice a week, at least two days apart.

Week: 1
Session: Monday
Block A: 4 rounds
A1: Ring row x 10
A2: Chin up x 3
Session: Thursday
Block A: 4 rounds
A1: Ring row x 10
A2: Hollow body hold x 30 sec

Week: 2
Session: Monday
Block A: 4 rounds
A1: Chin up x 4
A2: Arch hold x 30 sec
Session: Thursday
Block A: 4 rounds
A1: Pull up x 2
A2: Hollow body hold x 40 sec
`,
  },
  {
    key: "mobility",
    title: "Hips and spine",
    text: `Title: Hips and spine
Kind: client
Guidance: Slow and controlled; breathe into each position.

Week: 1
Session: Wednesday
Block A: 3 rounds
A1: Cossack squat x 8
A2: Pancake stretch x 60 sec
Session: Sunday
Block A: 3 rounds
A1: Jefferson curl x 8
A2: Bridge x 30 sec
`,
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
          bodyAreas: e.areas,
          measure: e.measure,
          cues: e.cues,
        },
      })),
      { at: at(-70) },
    ),
  ];
  // The class program and client programs, written in shorthand and published.
  const programs = [
    {
      key: "class",
      title: "Bodyweight Strength, this block",
      text: CLASS_PROGRAM,
      kind: "class" as const,
    },
    ...CLIENT_PROGRAMS.map((p) => ({
      key: p.key,
      title: p.title,
      text: p.text,
      kind: "client" as const,
    })),
  ];
  for (const p of programs) {
    steps.push({
      key: `program:${p.key}`,
      op: "x.programs.importText",
      input: { text: p.text, kind: p.kind, key: `demo-${p.key}` },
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
  // The class program on Bodyweight Strength from four weeks back.
  steps.push({
    key: "assign:class",
    op: "x.programs.assign",
    input: {
      programId: ref("program:class"),
      classTypeId: ref("classtype:strength"),
      startDate: addDays(o.anchor, -28),
    },
    at: at(-29),
    makes: { object: "programs.assignment", idField: "assignmentId" },
  });
  // Client programs to a dozen regulars, started two to four weeks ago.
  const clients = list.filter((m) => m.habit === "regular").slice(0, 12);
  for (const [i, m] of clients.entries()) {
    const program = CLIENT_PROGRAMS[i % CLIENT_PROGRAMS.length];
    if (!program) continue;
    const start = -r.int(10, 24);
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
    });
  }
  return steps;
}
