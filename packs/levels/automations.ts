// What happens by itself (stage 147): a class attended can tick a skill or move someone up, and
// each morning those whose time at a level is up move. Only sets that say so ("By itself", "Done
// by itself after 3 classes") are touched. Nobody is told anything here.
import { type AutomationContext, defineAutomation } from "@composable-os/sdk";
import { afterOneToOne, settle } from "./change.ts";
import {
  APPOINTMENT,
  BOOKING,
  CLASS,
  DONE,
  LEVEL,
  recordsOf,
  SET,
  SKILL,
  STANDING,
  setsOf,
  todayOf,
} from "./read.ts";
import { byPerson, type Day, type LevelSet, nextOf, type Records } from "./rules.ts";

const OWN = [SET, LEVEL, SKILL, STANDING, DONE];
const MADE = [
  { object: STANDING, action: "create" as const, count: 1 },
  { object: DONE, action: "create" as const, count: 1 },
  { object: DONE, action: "update" as const, count: 1 },
];

export const afterAClass = defineAutomation({
  label: "Skills and levels after a class",
  description:
    "When a {term:customer} is marked as attended, ticks a skill set to be done by itself after a number of " +
    "classes, and moves them up to a level that moves people by itself once everything it takes " +
    "is done. Does nothing for the levels and skills a person decides.",
  trigger: { type: "fieldChanged", object: BOOKING, field: "state", to: "attended" },
  steps: [
    {
      name: "settle",
      label: "Tick skills and move them up",
      reads: [...OWN, BOOKING, CLASS],
      calls: ["settings.timezone"],
      writes: MADE,
    },
  ],
  async run(event, step, ctx) {
    const personId = event.record?.data?.person;
    if (typeof personId !== "string") return { skipped: "no person" };
    return step.do("settle", () => settle(ctx, personId));
  },
});

export const afterAOneToOne = defineAutomation({
  label: "Skills after a one to one",
  description:
    "When a {term:customer} came to a one to one that a skill is done by itself after (a first " +
    "assessment), ticks that skill. Does nothing for the skills a person ticks.",
  trigger: { type: "fieldChanged", object: APPOINTMENT, field: "state", to: "attended" },
  steps: [
    {
      name: "tick",
      label: "Tick the skill",
      reads: [SET, LEVEL, SKILL, DONE, APPOINTMENT],
      calls: ["settings.timezone"],
      writes: [
        { object: DONE, action: "create", count: 10 },
        { object: DONE, action: "update", count: 10 },
      ],
    },
  ],
  async run(event, step, ctx) {
    const { person, service } = event.record?.data ?? {};
    if (typeof person !== "string" || typeof service !== "string") return { skipped: "nobody" };
    return step.do("tick", () => afterOneToOne(ctx, person, service));
  },
});

/** Whether anything in the set is counted from classes. */
const countsClasses = (set: LevelSet) =>
  set.levels.some((level) => level.classesNeeded) || set.skills.some((skill) => skill.autoClasses);

/**
 * Whether this person may move up this morning: it moves people by itself, their time is up, and
 * no skill is waiting for a person to tick it. Their classes are counted only then.
 */
function due(set: LevelSet, theirs: Records, personId: string, today: Day) {
  const next = nextOf(set, theirs, personId, today);
  const byItself = (id: string) => set.skills.some((skill) => skill.id === id && skill.autoClasses);
  return (
    next?.movedBy === "itself" &&
    next.time?.met !== false &&
    next.skills.every((skill) => skill.done || byItself(skill.id))
  );
}

/** Moves up everyone in these sets whose time is up and who has done the rest. */
async function moveOnTime(ctx: AutomationContext, only: (set: LevelSet) => boolean) {
  const timed = (await setsOf(ctx)).filter(
    (set) => only(set) && set.levels.some((level) => level.movedBy === "itself" && level.timeCount),
  );
  if (!timed.length) return { moved: 0 };
  const today = await todayOf(ctx);
  let moved = 0;
  for (const set of timed) {
    const records = await recordsOf(ctx, "record.list", { sets: [set.id] });
    for (const [personId, theirs] of byPerson({ ...records, marks: null })) {
      if (!due(set, theirs, personId, today)) continue;
      moved += (await settle(ctx, personId, [set])).moved;
    }
  }
  return { moved };
}

const MANY = MADE.map((write) => ({ ...write, count: 2000 }));

export const everyMorning = defineAutomation({
  label: "Levels after enough time",
  description:
    "Every morning, moves up each person whose time at a level is up, on the levels that move " +
    "people by themselves, once everything else the level takes is done.",
  trigger: { type: "schedule", cron: "0 5 * * *" },
  steps: [
    {
      name: "settle",
      label: "Move up those whose time is up",
      reads: OWN,
      calls: ["settings.timezone"],
      writes: MANY,
    },
  ],
  async run(_event, step, ctx) {
    return step.do("settle", () => moveOnTime(ctx, (set) => !countsClasses(set)));
  },
});

export const everyMorningWithClasses = defineAutomation({
  label: "Levels after enough time and classes",
  description:
    "Every morning, moves up each person whose time at a level is up and who has attended the " +
    "classes it takes, on the levels that move people by themselves.",
  trigger: { type: "schedule", cron: "15 5 * * *" },
  steps: [
    {
      name: "settle",
      label: "Move up those whose time is up",
      reads: [...OWN, BOOKING, CLASS],
      calls: ["settings.timezone"],
      writes: MANY,
    },
  ],
  async run(_event, step, ctx) {
    return step.do("settle", () => moveOnTime(ctx, countsClasses));
  },
});
