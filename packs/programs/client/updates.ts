// Weekly updates in an app (stage 176): the hooks a client's screens and a coach's use, and what
// both say of an update: when it is due, what was answered, who it went to. No markup and no
// rules: when one is due, what counts as missed and who reads an answer are the host's.
import { formatDay, type PackClient, type PhotosOperations } from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import { t } from "../messages/en.ts";
import { addDays } from "../timetable.ts";
import { type Answer, answerWords, type Every, hourWords, type Question } from "../updates.ts";
import type { updatePlanSave, updatePlans } from "../updates-plans.ts";
import type {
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
} from "../updates-tools.ts";
import type { UseMutation, UseQuery } from "./index.ts";

export {
  type Answer,
  answerWords,
  DAILY_QUESTIONS_MAX,
  DUE_HOURS,
  EVERY,
  type Every,
  type Given,
  hourWords,
  nextDue,
  QUESTION_KINDS,
  QUESTION_WORDS_MAX,
  QUESTIONS_MAX,
  type Question,
  type QuestionKind,
  questionsProblem,
} from "../updates.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** The operations of weekly updates, as the generated client types them. */
export type UpdateOperations = PhotoOperation & {
  "x.programs.updatesMine": { kind: "query" } & Io<typeof updatesMine>;
  "x.programs.updateSend": { kind: "mutation" } & Io<typeof updateSend>;
  "x.programs.updatesShare": { kind: "mutation" } & Io<typeof updatesShare>;
  "x.programs.updates": { kind: "query" } & Io<typeof updates>;
  "x.programs.updateHistory": { kind: "query" } & Io<typeof updateHistory>;
  "x.programs.updateReply": { kind: "mutation" } & Io<typeof updateReply>;
  "x.programs.updateExcuse": { kind: "mutation" } & Io<typeof updateExcuse>;
  "x.programs.updateMessage": { kind: "mutation" } & Io<typeof updateMessage>;
  "x.programs.updateSetUps": { kind: "query" } & Io<typeof updateSetUps>;
  "x.programs.updateSave": { kind: "mutation" } & Io<typeof updateSave>;
  "x.programs.updatePlans": { kind: "query" } & Io<typeof updatePlans>;
  "x.programs.updatePlanSave": { kind: "mutation" } & Io<typeof updatePlanSave>;
};
/** The host's, for the photo of an update. */
type PhotoOperation = Pick<PhotosOperations, "photo.open">;
type Out<N extends keyof UpdateOperations> = UpdateOperations[N]["output"];

export type UpdatesMine = Out<"x.programs.updatesMine">;
/** One a client may send now. */
export type UpdateToSend = UpdatesMine["toSend"][number];
/** One sent, with its answers and the coach's reply. */
export type UpdateSent = UpdatesMine["sent"][number];
export type HelpLine = UpdatesMine["help"];
export type CoachUpdates = Out<"x.programs.updates">;
export type FreshUpdate = CoachUpdates["fresh"][number];
export type MissedUpdates = CoachUpdates["missed"][number];
/** One a coach has answered. */
export type AnsweredUpdate = CoachUpdates["answered"][number];
export type WaitingUpdate = CoachUpdates["waiting"][number];
export type UpdateClient = CoachUpdates["clients"][number];
export type UpdateSetUps = Out<"x.programs.updateSetUps">;
export type UpdateSetUp = UpdateSetUps["setUps"][number];
export type UpdateSetUpInput = Omit<UpdateOperations["x.programs.updateSave"]["input"], "personId">;
export type UpdatePlans = Out<"x.programs.updatePlans">;

/** Which operations each hook calls. */
export const UPDATES_HOOKS_CALL = {
  useUpdatesMine: ["x.programs.updatesMine"],
  useSendUpdate: ["x.programs.updateSend"],
  useShareUpdates: ["x.programs.updatesShare"],
  useCoachUpdates: ["x.programs.updates"],
  useMissedUpdates: ["x.programs.updates"],
  useUpdatePhoto: ["photo.open"],
  useClientUpdates: ["x.programs.updateHistory"],
  useReplyToUpdate: ["x.programs.updateReply"],
  useExcuseUpdates: ["x.programs.updateExcuse"],
  useMessageAboutUpdates: ["x.programs.updateMessage"],
  useUpdateSetUps: ["x.programs.updateSetUps"],
  useSaveUpdateSetUp: ["x.programs.updateSave"],
  useUpdatePlans: ["x.programs.updatePlans"],
  useSaveUpdatePlan: ["x.programs.updatePlanSave"],
} as const;

