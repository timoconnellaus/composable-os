// Passes in words, and what the pass editor holds while one is typed (stage 182): what starts a pass's
// days, how long it lasts, and what is missing before it is saved. No markup and no rule of its own:
// when a pass starts, what it pays for and its last day are the host's (ADR 2420).
import {
  addDays,
  anyone,
  formatDay,
  type WhoPick,
  whoPickOf,
  whoPickProblem,
  whoSaved,
} from "@composable-os/client";
import { t } from "../messages/en.ts";
import type { Holding, MembershipsOperations, PassType } from "./index.ts";
import { type Needs, needsIn } from "./needs.ts";
import { amountOf } from "./plan-form.ts";

export type PassInput = MembershipsOperations["x.memberships.savePassType"]["input"];
type Starts = NonNullable<PassInput["startsOn"]>;
const STARTS: readonly Starts[] = ["bought", "booking", "visit", "staff"];

// --- In words ------------------------------------------------------------------------------------

const daysWords = (days: number) =>
  t(days === 1 ? "gym.memberships.passes.day" : "gym.memberships.passes.days", { count: days });

/** A day pass: as many as they like, for so many days in a row. */
export const isDayPass = (pass: { uses: number | null; validDays: number | null }) =>
  pass.uses === null && pass.validDays !== null;

/** "Fri 5 to Sun 7 Feb": so many days in a row from the first one. */
export function datesWords(firstDay: string, days: number): string {
  const last = addDays(firstDay, days - 1);
  if (days <= 1) return formatDay(firstDay, { weekday: "short", year: false });
  const sameMonth = firstDay.slice(0, 7) === last.slice(0, 7);
  const from = formatDay(firstDay, {
    weekday: "short",
    year: false,
    month: sameMonth ? false : "short",
  });
  return `${from} to ${formatDay(last, { weekday: "short", year: false })}`;
}

/** How long a pass lasts: "3 days in a row", "1 day", "Valid 30 days"; null: until it is used. */
export function lastsWords(pass: { uses: number | null; validDays: number | null }): string | null {
  if (!pass.validDays) return null;
  if (!isDayPass(pass))
    return t("gym.memberships.passes.valid", { days: daysWords(pass.validDays) });
  return pass.validDays === 1
    ? daysWords(1)
    : t("gym.memberships.passes.inARow", { days: daysWords(pass.validDays) });
}

/** What starts its days, for someone buying it; null when they start as it is bought. */
export function startsWords(pass: {
  starts: PassType["starts"];
  startWithinMonths: number | null;
}): string | null {
  if (!pass.starts || pass.starts === "bought") return null;
  const by = pass.startWithinMonths;
  return [
    t(`gym.memberships.passes.starts.${pass.starts}`),
    by
      ? t(by === 1 ? "gym.memberships.passes.withinMonth" : "gym.memberships.passes.within", {
          count: by,
        })
      : null,
  ]
    .filter(Boolean)
    .join(". ");
}

/** The days a pass may start on, as its buyer picks one: today first. */
export const firstDays = (ahead: number, today: string): { value: string; label: string }[] =>
  Array.from({ length: ahead + 1 }, (_, at) => {
    const value = addDays(today, at);
    return {
      value,
      label:
        at === 0
          ? t("gym.memberships.passes.today")
          : formatDay(value, { weekday: "short", year: false }),
    };
  });

/**
 * A pass whose days have not started, and what starts them: "Your 21 days haven't started. They
 * start the first time you come." Null once they have. `whose`: staff read it about somebody.
 */
