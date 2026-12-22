// The Daily checklists pack's headless entry (ADR 0651; ADR 0418): functions and hooks over the
// typed client, no markup. A client app imports it as `@composable-os/pack-dailychecks/client` and
// hands it its client; the blocks (web and native) render what it returns. Web and native share
// this logic, not their screens (ADR 0403).
//
// It holds no rules: which checklists are due today, who may do one, who may tick for whom, that
// the last tick finishes it and that a finished or missed day never changes are the host's. A block
// shows the host's answer (`canTick`, `mayDo`, `youManage`) and its refusals, never works one out.
// What someone writes on a step, why it was not done and why it was ticked for them are on screen
// only: read with `gcTime: 0`, sent through `forgetAfter`, never in a query's key.
import {
  addDays,
  type ClientHolding,
  dateIn,
  forgetAfter,
  formatClock,
  formatDay,
  type PackClient,
  packHooks,
  todayIn,
  type UseMutation,
  type UseQuery,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type { checklistDay, done, history, tickStep, today } from "../tools.ts";

export { forgetAfter };

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** The operations this entry calls, as the generated client types them. */
export type DailyChecksOperations = {
  "x.dailychecks.today": { kind: "query" } & Io<typeof today>;
  "x.dailychecks.day": { kind: "query" } & Io<typeof checklistDay>;
  "x.dailychecks.tick": { kind: "mutation" } & Io<typeof tickStep>;
  "x.dailychecks.done": { kind: "mutation" } & Io<typeof done>;
  "x.dailychecks.history": { kind: "query" } & Io<typeof history>;
};

type Name = keyof DailyChecksOperations & string;
type In<N extends Name> = DailyChecksOperations[N]["input"];
type Out<N extends Name> = DailyChecksOperations[N]["output"];

export type Today = Out<"x.dailychecks.today">;
export type DayItem = Today["items"][number];
export type DayRun = NonNullable<DayItem["run"]>;
export type DayStep = DayRun["steps"][number];
export type DayTick = NonNullable<DayStep["tick"]>;
export type DayDetail = Out<"x.dailychecks.day">;
export type TickInput = In<"x.dailychecks.tick">;
export type History = Out<"x.dailychecks.history">;
export type HistoryDay = History["days"][number];

/** The client of every operation this entry calls (ADR 0453). */
export type DailyChecksClient = PackClient<DailyChecksOperations>;

// --- Plain functions (display only) --------------------------------------------------------------

/** A day's state as a person reads it. */
export function dayStateLabel(state: DayItem["state"] | HistoryDay["state"]): string {
  switch (state) {
    case "not_started":
      return "Not started";
    case "open":
      return "In progress";
    case "done":
      return "Done";
    default:
      return "Missed";
  }
}

/** A step's tick as every screen shows it: what was ticked, by whom and for whom. */
export function tickLabel(tick: DayTick): string {
  if (tick.state === "cleared") return tick.label;
  return `${tick.done ? "Done" : "Not done"}: ${tick.label}`;
}

/** A time of day in the business's zone ("6:00 am"), as every screen words it (issue #577). */
export const timeIn: (iso: string, zone: string, locale?: string) => string = formatClock;

/** A `YYYY-MM-DD` date as a person reads it ("Tue 3 Mar": a calendar date, no zone). */
export function dateLabel(date: string, locale?: string): string {
  return formatDay(date, { weekday: "short", year: false, locale });
}

/** A `YYYY-MM-DD` date `days` later (or earlier), and today's date on this device. */
export { addDays, todayIn };

/** The steps a day shows: its run's, or its preview before the run is made. */
export function stepsOf(item: DayItem): {
  position: number;
  text: string;
  required: boolean;
  asksNote: boolean;
  tick: DayTick | null;
  history: DayStep["history"];
  missed: boolean;
}[] {
  return (
    item.run?.steps ??
    (item.preview ?? []).map((s, position) => ({
      ...s,
      position,
      tick: null,
      history: [],
      missed: false,
    }))
  );
}

/** How a finished day reads: who finished it, for whom, and when. */
export function finishedLabel(item: DayItem, locale = "en-AU", zone = "UTC"): string | null {
  const run = item.run;
  if (!run || run.state !== "done" || !run.closedAt) return null;
  const by = run.closedByName ?? "someone";
  const forWhom = run.account && run.closedBy !== run.account && run.name ? ` for ${run.name}` : "";
  return `Done by ${by}${forWhom} at ${timeIn(run.closedAt, zone, locale)}${item.late ? " (after it was due)" : ""}`;
}

/**
 * What a tick sends of what was written on the step, trimmed and only where there is something:
 * done sends its note; not done sends why and the note too (the host keeps a note with either, and
 * every screen shows both); a clear sends no words.
 */
export function tickWords(
  state: TickInput["state"],
  draft: { note: string; why: string },
): { note?: string; why?: string } {
  if (state === "clear") return {};
  const note = draft.note.trim();
  const why = draft.why.trim();
  return {
    ...(note ? { note } : {}),
    ...(state === "not_done" && why ? { why } : {}),
  };
}

/**
 * The last day Checklist history starts with: the day the person chose, or today in the
 * business's zone (`zone`, from the host's answer). Until the host has answered, today by this
 * device's clock: only a first guess, put right once the zone is known, because a business's day
 * is its own zone's (someone looking from another zone would miss its newest day).
 */
export function historyEnd(picked: string | null, zone: string | null, now = new Date()): string {
  return picked ?? dateIn(now, zone);
}

/**
 * The day Checklist history shows opened: the one opened, while the list on screen still has it.
 * Once the list moves to other days it is none, so no day stays open with no row to close it from.
 */
export function shownDay(
  open: string | null,
  days: readonly HistoryDay[] | undefined,
): HistoryDay | null {
  return (open && days?.find((d) => d.run === open)) || null;
}

// --- Refusals -----------------------------------------------------------------------------------

/** The rules a refusal of the day's checklists names, each with its own designed state. */
const HOST_RULES = [
  "checklist_window",
  "checklist_closed",
  "checklist_not_your_tick",
  "checklist_nothing_to_clear",
  "checklist_too_many_ticks",
  "checklist_for_why",
  "checklist_for_whom",
  "checklist_for_someone",
  "checklist_not_theirs",
  "checklist_note_needed",
  "checklist_why",
  "checklist_incomplete",
  "checklists_manage",
  "human_only",
] as const;

export type DayRefusalKind =
  | (typeof HOST_RULES)[number]
  | "forbidden"
  | "not_found"
  | "invalid"
  | "network"
  | "other";

export interface DayRefusal {
  kind: DayRefusalKind;
  /** The host's words, or ours for a network failure or a refusal with none. */
  message: string;
}

const KNOWN: ReadonlySet<string> = new Set(HOST_RULES);
const isHostRule = (rule: string): rule is (typeof HOST_RULES)[number] => KNOWN.has(rule);

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : null;

/** What the host's refusal was, for the screen's designed state. */
export function dayRefusal(error: unknown): DayRefusal {
  const e = record(error);
  if (e?.name === "NetworkError") {
    return {
      kind: "network",
      message: "We could not reach the business just now. Check your connection and try again.",
    };
  }
  const details = record(e?.details);
  const inner = record(details?.details);
  const rule =
    typeof details?.rule === "string"
      ? details.rule
      : typeof inner?.rule === "string"
        ? inner.rule
        : null;
  const message = typeof e?.message === "string" && e.message ? e.message : null;
  if (rule && isHostRule(rule)) {
    return { kind: rule, message: message ?? "That did not work. Try again." };
  }
  const code =
    typeof details?.code === "string" ? details.code : typeof e?.code === "string" ? e.code : null;
  if (code === "forbidden") {
    return { kind: "forbidden", message: "You can't do that. Ask whoever manages checklists." };
  }
  if (code === "not_found") {
    return { kind: "not_found", message: "That checklist is not there for you. Refresh the page." };
  }
  if (code === "invalid_input" || code === "validation") {
    return { kind: "invalid", message: message ?? "Something entered is not right." };
  }
  return { kind: "other", message: message ?? "That did not work. Try again." };
}

// --- Hooks ---------------------------------------------------------------------------------------

export type { UseMutation, UseQuery } from "@composable-os/client";

/**
 * The operations each hook calls (ADR 0453). Every staff client and every role client holds the
 * first four (the tools are every staff account's, ADR 0652); `useHistory` is for those who
 * manage checklists (the host refuses anyone else).
 */
export const DAILYCHECKS_HOOKS_CALL = {
  useToday: ["x.dailychecks.today"],
  useDay: ["x.dailychecks.day"],
  useTick: ["x.dailychecks.tick"],
  useDone: ["x.dailychecks.done"],
  useHistory: ["x.dailychecks.history"],
} as const;

/**
 * Hooks for a React or React Native app:
 * `const dailychecks = createDailyChecksHooks({ useQuery, useMutation }, api)`. `api` is the client
 * the screen's user holds: a role client (a cleaner's, a coach's) or the staff client. The hooks it
 * cannot back are not there.
 */
export function createDailyChecksHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, DAILYCHECKS_HOOKS_CALL, (api: DailyChecksClient) =>
    allDailyChecksHooks(react, api),
  );
}

