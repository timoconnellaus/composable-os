// The Levels pack's headless entry (stage 147; ADR 0418): functions and hooks over the typed
// client, no markup. The blocks, web and native, render what it returns. It holds no rules: what a
// level takes, who is ready and which child a parent sees are the host's answers.
import {
  type ClientHolding,
  certificatePdfPath,
  formatDay,
  formatDayTime,
  type PackClient,
  packHooks,
  type UseMutation,
  type UseQuery,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type { grade, undoGrade } from "../grade.ts";
import type {
  answerInvitation,
  GradingPerson,
  grading,
  invite,
  myGradings,
  nextGradings,
  setGrading,
  uninvite,
} from "../gradings.ts";
import { t } from "../messages/en.ts";
import type {
  classLevels,
  find,
  InSet,
  mine,
  move,
  nextClasses,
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
export type { GradingPerson, InSet, PersonRow };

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
  "x.levels.nextClasses": { kind: "query" } & Io<typeof nextClasses>;
  "x.levels.grade": { kind: "mutation" } & Io<typeof grade>;
  "x.levels.undoGrade": { kind: "mutation" } & Io<typeof undoGrade>;
  "x.levels.grading": { kind: "query" } & Io<typeof grading>;
  "x.levels.setGrading": { kind: "mutation" } & Io<typeof setGrading>;
  "x.levels.invite": { kind: "mutation" } & Io<typeof invite>;
  "x.levels.uninvite": { kind: "mutation" } & Io<typeof uninvite>;
  "x.levels.nextGradings": { kind: "query" } & Io<typeof nextGradings>;
  "x.levels.myGradings": { kind: "query" } & Io<typeof myGradings>;
  "x.levels.answerInvitation": { kind: "mutation" } & Io<typeof answerInvitation>;
  /** The host's (ADR 2351): what the certificate of a level reached says. */
  "record.certificate": {
    kind: "query";
    input: { object: string; id: string };
    output: { filename: string; logo: string | null; pdf: boolean; certificate: Certificate };
  };
};

/** What a certificate says, read from the record as it is now. */
export interface Certificate {
  business: string;
  /** Their first and last name, as it is today. */
  name: string;
  says: string;
  what: string;
  on: string;
  by: string | null;
  colour: string | null;
}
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
export type GradingDay = Out<"x.levels.grading">;
export type NextGrading = Out<"x.levels.nextGradings">["gradings"][number];
export type MyInvitation = Out<"x.levels.myGradings">["invitations"][number];
export type Reached = InSet["history"][number];

/** The record a certificate is of: a level somebody reached. */
const STANDING = "levels.standing";
/** Where a level's certificate downloads from, as a PDF. */
export const certificatePath = (standingId: string) => certificatePdfPath(STANDING, standingId);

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

/** When a grading is, on its own clock: "Sat 27 Feb, 10:00 am". */
export const gradingWhen = (event: { startsAt: string | null; timeZone: string }): string =>
  event.startsAt
    ? formatDayTime(event.startsAt, { zone: event.timeZone, weekday: "short", year: false })
    : "";

/** Under a level in someone's history: the day, who gave it, and how it came about. */
export const reachedWords = (one: Reached): string =>
  [
    withYear(one.on),
    one.by,
    one.passed ? t("levels.passedAt") : one.elsewhere ? t("levels.elsewhere") : null,
  ]
    .filter(Boolean)
    .join(" · ");

/** How the last grading they were at went, and when. */
export const lastWords = (last: NonNullable<InSet["lastGrading"]>): string =>
  t(last.passed ? "levels.lastPassed" : "levels.lastNotYet", {
    level: last.level,
    day: withYear(last.on),
  });

/** What an invitation says: "Leo is ready for Orange belt". */
export const invitationWords = (one: MyInvitation): string =>
  one.self
    ? t("levels.youReadyFor", { level: one.level.name })
    : t("levels.readyFor", { name: one.name, level: one.level.name });

/** The certificate to open for where somebody is now. Null: there is none for it. */
export const certificateOf = (set: InSet): Reached | null =>
  set.history.find((one) => one.id === set.level?.id && one.certificate) ?? null;

/** Under a name on a grading's list: what they are up for, and whether they have a place. */
export const placeWords = (one: GradingPerson): string => {
  const place =
    one.ticket === "here"
      ? t("levels.here")
      : one.ticket === "booked"
        ? t("levels.bookedIn")
        : one.invitation?.declined
          ? t("levels.notThisTime")
          : one.invitation
            ? t("levels.notBooked")
            : null;
  return [t("levels.for", { level: one.level.name }), place].filter(Boolean).join(" · ");
};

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
  useNextClasses: ["x.levels.nextClasses"],
  useGrade: ["x.levels.grade"],
  useUndoGrade: ["x.levels.undoGrade"],
  useGrading: ["x.levels.grading"],
  useSetGrading: ["x.levels.setGrading"],
  useInvite: ["x.levels.invite"],
  useUninvite: ["x.levels.uninvite"],
  useNextGradings: ["x.levels.nextGradings"],
  useMyGradings: ["x.levels.myGradings"],
  useAnswerInvitation: ["x.levels.answerInvitation"],
  useCertificate: ["record.certificate"],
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
    /** The class types that need a level they are at. Only where Bookings is. */
    useNextClasses: () => useQuery(api.query("x.levels.nextClasses", {})),
    /** Pass, or not yet: at a grading, or on another day. */
    useGrade: () => useMutation(api.mutation("x.levels.grade")),
    useUndoGrade: () => useMutation(api.mutation("x.levels.undoGrade")),
    /** What an event grades people for, and everybody it concerns. Only where Ticketing is. */
    useGrading: (eventId: string) => useQuery(api.query("x.levels.grading", { eventId })),
    useSetGrading: () => useMutation(api.mutation("x.levels.setGrading")),
    useInvite: () => useMutation(api.mutation("x.levels.invite")),
    useUninvite: () => useMutation(api.mutation("x.levels.uninvite")),
    /** The gradings somebody can be invited to now. */
    useNextGradings: (personId: string) =>
      useQuery(api.query("x.levels.nextGradings", { personId })),
    /** The gradings the signed-in person or a child of theirs is invited to. */
    useMyGradings: () => useQuery(api.query("x.levels.myGradings", {})),
    useAnswerInvitation: () => useMutation(api.mutation("x.levels.answerInvitation")),
    /** A level's certificate, as the record says it now. */
    useCertificate: (standingId: string) =>
      useQuery(api.query("record.certificate", { object: STANDING, id: standingId })),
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