export function updatesHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: PackClient<UpdateOperations>,
) {
  return {
    /** What the signed-in member has to send, has sent and was answered. */
    useUpdatesMine() {
      return useQuery(api.query("x.programs.updatesMine", {}));
    },
    useSendUpdate() {
      return useMutation(api.mutation("x.programs.updateSend"));
    },
    /** Lets a new coach read what was sent before they were the coach. */
    useShareUpdates() {
      return useMutation(api.mutation("x.programs.updatesShare"));
    },
    /** A coach's own list: new ones first, then who missed several, who is still to send. */
    useCoachUpdates() {
      return useQuery(api.query("x.programs.updates", {}));
    },
    /** Just who has missed several in a row, for Today. */
    useMissedUpdates() {
      return useQuery(api.query("x.programs.updates", { only: "missed" }));
    },
    /** The photo a client sent with an update: an address that is good for a few minutes. */
    useUpdatePhoto(photo: string | null) {
      return useQuery({
        ...api.query("photo.open", { ids: photo ? [photo] : [] }),
        enabled: Boolean(photo),
      });
    },
    useClientUpdates(input: UpdateOperations["x.programs.updateHistory"]["input"]) {
      return useQuery(api.query("x.programs.updateHistory", input));
    },
    useReplyToUpdate() {
      return useMutation(api.mutation("x.programs.updateReply"));
    },
    useExcuseUpdates() {
      return useMutation(api.mutation("x.programs.updateExcuse"));
    },
    useMessageAboutUpdates() {
      return useMutation(api.mutation("x.programs.updateMessage"));
    },
    useUpdateSetUps(input: UpdateOperations["x.programs.updateSetUps"]["input"]) {
      return useQuery(api.query("x.programs.updateSetUps", input));
    },
    useSaveUpdateSetUp() {
      return useMutation(api.mutation("x.programs.updateSave"));
    },
    useUpdatePlans() {
      return useQuery(api.query("x.programs.updatePlans", {}));
    },
    useSaveUpdatePlan() {
      return useMutation(api.mutation("x.programs.updatePlanSave"));
    },
  };
}

// --- What is said of one --------------------------------------------------------------------------

/** "Tess" of "Tess Walker"; "your coach" when nobody is named. */
export const coachWord = (name: string | null): string =>
  name?.trim().split(/\s+/)[0] || t("gym.updates.yourCoach");

/** What one is called by how often it is asked for: "Weekly update". */
export const updateWord = (every: Every): string => t(`gym.updates.name.${every}`);
/** The same inside a line: "weekly update". */
export const updateInLine = (every: Every): string => updateWord(every).toLowerCase();

/** The day one is due, beside today: "today", "yesterday", "Sunday", "Sun 3 Jan". */
export function updateDay(day: string, today: string): string {
  if (day === today) return t("gym.updates.today");
  if (day === addDays(today, 1)) return t("gym.updates.tomorrow");
  if (day === addDays(today, -1)) return t("gym.updates.yesterday");
  const near = day > addDays(today, -7) && day < addDays(today, 7);
  return (
    (near
      ? formatDay(day, { weekday: "long", year: false })?.split(/[ ,]/)[0]
      : formatDay(day, { weekday: "short", year: false })) ?? ""
  );
}

/** "Due today, 6:00 pm"; "Was due Sunday, 6:00 pm" for a late one. */
export const dueWords = (
  due: Pick<UpdateToSend, "day" | "hour" | "state">,
  today: string,
): string =>
  t(due.state === "missed" ? "gym.updates.wasDue" : "gym.updates.due", {
    day: updateDay(due.day, today),
    time: hourWords(due.hour),
  });

/** An answer as it is read: its words, or that it was left empty. */
export const saidWords = (answer: Answer): string => answerWords(answer) ?? t("gym.updates.empty");

/** What 1 and 5 mean, for one of 1 to 5: "1 is Tough, 5 is Great". */
export const endsWords = (question: Question): string | null =>
  question.kind === "rating" && question.low && question.high
    ? t("gym.updates.ends", { low: question.low, high: question.high })
    : null;

const RHYTHM = {
  day: "gym.updates.rhythmDaily",
  week: "gym.updates.rhythm",
  fortnight: "gym.updates.rhythm",
  month: "gym.updates.rhythmMonthly",
} as const;
/** "Every week, Sunday 6:00 pm": when one is asked for. */
export const rhythmWords = (of: Pick<UpdateSetUp, "every" | "day" | "hour">): string =>
  t(RHYTHM[of.every], {
    every: everyWord(of.every),
    day: t(`gym.updates.day.${of.day}`),
    time: hourWords(of.hour),
  });

/** How often, as a choice says it. */
export const everyWord = (every: Every): string => t(`gym.updates.every.${every}`);