function allDailyChecksHooks(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  api: DailyChecksClient,
) {
  const { useQuery, useMutation } = react;
  return {
    /** Today's checklists I may do (every one, if I manage checklists): on screen only. */
    useToday(enabled = true) {
      return useQuery({ ...api.query("x.dailychecks.today", {}), enabled, gcTime: 0 });
    },
    /** One checklist on one day (any day, for someone who manages checklists): on screen only. */
    useDay(input: In<"x.dailychecks.day"> | null) {
      return useQuery({
        ...api.query("x.dailychecks.day", input ?? { template: "", date: "" }),
        enabled: input !== null,
        gcTime: 0,
      });
    },
    /**
     * Tick a step (a person's own act). What is written on it is forgotten once the call is over:
     * call it through `forgetAfter`.
     */
    useTick() {
      return useMutation({ ...api.mutation("x.dailychecks.tick"), gcTime: 0 });
    },
    /** Finish it with optional steps left: final. */
    useDone() {
      return useMutation({ ...api.mutation("x.dailychecks.done"), gcTime: 0 });
    },
    /** How each day went (those who manage checklists): on screen only. */
    useHistory(input: In<"x.dailychecks.history"> | null) {
      return useQuery({
        ...api.query("x.dailychecks.history", input ?? { from: "", to: "" }),
        enabled: input !== null,
        gcTime: 0,
      });
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls: `Pick<DailyChecksHooks, "useToday">`. */
export type DailyChecksHooks = ReturnType<typeof allDailyChecksHooks>;