export function waitsWords(
  holding: Pick<Holding, "waits" | "days" | "startBy">,
  whose: "yours" | "theirs" = "yours",
): string | null {
  if (!holding.waits) return null;
  return [
    t(`gym.memberships.passes.waits.${whose}`, { days: daysWords(holding.days ?? 1) }),
    t(`gym.memberships.passes.waits.${holding.waits}.${whose}`),
    holding.startBy
      ? t("gym.memberships.passes.startBy", { day: formatDay(holding.startBy) })
      : null,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Its days, in a line: what starts them, or its last one. Null for one with no last day. */
export function daysOf(
  holding: Pick<Holding, "kind" | "status" | "waits" | "days" | "startBy" | "until">,
  whose: "yours" | "theirs" = "yours",
): string | null {
  if (holding.waits && holding.status === "active") return waitsWords(holding, whose);
  if (!holding.until) return null;
  return holding.kind === "pass"
    ? t("gym.memberships.passes.useBy", {
        day: formatDay(holding.until, { weekday: "short" }),
      })
    : t("gym.memberships.passes.until", { day: formatDay(holding.until) });
}

// --- The pass editor -----------------------------------------------------------------------------

export interface PassForm {
  passTypeId?: string;
  status: "draft" | "on_sale" | "retired";
  title: string;
  summary: string;
  description: string;
  price: string;
  uses: string;
  /** As many as they like, for its days: `uses` is not asked. */
  endless: boolean;
  /** Empty: until it is used. */
  days: string;
  /** Null: one from before, that starts the minute it is bought. */
  starts: Starts | null;
  /** Empty: no limit. */
  startWithin: string;
  /** Empty: they do not pick it. */
  firstDayAhead: string;
  classes: boolean;
  sessions: boolean;
  rooms: boolean;
  classTypes: string[];
  services: string[];
  roomIds: string[];
  sessionUses: string;
  weekdays: string[];
  fromMinute: number | null;
  untilMinute: number | null;
  makeUps: boolean;
  onePerPerson: boolean;
  suggestPlan: string | null;
  agesFrom: number | null;
  agesTo: number | null;
  agesIn: "years" | "months";
  worksAt: NonNullable<PassInput["worksAt"]>;
  /** With `chosen`: the locations. */
  locations: string[];
  /** What somebody has first (stage 157); null: nothing. */
  needs: Needs | null;
  who: WhoPick;
}

/** A new pass, set as most gyms would: 10 visits, four months, from the day it's bought. */
export const blankPass = (): PassForm => ({
  status: "draft",
  title: "",
  summary: "",
  description: "",
  price: "",
  uses: "10",
  endless: false,
  days: "120",
  starts: "bought",
  startWithin: "6",
  firstDayAhead: "",
  classes: true,
  sessions: false,
  rooms: false,
  classTypes: [],
  services: [],
  roomIds: [],
  sessionUses: "",
  weekdays: [],
  fromMinute: null,
  untilMinute: null,
  makeUps: true,
  onePerPerson: false,
  suggestPlan: null,
  agesFrom: null,
  agesTo: null,
  agesIn: "years",
  worksAt: "every",
  locations: [],
  needs: null,
  who: anyone(),
});

const words = (value: unknown) => (typeof value === "string" ? value : "");
const whole = (value: unknown): number | null =>
  value === null || value === undefined || value === "" || !Number.isFinite(Number(value))
    ? null
    : Number(value);
const typed = (value: unknown) => String(whole(value) ?? "");
const several = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

/** A pass type's record, as staff read it, in the editor. */
export function passFormOf(record: { id: string; values: Record<string, unknown> }): PassForm {
  const v = record.values;
  const covers = several(v.covers);
  return {
    passTypeId: record.id,
    status: v.status === "on_sale" ? "on_sale" : v.status === "retired" ? "retired" : "draft",
    title: words(v.title),
    summary: words(v.summary),
    description: words(v.description),
    price: typed(v.price),
    uses: typed(v.uses),
    endless: whole(v.uses) === null,
    days: typed(v.validDays),
    starts: STARTS.find((s) => s === v.startsOn) ?? null,
    startWithin: typed(v.startWithinMonths),
    firstDayAhead: typed(v.firstDayAhead),
    classes: !covers.length || covers.includes("classes"),
    sessions: covers.includes("sessions"),
    rooms: covers.includes("rooms"),
    classTypes: several(v.classTypes),
    services: several(v.services),
    roomIds: several(v.rooms),
    sessionUses: typed(v.sessionUses),
    weekdays: several(v.weekdays),
    fromMinute: whole(v.fromMinute),
    untilMinute: whole(v.untilMinute),
    makeUps: v.makeUps !== false,
    onePerPerson: v.onePerPerson === true,
    suggestPlan: words(v.suggestPlan) || null,
    agesFrom: whole(v.agesFrom),
    agesTo: whole(v.agesTo),
    agesIn: v.agesIn === "months" ? "months" : "years",
    worksAt: v.worksAt === "home" ? "home" : v.worksAt === "chosen" ? "chosen" : "every",
    locations: v.worksAt === "chosen" ? several(v.locations) : [],
    needs: needsIn(v.needs),
    who: whoPickOf({
      whoCan: several(v.whoCan) as WhoPick["whoCan"],
      whoAway: whole(v.whoAway),
      whoPostcodes: words(v.whoPostcodes) || null,
      whoProofs: several(v.whoProofs),
      whoPlans: several(v.whoPlans),
    }),
  };
}

export interface PassProblems {
  title?: string;
  price?: string;
  uses?: string;
  days?: string;
  times?: string;
  /** Chosen locations, and none chosen. */
  locations?: string;
  who?: string;
}

const within = (text: string, most: number) => {
  const n = /^\d+$/.test(text) ? Number(text) : 0;
  return n >= 1 && n <= most;
};

/** What is missing before it is saved. */
export function passProblems(form: PassForm): PassProblems | null {
  const problems: PassProblems = {};
  if (!form.title.trim()) problems.title = t("gym.memberships.plans.nameMissing");
  if (amountOf(form.price) === null) problems.price = t("gym.memberships.plans.priceMissing");
  if (!form.endless && !within(form.uses, 1000)) {
    problems.uses = t("gym.memberships.plans.usesMissing");
  }
  const needsDays = form.endless || (form.starts !== null && form.starts !== "bought");
  if (form.days === "" ? needsDays : !within(form.days, 3650)) {
    problems.days = t("gym.memberships.passes.daysMissing");
  }
  if (
    form.fromMinute !== null &&
    form.untilMinute !== null &&
    form.fromMinute >= form.untilMinute
  ) {
    problems.times = t("gym.memberships.passes.timesWrong");
  }
  if (form.worksAt === "chosen" && !form.locations.length) {
    problems.locations = t("gym.memberships.plans.locationsMissing");
  }
  const who = whoPickProblem(form.who);
  if (who) problems.who = who;
  return Object.keys(problems).length ? problems : null;
}

const numberOr = (text: string) => (/^\d+$/.test(text) ? Number(text) : null);

/** What `savePassType` is given. */
export function passInputOf(form: PassForm, status: PassForm["status"]): PassInput {
  const covers = [
    ...(form.classes ? (["classes"] as const) : []),
    ...(form.sessions ? (["sessions"] as const) : []),
    ...(form.rooms ? (["rooms"] as const) : []),
  ];
  return {
    ...(form.passTypeId ? { passTypeId: form.passTypeId } : {}),
    status,
    title: form.title.trim(),
    summary: form.summary.trim() || null,
    description: form.description.trim() || null,
    price: amountOf(form.price) ?? 0,
    uses: form.endless ? null : numberOr(form.uses),
    validDays: numberOr(form.days),
    startsOn: form.starts,
    startWithinMonths: numberOr(form.startWithin),
    firstDayAhead: numberOr(form.firstDayAhead),
    covers,
    classTypes: form.classTypes,
    services: form.services,
    rooms: form.roomIds,
    sessionUses: form.endless ? null : numberOr(form.sessionUses),
    weekdays: form.weekdays as PassInput["weekdays"],
    fromMinute: form.fromMinute,
    untilMinute: form.untilMinute,
    makeUps: form.makeUps,
    onePerPerson: form.onePerPerson,
    suggestPlan: form.suggestPlan,
    agesFrom: form.agesFrom,
    agesTo: form.agesTo,
    agesIn: form.agesIn,
    worksAt: form.worksAt,
    ...(form.worksAt === "chosen" ? { locations: form.locations } : {}),
    needs: form.needs,
    ...whoSaved(form.who),
  };
}
