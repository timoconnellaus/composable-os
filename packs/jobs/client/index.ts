// The Jobs pack's headless entry (stage 96 step 3): hooks over the typed client and plain functions
// that arrange what the host gave, no markup. A client app imports it as
// `@composable-os/pack-jobs/client` and hands it its client; the Jobs blocks render what it returns.
// Web and native share this logic, not their screens (ADR 0403).
//
// As every pack's entry: the operations are typed from the pack's own tool schemas, it takes the
// client and the app's `useQuery` and `useMutation` as arguments (no React or TanStack import),
// and it holds no rules. Whether a visit can be booked or moved (nobody in two places at once, who
// is qualified, who may roster) is the host's: a block shows the host's answer and its refusal,
// never works one out. Who works when is Rostering's roster (a crew place is a shift on it, ADR
// 0621), read through Rostering's own hooks.
import {
  addDays,
  type ClientHolding,
  dateIn,
  formatDay,
  formatDayTime,
  formatMinor,
  momentAt,
  type PackClient,
  packHooks,
  type UseMutation,
  type UseQuery,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import { ON_SITE_OVER, type Pricing, pricingOf, urgentFirst } from "../pricing.ts";
import type {
  addMaterial,
  addPhoto,
  assignCrew,
  assignCrewTeam,
  bookDays,
  bookVisit,
  cancelVisit,
  crewDays,
  enquire,
  jobQuote,
  jobSummary,
  markDone,
  markOnSite,
  markOnTheWay,
  moveMyVisit,
  moveTimes,
  moveVisit,
  myJob,
  myVisits,
  quoteFor,
  removeCrew,
  removeMaterial,
  removePhoto,
  visitsToArrange,
  writeWorkDone,
} from "../tools.ts";
import { CREW_MEMBER_OBJECT, CREW_TEAM_OBJECT } from "./crews.ts";
import type { JobsSettings, SettingValue } from "./settings.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** A record as core's record.list answers it. */
export interface ListedRecord {
  id: string;
  title?: string | null;
  values: Record<string, unknown>;
}

/** What a quote for a job says, before it is written (`x.jobs.quoteFor`). */
export type QuoteForJob = z.output<(typeof quoteFor)["output"]>;
/** A job's quote as it stands (`x.jobs.jobQuote`). */
export type JobQuote = z.output<(typeof jobQuote)["output"]>;

/** The operations this entry calls, as the generated client types them. */
export type JobsOperations = {
  "record.list": {
    kind: "query";
    input: {
      object: string;
      filter?: unknown;
      sort?: { field: string; direction?: "asc" | "desc" };
      limit?: number;
      cursor?: string;
      fields?: string[];
    };
    output: { items: ListedRecord[]; nextCursor: string | null };
  };
  "record.update": {
    kind: "mutation";
    input: { object: string; id: string; values: Record<string, unknown> };
    output: { id: string; values: Record<string, unknown> };
  };
  "extensionSettings.list": {
    kind: "query";
    input: { extension?: string };
    output: { items: JobsSettings[] };
  };
  "extensionSettings.update": {
    kind: "mutation";
    input: { extension: string; values: Record<string, SettingValue> };
    output: JobsSettings;
  };
  "settings.get": { kind: "query"; input: Record<string, never>; output: { baseCurrency: string } };
  /** Who a record names and how to reach them (a job's customer). */
  "record.contacts": {
    kind: "query";
    input: { object: string; id: string };
    output: {
      contacts: { as: string; personId: string; name: string | null; phone: string | null }[];
    };
  };
  /** The staff by name: who goes to a visit. */
  "user.list": {
    kind: "query";
    input: { fields?: string[]; limit?: number };
    output: { items: { id: string; name?: string | null }[]; nextCursor: string | null };
  };
  "x.jobs.jobSummary": { kind: "query" } & Io<typeof jobSummary>;
  "x.jobs.jobQuote": { kind: "query" } & Io<typeof jobQuote>;
  "x.jobs.quoteFor": { kind: "query" } & Io<typeof quoteFor>;
  /** Core's quote operations: a person writes and sends a quote as themselves, never a pack. */
  "quote.create": {
    kind: "mutation";
    input: QuoteForJob["create"];
    output: { id: string; version: number };
  };
  "quote.send": {
    kind: "mutation";
    input: { id: string; version: number };
    output: {
      id: string;
      email?: { status: "sent" | "waiting" | "not_sent"; reason?: string | null };
    };
  };
  "x.jobs.enquire": { kind: "mutation" } & Io<typeof enquire>;
  "x.jobs.bookVisit": { kind: "mutation" } & Io<typeof bookVisit>;
  "x.jobs.bookDays": { kind: "mutation" } & Io<typeof bookDays>;
  "x.jobs.crewDays": { kind: "query" } & Io<typeof crewDays>;
  "x.jobs.visitsToArrange": { kind: "query" } & Io<typeof visitsToArrange>;
  "x.jobs.moveVisit": { kind: "mutation" } & Io<typeof moveVisit>;
  "x.jobs.moveTimes": { kind: "query" } & Io<typeof moveTimes>;
  "x.jobs.moveMyVisit": { kind: "mutation" } & Io<typeof moveMyVisit>;
  "x.jobs.cancelVisit": { kind: "mutation" } & Io<typeof cancelVisit>;
  "x.jobs.assignCrew": { kind: "mutation" } & Io<typeof assignCrew>;
  "x.jobs.assignCrewTeam": { kind: "mutation" } & Io<typeof assignCrewTeam>;
  "x.jobs.removeCrew": { kind: "mutation" } & Io<typeof removeCrew>;
  "x.jobs.myVisits": { kind: "query" } & Io<typeof myVisits>;
  "x.jobs.myJob": { kind: "query" } & Io<typeof myJob>;
  "x.jobs.markOnTheWay": { kind: "mutation" } & Io<typeof markOnTheWay>;
  "x.jobs.markOnSite": { kind: "mutation" } & Io<typeof markOnSite>;
  "x.jobs.markDone": { kind: "mutation" } & Io<typeof markDone>;
  "x.jobs.addMaterial": { kind: "mutation" } & Io<typeof addMaterial>;
  "x.jobs.removeMaterial": { kind: "mutation" } & Io<typeof removeMaterial>;
  "x.jobs.addPhoto": { kind: "mutation" } & Io<typeof addPhoto>;
  "x.jobs.removePhoto": { kind: "mutation" } & Io<typeof removePhoto>;
  "x.jobs.writeWorkDone": { kind: "mutation" } & Io<typeof writeWorkDone>;
};

type Name = keyof JobsOperations & string;
type In<N extends Name> = JobsOperations[N]["input"];
type Out<N extends Name> = JobsOperations[N]["output"];

export type JobsClient = PackClient<JobsOperations>;
export type EnquireInput = In<"x.jobs.enquire">;
export type EnquireAnswer = Out<"x.jobs.enquire">;
export type BookVisitInput = In<"x.jobs.bookVisit">;
export type BookVisitAnswer = Out<"x.jobs.bookVisit">;
export type BookDaysInput = In<"x.jobs.bookDays">;
export type BookDaysAnswer = Out<"x.jobs.bookDays">;
export type CrewDaysAnswer = Out<"x.jobs.crewDays">;
export type VisitsToArrange = Out<"x.jobs.visitsToArrange">;
export type MoveVisitInput = In<"x.jobs.moveVisit">;
export type MoveVisitAnswer = Out<"x.jobs.moveVisit">;
export type JobSummary = Out<"x.jobs.jobSummary">;

/** The visit object's name on the host. */
export const VISIT_OBJECT = "jobs.visit";

/** The visit type object's name on the host (a kind of visit, with its usual length). */
export const VISIT_TYPE_OBJECT = "jobs.visittype";
/** The charge-out rates and the fixed prices (stage 104 step 1). */
export const RATE_OBJECT = "jobs.rate";
export const PRICE_OBJECT = "jobs.price";

/** A visit's states that still happen (booked, on the way, on site). */
export const VISIT_OPEN_STATES = ["booked", "on_the_way", "on_site"] as const;

// --- Plain functions ---------------------------------------------------------------------------------

/** A visit record's values as the schedule reads them. */
export interface Visit {
  id: string;
  title: string | null;
  starts: string | null;
  ends: string | null;
  zone: string | null;
  arrivalWindow: string | null;
  state: string | null;
  job: string | null;
  /** Booked for the working day, not a window. */
  wholeDay: boolean;
  /** Shared by the days of one booking (bookDays). */
  span: string | null;
}

/** A visit as record.list answers it, read into its fields. */
export function visitOf(record: ListedRecord): Visit {
  const v = record.values;
  const str = (x: unknown) => (typeof x === "string" && x.length ? x : null);
  const ref = (x: unknown) =>
    str(x) ?? (x && typeof x === "object" && "id" in x ? str((x as { id: unknown }).id) : null);
  return {
    id: record.id,
    title: str(v.title),
    starts: str(v.starts),
    ends: str(v.ends),
    zone: str(v.zone),
    arrivalWindow: str(v.arrivalWindow),
    state: str(v.state),
    job: ref(v.job),
    wholeDay: v.wholeDay === true,
    span: str(v.span),
  };
}

/**
 * The visits that start between two local dates in a zone (from inclusive, to exclusive), the
 * cancelled left out, as record.list's input.
 */
export function visitsBetween(from: string, to: string, zone: string): In<"record.list"> {
  return {
    object: VISIT_OBJECT,
    filter: {
      and: [
        { field: "starts", op: "gte", value: momentAt(from, 0, 0, zone) },
        { field: "starts", op: "lt", value: momentAt(to, 0, 0, zone) },
        { field: "state", op: "neq", value: "cancelled" },
      ],
    },
    sort: { field: "starts", direction: "asc" },
    limit: 200,
  };
}

/** The job object's name on the host, and its pipeline stages'. */
export const JOB_OBJECT = "jobs.job";
export const STAGE_OBJECT = "jobs.stage";

/** The open jobs, most recently changed first, as record.list's input. */
export function openJobs(limit = 200): In<"record.list"> {
  return {
    object: JOB_OBJECT,
    filter: { field: "status", op: "eq", value: "open" },
    sort: { field: "updatedAt", direction: "desc" },
    limit,
  };
}

/** Every pipeline stage in order, as record.list's input. */
export function jobStages(): In<"record.list"> {
  return { object: STAGE_OBJECT, sort: { field: "position", direction: "asc" }, limit: 200 };
}

/** An open job as the work orders list reads it. */
export interface WorkOrder {
  id: string;
  title: string;
  stage: string | null;
  customer: string | null;
  organisation: string | null;
  site: string | null;
  /** First in its group, and marked "Urgent" on its row (stage 104 step 2). */
  urgent: boolean;
  /** The way it is priced, where one is set: what its row says in place of a price. */
  pricing: Pricing | null;
}

/** What the ordering business sent for a job (jobs.order): its number and its spending limit. */
export const ORDER_OBJECT = "jobs.order";
export interface OrderDetails {
  id: string;
  job: string | null;
  number: string | null;
  /** In the base currency's major units, before tax; null when the business gave none. */
  spendingLimit: number | null;
  received: string | null;
}

/** A work order's details as record.list answers them. */
export function orderDetailsOf(record: ListedRecord): OrderDetails {
  const v = record.values;
  return {
    id: record.id,
    job: refOf(v.job),
    number: typeof v.number === "string" && v.number.length ? v.number : null,
    spendingLimit: typeof v.spendingLimit === "number" ? v.spendingLimit : null,
    received: typeof v.received === "string" ? v.received : null,
  };
}

/** Each job's work order details, by the job's id. */
export function ordersByJob(records: ListedRecord[]): Map<string, OrderDetails> {
  const out = new Map<string, OrderDetails>();
  for (const order of records.map(orderDetailsOf)) if (order.job) out.set(order.job, order);
  return out;
}

/** One stage's open jobs on the work orders list. */
export interface WorkOrderGroup {
  id: string;
  label: string;
  jobs: WorkOrder[];
}

const refOf = (x: unknown): string | null =>
  typeof x === "string" && x.length
    ? x
    : x && typeof x === "object" && "id" in x && typeof (x as { id: unknown }).id === "string"
      ? (x as { id: string }).id
      : null;

/** A job as record.list answers it, read into what the list shows. */
export function workOrderOf(record: ListedRecord): WorkOrder {
  const v = record.values;
  const title = record.title ?? (typeof v.title === "string" ? v.title : "");
  return {
    id: record.id,
    title,
    stage: refOf(v.stage),
    customer: refOf(v.customer),
    organisation: refOf(v.organisation),
    site: refOf(v.site),
    urgent: v.urgent === true,
    pricing: pricingOf(v.pricing),
  };
}

/**
 * The open jobs by stage, in the stages' order: a stage with none is left out, and jobs whose
 * stage the host did not list come last, under the stage's id. In each group the urgent jobs are
 * first, and the rest keep the order the host gave. The host decides the stages and
 * which jobs are open; this only arranges its answer.
 */
export function workOrderGroups(jobs: ListedRecord[], stages: ListedRecord[]): WorkOrderGroup[] {
  const byStage = new Map<string, WorkOrder[]>();
  for (const job of jobs.map(workOrderOf)) {
    const key = job.stage ?? "";
    byStage.set(key, [...(byStage.get(key) ?? []), job]);
  }
  const out: WorkOrderGroup[] = [];
  for (const stage of stages) {
    const listed = byStage.get(stage.id);
    if (!listed?.length) continue;
    const name = stage.values.name;
    out.push({
      id: stage.id,
      label: typeof name === "string" ? name : (stage.title ?? ""),
      jobs: urgentFirst(listed),
    });
    byStage.delete(stage.id);
  }
  for (const [id, listed] of byStage) {
    out.push({ id: id || "none", label: "", jobs: urgentFirst(listed) });
  }
  return out;
}

/** The local dates of a week from its Monday: Monday to Friday unless told. */
export function weekDates(monday: string, days = 5): string[] {
  return Array.from({ length: days }, (_, i) => addDays(monday, i));
}

/** A roster shift, as far as the schedule reads one (Rostering's RosterShift). */
export interface ScheduleShift {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  place: string | null;
  account: string | null;
  name: string | null;
  uncovered: boolean;
}

/** One person's week on the schedule: their shifts on each date, in time order. */
export interface PersonWeek<S extends ScheduleShift = ScheduleShift> {
  account: string;
  name: string;
  days: { date: string; shifts: S[] }[];
}

/**
 * The week by person: everyone on the roster in the dates given, with their shifts on each date
 * (by its start in the roster's zone), people in name order. A shift nobody is on is left out:
 * the schedule shows who goes; what is uncovered is the roster's.
 */
export function weekByPerson<S extends ScheduleShift>(
  roster: { shifts: S[]; zone: string },
  dates: string[],
): PersonWeek<S>[] {
  const people = new Map<string, PersonWeek<S>>();
  for (const shift of roster.shifts) {
    if (shift.uncovered || !shift.account) continue;
    const date = dateIn(shift.startsAt, roster.zone);
    if (!dates.includes(date)) continue;
    let person = people.get(shift.account);
    if (!person) {
      person = {
        account: shift.account,
        name: shift.name ?? "",
        days: dates.map((d) => ({ date: d, shifts: [] })),
      };
      people.set(shift.account, person);
    }
    person.days.find((d) => d.date === date)?.shifts.push(shift);
  }
  const out = [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
  for (const p of out)
    for (const d of p.days) d.shifts.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return out;
}

/** A crew member's place on a visit, as the roster lists it (a shift of this object). */
export const ASSIGNMENT_OBJECT = "jobs.assignment";

/** A visit on the day, as its crew's places on the roster give it. */
export interface DayVisit<S extends ScheduleShift = ScheduleShift> {
  key: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  place: string | null;
  kind: string | null;
  /** Who is on it, each with their crew place (the roster's shift of it: its id is the place's). */
  crew: { account: string; name: string; placeId: string }[];
  shifts: S[];
}

/** One crew's day: the visits the same people go to together, in time order. */
export interface Run<S extends ScheduleShift = ScheduleShift> {
  key: string;
  crew: { account: string; name: string }[];
  visits: DayVisit<S>[];
}

/**
 * A day by person: the crew places on the roster that start on `date` (in the roster's zone), one
 * visit for the places at the same time and site, and one run for each person on them, a visit
 * with several people in each of theirs (the same visit), runs in order of their first visit. The roster says who is where; nothing here plans
 * the drives between (runs and routes wait for their own stage).
 */
export function runsOfDay<S extends ScheduleShift & { kind?: { name: string } | null }>(
  roster: { shifts: (S & { object: string })[]; zone: string },
  date: string,
): Run<S>[] {
  const visits = new Map<string, DayVisit<S>>();
  for (const shift of roster.shifts) {
    if (shift.object !== ASSIGNMENT_OBJECT || shift.uncovered || !shift.account) continue;
    if (dateIn(shift.startsAt, roster.zone) !== date) continue;
    const key = [shift.startsAt, shift.endsAt ?? "", shift.place ?? "", shift.title].join("|");
    let visit = visits.get(key);
    if (!visit) {
      visit = {
        key,
        title: shift.title,
        startsAt: shift.startsAt,
        endsAt: shift.endsAt,
        place: shift.place,
        kind: shift.kind?.name ?? null,
        crew: [],
        shifts: [],
      };
      visits.set(key, visit);
    }
    visit.crew.push({ account: shift.account, name: shift.name ?? "", placeId: shift.id });
    visit.shifts.push(shift);
  }
  const runs = new Map<string, Run<S>>();
  for (const visit of [...visits.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
    visit.crew.sort((a, b) => a.name.localeCompare(b.name));
    for (const person of visit.crew) {
      let run = runs.get(person.account);
      if (!run) {
        run = {
          key: person.account,
          crew: [{ account: person.account, name: person.name }],
          visits: [],
        };
        runs.set(person.account, run);
      }
      run.visits.push(visit);
    }
  }
  return [...runs.values()];
}

/** A visit as the crew's day reads it (x.jobs.myVisits). */
export interface MyVisit {
  id: string;
  starts: string | null;
  ends: string | null;
  state: string | null;
}

/** The visits a crew has not finished: booked, on the way or on site. */
const OPEN_FOR_CREW = new Set(["booked", "on_the_way", "on_site"]);

/**
 * The crew's day: their visits that start on `date` in `zone` (and any from before still under
 * way), in order; the one they are on or
 * going to next (the first not finished); and how many are done.
 */
export function myDayOf<V extends MyVisit>(
  visits: readonly V[],
  date: string,
  zone: string,
): { visits: V[]; current: V | null; done: number } {
  // A visit started on an earlier day and still under way (a late call-out past midnight) stays
  // on the day until it is finished.
  const underWay = (v: V) => v.state === "on_the_way" || v.state === "on_site";
  const today = visits
    .filter(
      (v) =>
        v.starts !== null &&
        (dateIn(v.starts, zone) === date || (underWay(v) && dateIn(v.starts, zone) < date)),
    )
    .sort((a, b) => (a.starts ?? "").localeCompare(b.starts ?? ""));
  return {
    visits: today,
    current: today.find((v) => OPEN_FOR_CREW.has(v.state ?? "")) ?? null,
    done: today.filter((v) => v.state === "done").length,
  };
}

// --- Hooks -------------------------------------------------------------------------------------------

export type { UseMutation, UseQuery } from "@composable-os/client";

/** The operations each hook calls (ADR 0453): a client that cannot back one does not get it. */
/** A visit type as the booking reads it. */
export interface VisitType {
  id: string;
  name: string;
  minutes: number | null;
  /** The way this type of work is priced (Jobs settings), when it says one. */
  pricing: Pricing | null;
}

/** The record.list input for the visit types, by name. */
export function visitTypes() {
  return {
    object: VISIT_TYPE_OBJECT,
    sort: { field: "name", direction: "asc" as const },
    limit: 200,
  };
}

/** A visit type record read into its fields. */
export function visitTypeOf(record: ListedRecord): VisitType {
  const minutes = Number(record.values.defaultMinutes);
  return {
    id: record.id,
    name: String(record.values.name ?? record.title ?? ""),
    minutes: Number.isFinite(minutes) && minutes > 0 ? minutes : null,
    pricing: pricingOf(record.values.pricing),
  };
}

/** A time a visit can be booked for: a start and an end, as instants. */
export interface Slot {
  key: string;
  startsAt: string;
  endsAt: string;
}

/**
 * The windows a visit can be booked in on a local date, in the zone: `hours` long, from `from`
 * until `to` o'clock. Who is free then is the host's answer when the visit is booked.
 */
export function bookingWindows(
  date: string,
  zone: string,
  { from = 7, to = 17, hours = 2 }: { from?: number; to?: number; hours?: number } = {},
): Slot[] {
  const out: Slot[] = [];
  for (let hour = from; hour + hours <= to; hour += hours) {
    out.push({
      key: `${date}T${String(hour).padStart(2, "0")}`,
      startsAt: momentAt(date, hour, 0, zone),
      endsAt: momentAt(date, hour + hours, 0, zone),
    });
  }
  return out;
}

/**
 * The request id the Book sheet sends with a booking: the same job, time and crew sent again find
 * the visit the first made. bookVisit and bookDays key it by the job already, so this names the
 * time, how many days when it is whole days, and who (a crew or a person, as the sheet's choice is
 * valued), within the 64 characters a request id has.
 */
export function bookingRequestId(startsAt: string, lead: string | null, days?: number): string {
  const at = Date.parse(startsAt);
  const when = Number.isFinite(at) ? at.toString(36) : startsAt.slice(0, 10);
  // An id's end is what tells it from another (a ULID's random part).
  return `book:${when}:${days ? `${days}d:` : ""}${(lead ?? "").slice(-40)}`;
}

/** The lengths a visit can be booked for, in minutes, with the visit type's own among them. */
export function visitLengths(usual: number | null): number[] {
  const set = new Set([30, 45, 60, 90, 120, 180, 240]);
  if (usual) set.add(usual);
  return [...set].sort((a, b) => a - b);
}

/**
 * Whether a visit is drawn done. A visit the crew marked done is; one still booked, on the way or
 * on site is not, however late it is. A booking with no visit record to say goes by the clock.
 */
export function visitIsDone(
  visit: Pick<Visit, "state"> | null | undefined,
  endsAt: string | null,
  now: string | null,
): boolean {
  if (visit?.state) return visit.state === "done";
  return now !== null && endsAt !== null && endsAt <= now;
}

/**
 * The visit a day's crew places are on: the one of `visits` at the same times (the places are its
 * shifts, copied from it by the host), else null.
 */
export function visitAt(
  at: { startsAt: string; endsAt: string | null; title?: string | null },
  visits: Visit[],
): Visit | null {
  const same = (a: string | null, b: string | null) =>
    a !== null && b !== null && Date.parse(a) === Date.parse(b);
  const found = visits.filter((v) => same(v.starts, at.startsAt) && same(v.ends, at.endsAt));
  return found.find((v) => v.title === at.title) ?? found[0] ?? null;
}

/** How many visits a job's overview lists; its Visits tab has them all. */
const VISIT_LINES = 5;
const VISIT_ENDED: Readonly<Record<string, string>> = { done: "done", missed: "missed" };

/**
 * A job's visits as its overview says them: those to come ("Mon 14 Dec, 8:00 am · Sam Lee"), or
 * the last ones there were when none is, and how many more there are. When more are open than fit,
 * the list starts at the next one, past any whose time has gone without being marked.
 */
export function visitLines(
  job: Pick<JobSummary, "visits" | "moreVisits">,
  names: ReadonlyMap<string, string>,
  now: number = Date.now(),
): { lines: { id: string; words: string }[]; more: string | null } {
  const live = job.visits.filter((v) => v.state !== "cancelled");
  const open = live.filter((v) => (VISIT_OPEN_STATES as readonly unknown[]).includes(v.state));
  // A crew still on site past the visit's end is there now, unless it was left unmarked for longer.
  const until = (v: (typeof open)[number]) =>
    Date.parse(v.ends ?? v.starts ?? "") + (v.state === "on_site" ? ON_SITE_OVER : 0);
  const next = open.findIndex((v) => until(v) >= now);
  const last = Math.max(0, open.length - VISIT_LINES);
  const from = next === -1 ? last : Math.min(next, last);
  const shown = open.length ? open.slice(from, from + VISIT_LINES) : live.slice(-VISIT_LINES);
  const lines = shown.map((visit) => {
    const crew = visit.crew
      .filter((c) => c.staff && c.state === "booked")
      .sort((a, b) => Number(b.lead) - Number(a.lead))
      .map((c) => names.get(c.staff ?? "") ?? "")
      .filter(Boolean);
    const at = formatDayTime(visit.starts, {
      weekday: "short",
      year: false,
      ...(visit.zone ? { zone: visit.zone } : {}),
    });
    const words = [at || visit.title, crew.join(", "), VISIT_ENDED[visit.state ?? ""]];
    return { id: visit.id, words: words.filter(Boolean).join(" · ") };
  });
  const rest = live.length - shown.length;
  return { lines, more: job.moreVisits ? "And more" : rest ? `And ${rest} more` : null };
}

/** The job photo object's name on the host, and how many a job's page shows. */
export const PHOTO_OBJECT = "jobs.photo";
export const PHOTOS_SHOWN = 100;

/** A photo as a job's page shows it: its file's id, and who took it and when. */
export interface JobPhoto {
  id: string;
  picture: string | null;
  words: string;
}

/** A photo record read into what the page shows: "Sam Lee · Mon 14 Dec, 9:10 am". */
export function jobPhotoOf(record: ListedRecord): JobPhoto {
  const v = record.values;
  const at =
    typeof v.takenAt === "string"
      ? formatDayTime(v.takenAt, { weekday: "short", year: false })
      : "";
  // A picture that did not say when it was taken has the time it was sent.
  const when = at && v.timeIs === "sent" ? `sent ${at}` : at;
  const by = typeof v.takenByName === "string" ? v.takenByName : "";
  return {
    id: record.id,
    picture: typeof v.picture === "string" && v.picture ? v.picture : null,
    words: [by, when].filter(Boolean).join(" · "),
  };
}

/** How many invoices a job's page shows. */
export const INVOICES_SHOWN = 100;

/** An invoice's state in words. */
const INVOICE_STATE_WORDS: Record<string, string> = {
  draft: "Draft",
  issued: "Issued",
  sent: "Sent",
  part_paid: "Part paid",
  paid: "Paid",
  credited: "Credited",
  void: "Void",
};

/** An invoice as a job's page shows it. */
export interface JobInvoice {
  id: string;
  /** Its number; a draft has none yet. */
  name: string;
  state: string;
  /** What it is due, while it is owed. */
  due: string;
  total: string;
}

/** An invoice record read into what the page shows. */
export function jobInvoiceOf(record: ListedRecord): JobInvoice {
  const v = record.values;
  const state = typeof v.state === "string" ? v.state : "";
  const owed = ["issued", "sent", "part_paid"].includes(state);
  const name = typeof v.number === "string" && v.number ? v.number : "Draft invoice";
  return {
    id: record.id,
    name: v.kind === "deposit" ? `${name} (deposit)` : name,
    state: INVOICE_STATE_WORDS[state] ?? state,
    due:
      owed && typeof v.dueOn === "string"
        ? formatDay(v.dueOn, { weekday: "short", year: false })
        : "",
    total: formatMinor(
      typeof v.total === "number" ? v.total : null,
      typeof v.currency === "string" ? v.currency : undefined,
    ),
  };
}

export const JOBS_HOOKS_CALL = {
  useVisits: ["record.list"],
  useOpenJobs: ["record.list"],
  useJobStages: ["record.list"],
  useVisitTypes: ["record.list"],
  useJobSummary: ["x.jobs.jobSummary"],
  useContacts: ["record.contacts"],
  useStaff: ["user.list"],
  useJobPhotos: ["record.list"],
  useJobInvoices: ["record.list"],
  useJobQuote: ["x.jobs.jobQuote"],
  useQuoteFor: ["x.jobs.quoteFor"],
  useCreateQuote: ["quote.create"],
  useSendQuote: ["quote.send"],
  useEnquire: ["x.jobs.enquire"],
  useBookVisit: ["x.jobs.bookVisit"],
  useBookDays: ["x.jobs.bookDays"],
  useCrewDays: ["x.jobs.crewDays"],
  useVisitsToArrange: ["x.jobs.visitsToArrange"],
  useOrders: ["record.list"],
  useCrews: ["record.list"],
  useCrewMembers: ["record.list"],
  useMoveVisit: ["x.jobs.moveVisit"],
  useMoveTimes: ["x.jobs.moveTimes"],
  useMoveMyVisit: ["x.jobs.moveMyVisit"],
  useCancelVisit: ["x.jobs.cancelVisit"],
  useAssignCrew: ["x.jobs.assignCrew"],
  useAssignCrewTeam: ["x.jobs.assignCrewTeam"],
  useRemoveCrew: ["x.jobs.removeCrew"],
  useMyVisits: ["x.jobs.myVisits"],
  useMyJob: ["x.jobs.myJob"],
  useMarkOnTheWay: ["x.jobs.markOnTheWay"],
  useMarkOnSite: ["x.jobs.markOnSite"],
  useMarkDone: ["x.jobs.markDone"],
  useAddMaterial: ["x.jobs.addMaterial"],
  useRemoveMaterial: ["x.jobs.removeMaterial"],
  useAddPhoto: ["x.jobs.addPhoto"],
  useRemovePhoto: ["x.jobs.removePhoto"],
  useWriteWorkDone: ["x.jobs.writeWorkDone"],
  useSettings: ["extensionSettings.list"],
  useSaveSettings: ["extensionSettings.update"],
  useCurrency: ["settings.get"],
  useRates: ["record.list"],
  useFixedPrices: ["record.list"],
  useSaveRate: ["record.update"],
} as const;

/**
 * Hooks for a React or React Native app: `const jobs = createJobsHooks({ useQuery, useMutation },
 * api)`. `api` is the client the screen's user holds; the hooks it cannot back are not there.
 */
export function createJobsHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, JOBS_HOOKS_CALL, (api: JobsClient) => allJobsHooks(react, api));
}

function allJobsHooks(react: { useQuery: UseQuery; useMutation: UseMutation }, api: JobsClient) {
  const { useQuery, useMutation } = react;
  return {
    /** The visits that start between two local dates (from inclusive, to exclusive) in a zone. */
    useVisits(input: { from: string; to: string; zone: string }, enabled = true) {
      return useQuery({
        ...api.query("record.list", visitsBetween(input.from, input.to, input.zone)),
        enabled,
      });
    },
    /** The open jobs, most recently changed first (the work orders list). */
    useOpenJobs() {
      return useQuery(api.query("record.list", openJobs()));
    },
    /** The pipeline stages in order, which the work orders list groups by. */
    useJobStages() {
      return useQuery(api.query("record.list", jobStages()));
    },
    /** The kinds of visit, by name: what a visit is booked as, and its usual length. */
    useVisitTypes() {
      return useQuery(api.query("record.list", visitTypes()));
    },
    /** One job for the office: its customer, site and visits with their crew. */
    useJobSummary(jobId: string | null) {
      return useQuery({
        ...api.query("x.jobs.jobSummary", { jobId: jobId ?? "" }),
        enabled: Boolean(jobId),
      });
    },
    /** Who a job names (its customer, its tenant), with their name and phone. */
    useContacts(jobId: string) {
      return useQuery(api.query("record.contacts", { object: JOB_OBJECT, id: jobId }));
    },
    /** The staff by name. */
    useStaff() {
      return useQuery(api.query("user.list", { fields: ["id", "name"], limit: 200 }));
    },
    /** The photos kept on a job, newest first. */
    useJobPhotos(jobId: string) {
      return useQuery(
        api.query("record.list", {
          object: PHOTO_OBJECT,
          filter: {
            and: [
              { field: "job", op: "eq", value: jobId },
              { field: "state", op: "neq", value: "removed" },
            ],
          },
          sort: { field: "takenAt", direction: "desc" },
          limit: PHOTOS_SHOWN,
        }),
      );
    },
    /** The invoices about a job, newest first. */
    useJobInvoices(jobId: string) {
      return useQuery(
        api.query("record.list", {
          object: "invoice",
          filter: {
            and: [
              { field: "aboutObject", op: "eq", value: JOB_OBJECT },
              { field: "aboutId", op: "eq", value: jobId },
            ],
          },
          sort: { field: "createdAt", direction: "desc" },
          limit: INVOICES_SHOWN,
        }),
      );
    },
    /** A job's quote as it stands, and every quote about the job. */
    useJobQuote(jobId: string) {
      return useQuery(api.query("x.jobs.jobQuote", { jobId }));
    },
    /** What a quote for the job would say, while it has none: the input of `quote.create`. */
    useQuoteFor(jobId: string, enabled = true) {
      return useQuery({ ...api.query("x.jobs.quoteFor", { jobId }), enabled });
    },
    useCreateQuote() {
      return useMutation(api.mutation("quote.create"));
    },
    useSendQuote() {
      return useMutation(api.mutation("quote.send"));
    },
    /** A new job, with its customer and site when they are new (the New job form). */
    useEnquire() {
      return useMutation(api.mutation("x.jobs.enquire"));
    },
    /** Book a visit with its crew; refused whole when anyone would be in two places at once. */
    useBookVisit() {
      return useMutation(api.mutation("x.jobs.bookVisit"));
    },
    /** Book a job for whole days, one visit a day; refused whole when any day clashes. */
    useBookDays() {
      return useMutation(api.mutation("x.jobs.bookDays"));
    },
    /** What is still to book: visits with nobody on them, and jobs with no visit. */
    useVisitsToArrange() {
      return useQuery(api.query("x.jobs.visitsToArrange", {}));
    },
    /** The work orders' details (their number and spending limit), newest first. */
    useOrders() {
      return useQuery(
        api.query("record.list", {
          object: ORDER_OBJECT,
          sort: { field: "createdAt", direction: "desc" },
          limit: 200,
        }),
      );
    },
    /** The crews: the rows of the schedule. */
    useCrews() {
      return useQuery(api.query("record.list", { object: CREW_TEAM_OBJECT, limit: 200 }));
    },
    /** Who is usually on each crew. */
    useCrewMembers() {
      return useQuery(api.query("record.list", { object: CREW_MEMBER_OBJECT, limit: 200 }));
    },
    /**
     * Who of each crew does not work each day a visit would start, by their usual hours, before
     * it is booked. Asked only with crews and days to ask about.
     */
    useCrewDays(crewTeamIds: string[], starts: string[], zone: string, enabled = true) {
      return useQuery({
        ...api.query("x.jobs.crewDays", { crewTeamIds, starts, zone }),
        enabled: enabled && crewTeamIds.length > 0 && starts.length > 0,
      });
    },
    /**
     * The times a visit can move to on a day, for its whole crew; with `check`, what a time of
     * the caller's own goes against. Asked only once there is a visit and a day.
     */
    useMoveTimes(visitId: string | null, date: string, check?: string | null) {
      return useQuery({
        ...api.query("x.jobs.moveTimes", {
          visitId: visitId ?? "",
          date,
          ...(check ? { check } : {}),
        }),
        enabled: Boolean(visitId && date),
      });
    },
    /** Move a visit and its crew to another time. */
    useMoveVisit() {
      return useMutation(api.mutation("x.jobs.moveVisit"));
    },
    /** A tradie moves a visit they are on, to a time `moveTimes` offered. */
    useMoveMyVisit() {
      return useMutation(api.mutation("x.jobs.moveMyVisit"));
    },
    /** Cancel a visit that has not happened (a booking's undo). */
    useCancelVisit() {
      return useMutation(api.mutation("x.jobs.cancelVisit"));
    },
    /** Put someone on a visit. */
    useAssignCrew() {
      return useMutation(api.mutation("x.jobs.assignCrew"));
    },
    /** Put a crew on a visit: its people who work that day, all of them or none. */
    useAssignCrewTeam() {
      return useMutation(api.mutation("x.jobs.assignCrewTeam"));
    },
    /** Take someone off a visit. */
    useRemoveCrew() {
      return useMutation(api.mutation("x.jobs.removeCrew"));
    },
    /** The caller's own visits from today, soonest first (the crew's day). */
    useMyVisits(days = 1) {
      return useQuery(api.query("x.jobs.myVisits", { days }));
    },
    /** A job as the crew sees it, once one is open. */
    useMyJob(jobId: string | null) {
      return useQuery({
        ...api.query("x.jobs.myJob", { jobId: jobId ?? "" }),
        enabled: Boolean(jobId),
      });
    },
    /** The crew sets off for a visit. */
    useMarkOnTheWay() {
      return useMutation(api.mutation("x.jobs.markOnTheWay"));
    },
    /** The crew has arrived. */
    useMarkOnSite() {
      return useMutation(api.mutation("x.jobs.markOnSite"));
    },
    /** The visit's work is finished. */
    useMarkDone() {
      return useMutation(api.mutation("x.jobs.markDone"));
    },
    /** What was done on a job, in words the customer reads. */
    useWriteWorkDone() {
      return useMutation(api.mutation("x.jobs.writeWorkDone"));
    },
    /** A part used on a job, as a line the office prices. */
    useAddMaterial() {
      return useMutation(api.mutation("x.jobs.addMaterial"));
    },
    /** Take back a part I recorded on a job by mistake, while the office has not approved it. */
    useRemoveMaterial() {
      return useMutation(api.mutation("x.jobs.removeMaterial"));
    },
    /** Put a picture I have just uploaded on a visit. Send `requestId`, the same again on a retry. */
    useAddPhoto() {
      return useMutation(api.mutation("x.jobs.addPhoto"));
    },
    /** Take a photo I added off a visit; its picture is deleted. */
    useRemovePhoto() {
      return useMutation(api.mutation("x.jobs.removePhoto"));
    },
    /** Jobs settings: the pack's settings, each with its value. */
    useSettings() {
      return useQuery(api.query("extensionSettings.list", { extension: "jobs" }));
    },
    /** Jobs settings: change some of the settings; the host checks each value. */
    useSaveSettings() {
      return useMutation(api.mutation("extensionSettings.update"));
    },
    /** The currency prices are in (the business's base currency). */
    useCurrency() {
      return useQuery(api.query("settings.get", {}));
    },
    /** The charge-out rates, by name. */
    useRates() {
      return useQuery(
        api.query("record.list", {
          object: RATE_OBJECT,
          sort: { field: "name", direction: "asc" },
          limit: 100,
        }),
      );
    },
    /** The fixed prices of the types of work that have one. */
    useFixedPrices() {
      return useQuery(api.query("record.list", { object: PRICE_OBJECT, limit: 200 }));
    },
    /** Change a rate's price an hour. */
    useSaveRate() {
      return useMutation(api.mutation("record.update"));
    },
  };
}

/** Every hook the pack has, as a block names the ones it uses (a holding client gives those it may call). */
export type JobsHooks = ReturnType<typeof allJobsHooks>;

export * from "./crews.ts";
export * from "./new-job.ts";
export * from "./pricing.ts";
export * from "./settings.ts";
export * from "./texts.ts";
