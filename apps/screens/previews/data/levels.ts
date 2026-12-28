// Dummy levels for the Levels pack's pictures: a children's class working through its belts, and an
// induction. Every answer is one the host could give for the same people.
import type { GradingPerson, LevelsOperations } from "@composable-os/pack-levels/client";
import { TEMPLATES } from "@composable-os/pack-levels/client";
import { at } from "../../src/fake.ts";

type Out<N extends keyof LevelsOperations> = LevelsOperations[N]["output"];
type Set = Out<"x.levels.sets">["sets"][number];
type PersonSet = Out<"x.levels.person">["sets"][number];

const SKILLS: Record<string, string[]> = {
  "Yellow belt": ["Backward roll", "Side fall", "Three strikes"],
  "Orange belt": ["Hip throw", "Guard pass", "Break fall", "First form"],
  "Green belt": ["Shoulder throw", "Sweep", "Second form"],
  "Blue belt": ["Two-minute round", "Third form"],
  "Black belt": ["All the forms", "Teach a class"],
};
const skill = (name: string) => ({
  id: name,
  name,
  video: null,
  runsOutAfter: null,
  auto: null,
  afterOneToOne: false,
  from: null,
});

export const juniors: Set = {
  id: "set_juniors",
  name: "Juniors",
  kind: "levels",
  style: "belt",
  parentsSee: true,
  inviteWhen: "staff",
  certificate: true,
  classTypes: ["ct_juniors"],
  skill: null,
  levels: (TEMPLATES[0]?.levels ?? []).map((level, order) => ({
    id: level.name,
    ...level,
    stripes: 0,
    movedBy: order ? "grading" : "coach",
    classesNeeded: order ? 15 : null,
    classTypes: [],
    time: null,
    skills: (SKILLS[level.name] ?? []).map(skill),
  })),
};
const swim: Set = {
  ...juniors,
  id: "set_swim",
  name: "Swim school",
  style: "mark",
  classTypes: [],
  levels: (TEMPLATES[1]?.levels ?? []).map((level) => ({
    id: level.name,
    ...level,
    stripes: 0,
    movedBy: "coach",
    classesNeeded: null,
    classTypes: [],
    time: null,
    skills: [],
  })),
};
const induction: Set = {
  ...juniors,
  id: "set_induction",
  name: "Induction",
  kind: "skill",
  style: "mark",
  classTypes: [],
  levels: [],
  skill: { ...skill("Induction"), runsOutAfter: 12 },
};

export const sets: Out<"x.levels.sets"> = {
  sets: [juniors, swim, induction],
  classTypes: [
    { id: "ct_juniors", name: "Juniors" },
    { id: "ct_strength", name: "Strength" },
    { id: "ct_open", name: "Open gym" },
  ],
  oneToOnes: [{ id: "svc_induction", name: "Induction" }],
};

const look = (name: string) => {
  const level = juniors.levels.find((l) => l.name === name);
  if (!level) throw new Error(`no ${name}`);
  return { id: level.id, name: level.name, color: level.color, stripes: level.stripes };
};
const row = (
  name: string,
  next: string | null,
  attended: number,
  skillsDone: number,
  since = "2025-10-24",
  invited = false,
) => {
  const skillsNeeded = next ? (SKILLS[next]?.length ?? 0) : 0;
  return {
    person: { id: name, name },
    invited,
    since,
    next: next
      ? {
          name: next,
          classes: { attended, needed: 15 },
          skillsDone,
          skillsNeeded,
          timeOn: null,
          ready: attended >= 15 && skillsDone === skillsNeeded,
        }
      : null,
  };
};
const groups: Out<"x.levels.people">["groups"] = [
  { level: look("Green belt"), people: [row("Noah Sato", "Blue belt", 12, 1)] },
  { level: look("Orange belt"), people: [row("Zara Grant", "Green belt", 8, 2)] },
  {
    level: look("Yellow belt"),
    people: [
      row("Leo Nair", "Orange belt", 15, 4, "2025-10-24", true),
      row("Mia Ellis", "Orange belt", 14, 3),
    ],
  },
  { level: look("White belt"), people: [row("Ava Nair", "Yellow belt", 9, 1)] },
];

export const people: Out<"x.levels.people"> = { groups, skill: [] };
export const classLevels: Out<"x.levels.classLevels"> = {
  class: {
    id: "cls_1",
    title: "Juniors",
    startsAt: at("16:00"),
    timeZone: "Europe/London",
    booked: 5,
  },
  sets: [{ id: juniors.id, name: juniors.name, style: "belt", groups }],
};

const line = (name: string, doneOn: string | null) => ({
  id: name,
  name,
  video: name === "Hip throw" ? "https://example.com/hip-throw" : null,
  done: doneOn !== null,
  doneId: doneOn ? `done_${name}` : null,
  doneOn,
  runsOut: null,
});
const inJuniors = (level: string, next: string, attended: number, done: number): PersonSet => ({
  setId: juniors.id,
  set: juniors.name,
  kind: "levels",
  style: "belt",
  level: { ...look(level), standingId: `standing_${level}`, since: "2025-10-24" },
  next: {
    ...look(next),
    movedBy: "grading",
    classes: { attended, needed: 15 },
    time: null,
    skills: (SKILLS[next] ?? []).map((name, i) =>
      line(name, i < done ? `2026-02-${10 + i * 4}` : null),
    ),
    ready: false,
  },
  skill: null,
  levels: juniors.levels.map((l) => look(l.name)),
  history: juniors.levels
    .slice(0, juniors.levels.findIndex((l) => l.name === level) + 1)
    .map((l, i) => ({
      ...look(l.name),
      standingId: `standing_${l.name}`,
      on: i ? "2025-10-24" : "2025-03-08",
      passed: i > 0,
      elsewhere: false,
      by: "Rosa Delgado",
      certificate: true,
    }))
    .reverse(),
  lastGrading:
    level === "White belt"
      ? null
      : { passed: true, level, on: "2025-10-24", by: "Rosa Delgado", note: "Lovely stances." },
});
const hadInduction: PersonSet = {
  setId: induction.id,
  set: induction.name,
  kind: "skill",
  style: "mark",
  level: null,
  next: null,
  skill: { ...line("Induction", "2025-09-02"), runsOut: "2026-09-02" },
  levels: [],
  history: [],
  lastGrading: null,
};

