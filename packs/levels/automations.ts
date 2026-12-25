// What happens by itself (stage 147): a class attended can tick a skill or move someone up, and
// each morning those whose time at a level is up move. Only sets that say so ("By itself", "Done
// by itself after 3 classes") are touched. Nobody is told anything here.
import { type AutomationContext, defineAutomation } from "@composable-os/sdk";
import { settle } from "./change.ts";
import {
  BOOKING,
  CLASS,
  DONE,
  LEVEL,
  recordsOf,
  SET,
  SKILL,
  STANDING,
  setsOf,
} from "./read.ts";
import type { LevelSet } from "./rules.ts";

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

/** Whether anything in the set is counted from classes. */
const countsClasses = (set: LevelSet) =>
  set.levels.some((level) => level.classesNeeded) || set.skills.some((skill) => skill.autoClasses);

/** Moves up everyone in these sets whose time is up and who has done the rest. */
async function moveOnTime(ctx: AutomationContext, only: (set: LevelSet) => boolean) {
  const timed = (await setsOf(ctx)).filter(
    (set) =>
      only(set) && set.levels.some((level) => level.movedBy === "itself" && level.timeCount),
  );
  let moved = 0;
  for (const set of timed) {
    const { standings } = await recordsOf(ctx, "record.list", { sets: [set.id] });
    for (const personId of new Set(standings.map((s) => s.personId))) {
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
