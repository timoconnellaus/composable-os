// The Levels pack's headless entry (stage 147; ADR 0418): functions and hooks over the typed
// client, no markup. The blocks, web and native, render what it returns. It holds no rules: what a
// level takes, who is ready and which child a parent sees are the host's answers.
import {
  type ClientHolding,
  formatDay,
  type PackClient,
  packHooks,
  type UseMutation,
  type UseQuery,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import { t } from "../messages/en.ts";
import type {
  classLevels,
  find,
  InSet,
  mine,
  move,
  PersonRow,
  people,
  person,
  putBack,
  remove,
  save,
  sets,
  tickSkill,
  undoMove,
  untick,
} from "../tools.ts";

export { COLORS, TEMPLATES, type Template } from "../templates.ts";
export type { InSet, PersonRow };

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** The operations this entry calls, as the generated client types them. */
export type LevelsOperations = {
  "x.levels.sets": { kind: "query" } & Io<typeof sets>;
  "x.levels.save": { kind: "mutation" } & Io<typeof save>;
  "x.levels.remove": { kind: "mutation" } & Io<typeof remove>;
  "x.levels.putBack": { kind: "mutation" } & Io<typeof putBack>;
  "x.levels.classLevels": { kind: "query" } & Io<typeof classLevels>;
  "x.levels.people": { kind: "query" } & Io<typeof people>;
  "x.levels.person": { kind: "query" } & Io<typeof person>;
  "x.levels.find": { kind: "query" } & Io<typeof find>;
  "x.levels.tickSkill": { kind: "mutation" } & Io<typeof tickSkill>;
  "x.levels.untick": { kind: "mutation" } & Io<typeof untick>;
  "x.levels.move": { kind: "mutation" } & Io<typeof move>;
  "x.levels.undoMove": { kind: "mutation" } & Io<typeof undoMove>;
  "x.levels.mine": { kind: "query" } & Io<typeof mine>;
};
type In<N extends keyof LevelsOperations> = LevelsOperations[N]["input"];
type Out<N extends keyof LevelsOperations> = LevelsOperations[N]["output"];

export type LevelsClient = PackClient<LevelsOperations>;
export type SetUp = Out<"x.levels.sets">;
export type OneSet = SetUp["sets"][number];
export type SaveInput = In<"x.levels.save">;
export type LevelDraft = NonNullable<SaveInput["levels"]>[number];
export type SkillDraft = NonNullable<LevelDraft["skills"]>[number];
export type ClassLevels = Out<"x.levels.classLevels">;
export type LevelGroup = ClassLevels["sets"][number]["groups"][number];
export type OnePerson = Out<"x.levels.person">;
export type PersonSet = OnePerson["sets"][number];
export type NextLevel = NonNullable<InSet["next"]>;
export type SkillLine = NextLevel["skills"][number];
export type Mine = Out<"x.levels.mine">;

// --- Words worked out from an answer (display only) ----------------------------------------------

const short = (day: string) => formatDay(day, { year: false });
const withYear = (day: string) => formatDay(day);

/** "Yellow belt since 24 Oct 2026", or that they have none. */
export const levelWords = (level: InSet["level"]): string =>
  level
    ? t("levels.since", { level: level.name, day: withYear(level.since) })
    : t("levels.noLevel");

/** Under a level's own name: "Juniors · Since 24 Oct 2026". */
export const underLevel = (set: Pick<InSet, "set" | "level">): string =>
  set.level
    ? `${set.set} · ${t("levels.sinceDay", { day: withYear(set.level.since) })}`
    : t("levels.noLevel");

/** What someone has towards their next level, in one line: "14 of 15 classes · 3 of 4 skills". */
export function towardsWords(next: PersonRow["next"]): string {
  if (!next) return t("levels.top");
  const parts = [
    next.classes ? t("levels.classesTowards", next.classes) : null,
    next.skillsNeeded
      ? t("levels.skillsTowards", { done: next.skillsDone, needed: next.skillsNeeded })
      : null,
    next.timeOn ? t("levels.timeTowards", { day: short(next.timeOn) }) : null,
  ].filter((part) => part !== null);
  return parts.length ? parts.join(" · ") : t("levels.nothingLeft");
}

/** What is said beside a skill: done and when, when it runs out, or that it ran out. */
export function skillWords(skill: SkillLine): string {
  if (skill.done && skill.doneOn) {
    return skill.runsOut
      ? t("levels.doneUntil", { day: short(skill.doneOn), until: withYear(skill.runsOut) })
      : t("levels.doneOn", { day: withYear(skill.doneOn) });
  }
  if (skill.runsOut) return t("levels.ranOut", { day: withYear(skill.runsOut) });
  return t("levels.notYet");
}

/** What is not done yet for a level, as one list of words; empty when they are ready. */
export function leftWords(next: NextLevel): string {
  return [
    next.classes && next.classes.attended < next.classes.needed
      ? t("levels.classesTowards", next.classes)
      : null,
    ...next.skills.filter((s) => !s.done).map((s) => s.name),
    next.time && !next.time.met ? t("levels.timeTowards", { day: withYear(next.time.on) }) : null,
  ]
    .filter((part) => part !== null)
    .join(", ");
}

/** How time at the level stands: the day it is up, or done. */
export const timeWords = (time: NonNullable<NextLevel["time"]>): string =>
  time.met ? t("levels.timeMet") : t("levels.timeOn", { day: withYear(time.on) });

// --- Hooks ---------------------------------------------------------------------------------------

/** The operations each hook calls (ADR 0453). A client that cannot make a call has no such hook. */
export const LEVELS_HOOKS_CALL = {
  useSets: ["x.levels.sets"],
  useSave: ["x.levels.save"],
  useRemove: ["x.levels.remove"],
  usePutBack: ["x.levels.putBack"],
  useClassLevels: ["x.levels.classLevels"],
  usePeople: ["x.levels.people"],
  usePerson: ["x.levels.person"],
  useFind: ["x.levels.find"],
  useTick: ["x.levels.tickSkill"],
  useUntick: ["x.levels.untick"],
  useMove: ["x.levels.move"],
  useUndoMove: ["x.levels.undoMove"],
  useMine: ["x.levels.mine"],
} as const;

/** Hooks for a React or React Native app: `createLevelsHooks({ useQuery, useMutation }, api)`. */
export function createLevelsHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, LEVELS_HOOKS_CALL, (api: LevelsClient) => allHooks(react, api));
}

function allHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: LevelsClient,
) {
  return {
    /** Every set and what each level takes. */
    useSets: () => useQuery(api.query("x.levels.sets", {})),
    useSave: () => useMutation(api.mutation("x.levels.save")),
    useRemove: () => useMutation(api.mutation("x.levels.remove")),
    usePutBack: () => useMutation(api.mutation("x.levels.putBack")),
    /** A class's people by level. */
    useClassLevels: (classId: string) => useQuery(api.query("x.levels.classLevels", { classId })),
    /** Who is at each level of a set, or has its one skill. */
    usePeople: (setId: string | null) =>
      useQuery({
        ...api.query("x.levels.people", { setId: setId ?? "-" }),
        enabled: setId !== null,
      }),
    /** One person in every set. */
    usePerson: (personId: string) => useQuery(api.query("x.levels.person", { personId })),
    /** People by name, once two letters are typed. */
    useFind: (typed: string) =>
      useQuery({
        ...api.query("x.levels.find", { query: typed.trim().padEnd(2, "-") }),
        enabled: typed.trim().length > 1,
      }),
    useTick: () => useMutation(api.mutation("x.levels.tickSkill")),
    useUntick: () => useMutation(api.mutation("x.levels.untick")),
    useMove: () => useMutation(api.mutation("x.levels.move")),
    useUndoMove: () => useMutation(api.mutation("x.levels.undoMove")),
    /** The signed-in person's own, and their children's where parents see it. */
    useMine: () => useQuery(api.query("x.levels.mine", {})),
  };
}

export type LevelsHooks = ReturnType<typeof allHooks>;

export {
  formFrom,
  formOf,
  inputOf,
  type LevelForm,
  neededWords,
  newLevel,
  newSkill,
  type Problem,
  type SetForm,
  type SkillForm,
} from "./draft.ts";