export const mia: Out<"x.levels.person"> = {
  person: { id: "Mia Ellis", name: "Mia Ellis" },
  sets: [inJuniors("Yellow belt", "Orange belt", 14, 3), hadInduction],
};

const mine = ({ levels: _levels, ...set }: PersonSet) => set;
export const family: Out<"x.levels.mine"> = {
  people: [
    { personId: "priya", name: "Priya Nair", self: true, sets: [mine(hadInduction)] },
    {
      personId: "leo",
      name: "Leo",
      self: false,
      sets: [mine(inJuniors("Yellow belt", "Orange belt", 14, 3))],
    },
    {
      personId: "ava",
      name: "Ava",
      self: false,
      sets: [mine(inJuniors("White belt", "Yellow belt", 9, 1))],
    },
  ],
};

// A grading day on the Saturday after next: Leo is invited and booked, Zara is ready, Mia nearly.
const gradingAt = at("10:00", "2026-03-14");
const upFor = (
  name: string,
  from: string,
  to: string,
  attended: number,
  done: number,
): GradingPerson => {
  const { next } = row(name, to, attended, done);
  return {
    person: { id: name, name },
    level: look(to),
    now: look(from),
    next,
    ready: next?.ready ?? false,
    nearly: !next?.ready,
    away: false,
    invitation: null,
    ticket: "none",
    result: null,
  };
};
const invited = (declined = false) => ({ id: "inv_1", declined });
export const gradingDay: Out<"x.levels.grading"> = {
  event: {
    id: "evt_grading",
    name: "Grading",
    startsAt: gradingAt,
    timeZone: "Europe/London",
    day: "coming",
    takesPeople: true,
  },
  grading: {
    id: "grd_1",
    set: {
      id: juniors.id,
      name: juniors.name,
      style: "belt",
      levels: juniors.levels.map((l) => look(l.name)),
    },
    levelIds: [],
    open: false,
    invitesItself: false,
  },
  sets: [
    {
      id: juniors.id,
      name: juniors.name,
      style: "belt",
      levels: juniors.levels.map((l) => look(l.name)),
    },
  ],
  people: [
    {
      ...upFor("Leo Nair", "Yellow belt", "Orange belt", 15, 4),
      invitation: invited(),
      ticket: "booked",
    },
    { ...upFor("Noah Sato", "Green belt", "Blue belt", 15, 2), invitation: invited() },
    upFor("Zara Grant", "Orange belt", "Green belt", 15, 3),
    upFor("Mia Ellis", "Yellow belt", "Orange belt", 14, 3),
  ],
};
export const onTheDay: Out<"x.levels.grading"> = {
  ...gradingDay,
  event: { ...(gradingDay.event as NonNullable<typeof gradingDay.event>), day: "today" },
  people: [
    {
      ...upFor("Leo Nair", "Yellow belt", "Orange belt", 15, 4),
      invitation: invited(),
      ticket: "here",
      result: {
        id: "res_1",
        passed: true,
        note: "Lovely stances.",
        shared: true,
        certificate: "standing_Orange belt",
      },
    },
    {
      ...upFor("Noah Sato", "Green belt", "Blue belt", 15, 2),
      invitation: invited(),
      ticket: "here",
    },
    {
      ...upFor("Zara Grant", "Orange belt", "Green belt", 15, 3),
      invitation: invited(),
      ticket: "booked",
    },
  ],
};

export const nextGradings: Out<"x.levels.nextGradings"> = {
  gradings: [
    {
      id: "grd_1",
      eventId: "evt_grading",
      setId: juniors.id,
      name: "Grading",
      startsAt: gradingAt,
      timeZone: "Europe/London",
      levelIds: juniors.levels.map((l) => l.id),
      invited: false,
    },
  ],
};
export const invitations: Out<"x.levels.myGradings"> = {
  invitations: [
    {
      id: "inv_1",
      personId: "leo",
      name: "Leo",
      self: false,
      level: look("Orange belt"),
      style: "belt",
      event: {
        id: "evt_grading",
        name: "Grading",
        startsAt: gradingAt,
        timeZone: "Europe/London",
        venue: "Studio",
      },
      booked: false,
      declined: false,
    },
  ],
};
export const opens: Out<"x.levels.nextClasses"> = {
  opens: [
    { personId: "leo", levelId: "Yellow belt", classes: [{ id: "ct_two", name: "Juniors 2" }] },
  ],
};
export const certificate: Out<"record.certificate"> = {
  filename: "certificate.pdf",
  pdf: true,
  logo: null,
  certificate: {
    business: "Kestrel Lane Gym",
    name: "Leo Nair",
    says: "has passed the grading for",
    what: "Yellow belt",
    on: "Fri 24 Oct 2025",
    by: "Rosa Delgado",
    colour: "#ffd43b",
  },
};
