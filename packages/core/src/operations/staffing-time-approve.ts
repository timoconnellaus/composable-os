// Differences from the roster and approval of time entries (stage 58 step 2, ADR 0851). An
// approver (whoever rosters, `rostering:manage`, decision 12) reads what waits and the
// differences, approves an entry as it is or changed (the recorded times kept beside), rejects it
// saying why, reopens an approved one while its pay period is open, and enters time for someone
// (it waits, and is never approved by the host). Nobody approves, rejects or reopens their own
// entry, except an admin when nobody else may approve. A person reads their own waiting entries
// and differences. Entries that match their shift within the tolerance are approved by the host
// as they are finished or entered (operations/staffing-time.ts, `hostApproves`).
//
// Tool-only, as every staffing operation (ADR 0621), and a person's at the screen: the calling
// tool `humanOnly` and the verified caller a person, never an assistant or MCP, whatever is
// granted. No note, reason or time reaches the audit log (redacted; summaries name the entries);
// the person is told when their time is rejected or approved changed, never why in the notice.

import { flag } from "@composable-os/db";
import { z } from "zod";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import { newId } from "../ids.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { isTimezone } from "../settings.ts";
import { whenOf } from "../staffing/offers.ts";
import {
  actingAccount,
  holdsPackPermission,
  mayRoster,
  packPermissionHolders,
  queueNotice,
  rosterers,
} from "../staffing/rosterers.ts";
import {
  addDays,
  type Difference,
  differencesOf,
  ENTRY_MAX_HOURS,
  guarded,
  isoOf,
  overlapOf,
  RANGE_MAX_DAYS,
  recordTime,
  resolveAgainst,
  type StoredEntry,
  secondsOf,
} from "../staffing/time.ts";
import { localParts } from "../time/local.ts";
import { instantOf, requireAccount } from "./staffing.ts";
import {
  assertPeriodOpen,
  assertTimeCall,
  checkEntered,
  entrySchema,
  itemOf,
  rowOf,
  type TimeCall,
  unchanged,
  zones,
} from "./staffing-time.ts";

const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "a local date and time, YYYY-MM-DDTHH:MM");
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a date, YYYY-MM-DD");
const entityId = z.string().min(1).max(64);
const why = z.string().min(1).max(200);
const againstRef = z.object({ object: z.string().min(1).max(81), id: z.string().min(1).max(64) });
/** The most entries one approval covers. */
export const APPROVE_MAX = 100;

// --- Who calls ------------------------------------------------------------------------------------

/**
 * The `readers` permissions of the `workedOn` objects (by registry name), for approval where no
 * pack declares the roster's rules (stage 58 step 7): a crew place's own, as declared.
 */
const readersOf = (object: string | null) =>
  object ? (getObject(object)?.workedOn?.readers ?? null) : null;

/** The `workedOn` objects whose `readers` the caller holds. */
async function heldObjects(ctx: HandlerContext): Promise<string[]> {
  const me = actingAccount(ctx);
  const out: string[] = [];
  const held = new Map<string, boolean>();
  for (const o of listObjects()) {
    const readers = o.workedOn?.readers;
    if (!readers) continue;
    if (!held.has(readers)) held.set(readers, await holdsPackPermission(ctx.db, me, readers));
    if (held.get(readers)) out.push(o.name);
  }
  return out;
}

/**
 * Refuses a caller who does not approve time: where a pack declares the roster's rules, anyone
 * who does not roster (decision 12); where none does (step 7), anyone who holds the `readers`
 * permission of no `workedOn` object, and, given the entries, of any one entry's object.
 */
async function assertApprover(
  ctx: HandlerContext,
  call: TimeCall,
  what: string,
  entries?: readonly StoredEntry[],
): Promise<void> {
  const refuse = () =>
    new ForbiddenError(`Only someone who approves time may ${what}.`, { rule: "rostering" });
  if (call.rostering) {
    if (!(await mayRoster(ctx))) throw refuse();
    return;
  }
  const held = await heldObjects(ctx);
  if (!held.length) throw refuse();
  for (const e of entries ?? []) {
    if (!e.against_object || !held.includes(e.against_object)) throw refuse();
  }
}

/**
 * Nobody decides their own time (decision 12), except an admin when nobody else may approve: then
 * it is approved by themselves, and the entry says so. Where no pack declares the roster's rules,
 * "anybody else" is another holder of the entries' objects' `readers`.
 */
async function assertNotOwn(
  ctx: HandlerContext,
  call: TimeCall,
  entries: readonly StoredEntry[],
): Promise<void> {
  const me = actingAccount(ctx);
  if (!entries.some((e) => e.account_id === me)) return;
  const role = await ctx.db
    .selectFrom("core_user")
    .select("role")
    .where("id", "=", me)
    .executeTakeFirst();
  const readers = [
    ...new Set(
      entries.flatMap((e) => {
        const r = e.account_id === me ? readersOf(e.against_object) : null;
        return r ? [r] : [];
      }),
    ),
  ];
  const others = call.rostering
    ? (await rosterers(ctx.db)).filter((r) => r !== me)
    : await packPermissionHolders(ctx.db, readers, me);
  if (role?.role === "admin" && others.length === 0) return;
  throw new ForbiddenError("Nobody approves their own time: someone else who approves time does.", {
    rule: "own_time",
  });
}

/**
 * Whose time a read covers: anyone's (or one person's) for an approver, the caller's otherwise.
 * Where no pack declares the roster's rules, a holder of `workedOn` objects' `readers` reads the
 * entries against those objects (`objects`), and no one else's.
 */
async function readerOf(
  ctx: HandlerContext,
  call: TimeCall,
  account: string | undefined,
): Promise<{ account?: string; objects?: string[] }> {
  const me = actingAccount(ctx);
  if (call.rostering && (await mayRoster(ctx))) return account ? { account } : {};
  if (!call.rostering) {
    const objects = await heldObjects(ctx);
    if (objects.length) return { ...(account ? { account } : {}), objects };
  }
  if (account !== undefined && account !== me) {
    throw new ForbiddenError("You read your own time only.", { rule: "rostering" });
  }
  return { account: me };
}

/** A read's local dates: `to` defaults to today, `from` to RANGE_MAX_DAYS before it. */
async function rangeOf(ctx: HandlerContext, input: { from?: string; to?: string }) {
  const { org } = await zones(ctx);
  const to = input.to ?? localParts(Date.parse(ctx.now), org).date;
  const from = input.from ?? addDays(to, -(RANGE_MAX_DAYS - 1));
  if (to < from) throw new ValidationError("`to` is on or after `from`", { field: "to" });
  if (addDays(from, RANGE_MAX_DAYS - 1) < to) {
    throw new ValidationError(`At most ${RANGE_MAX_DAYS} days at a time`, { field: "to" });
  }
  return { from, to };
}

/** Refuses an entry of `account` overlapping another of theirs, naming it. */
async function assertFree(
  ctx: HandlerContext,
  account: string,
  starts: number,
  ends: number,
  except?: string,
): Promise<void> {
  const other = await overlapOf(ctx.db, account, starts, ends, except);
  if (!other) return;
  throw new ConflictError(
    `This overlaps another of their entries (${await whenOf(ctx, other.starts, null)}), so nothing was changed.`,
    {
      rule: "time_overlap",
      entry: other.id,
      startsAt: isoOf(other.starts),
      endsAt: other.ends === null ? null : isoOf(other.ends),
    },
  );
}

/** The entries `ids`, every one of them, or not found. */
async function entriesOf(ctx: HandlerContext, ids: readonly string[]): Promise<StoredEntry[]> {
  const rows = await ctx.db
    .selectFrom("core_time_entry")
    .selectAll()
    .where("id", "in", jsonList([...ids]))
    .execute();
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => {
    const row = byId.get(id);
    if (!row) throw new NotFoundError("time entry", id);
    return row;
  });
}

/** Refuses deciding an entry that is not waiting, saying what it is. */
function assertWaiting(entry: StoredEntry): void {
  if (entry.state === "waiting") return;
  const finishMissing = entry.state === "open" && flag(entry.finish_missing);
  throw new ConflictError(
    finishMissing
      ? "This entry's finish is missing: the person enters it before it can be approved."
      : entry.state === "open"
        ? "This entry is still open: it is approved once it is finished."
        : entry.state === "approved"
          ? "This entry is already approved: reopen it first."
          : "This entry was sent back: the person corrects it first.",
    {
      rule: finishMissing ? "finish_missing" : "time_not_waiting",
      entry: entry.id,
      state: entry.state,
    },
  );
}

/** The locked (or locking) pay periods over `lo`..`hi` (unix seconds), read once. */
async function lockedOver(ctx: HandlerContext, lo: number, hi: number) {
  const periods = await ctx.db
    .selectFrom("core_pay_period")
    .select(["starts", "ends"])
    .where("state", "in", ["locking", "locked"])
    .where("ends", ">", lo)
    .where("starts", "<=", hi)
    .execute();
  return (seconds: number) => periods.some((p) => p.starts <= seconds && p.ends > seconds);
}

function lockedRefusal(): ConflictError {
  return new ConflictError(
    "This is inside a locked pay period, so nothing was changed. Whoever handles pay reopens the period first.",
    { rule: "pay_period_locked" },
  );
}

// --- Shapes ---------------------------------------------------------------------------------------

// The differences say nothing about why (the spec): no note, and no approver's reason.
const differenceEntrySchema = entrySchema.omit({
  note: true,
  rejectedWhy: true,
  reopenedWhy: true,
});

const differenceSchema = z.object({
  account: z.string(),
  name: z.string(),
  entry: differenceEntrySchema.nullable().describe("null for a shift with nothing recorded"),
  shift: z
    .object({
      object: z.string(),
      id: z.string(),
      title: z.string(),
      startsAt: z.string(),
      endsAt: z.string(),
    })
    .nullable()
    .describe("The shift as rostered, or null for time with no live shift of theirs"),
  startMinutes: z
    .number()
    .int()
    .nullable()
    .describe("Whole minutes it started after the shift (negative: before)"),
  finishMinutes: z
    .number()
    .int()
    .nullable()
    .describe("Whole minutes it finished after the shift (negative: before)"),
  matches: z.boolean().describe("Within the tolerance at both ends"),
  notRecorded: z.boolean().describe("A past shift of someone counted by time with no entry"),
  unrostered: z.boolean().describe("An entry with no live shift of theirs: a job or other work"),
  long: z.boolean().describe("An entry over 12 hours"),
});

const differencesOutput = z.object({
  from: z.string(),
  to: z.string(),
  /** The tolerance in minutes (Rostering's setting, 5 by default). */
  tolerance: z.number().int(),
  items: z.array(differenceSchema),
});

const out = (from: string, to: string, d: { tolerance: number; items: Difference[] }) => ({
  from,
  to,
  tolerance: d.tolerance,
  items: d.items.map((item) => {
    if (!item.entry) return { ...item, entry: null };
    const { note: _note, rejectedWhy: _rejected, reopenedWhy: _reopened, ...entry } = item.entry;
    return { ...item, entry };
  }),
});

// What waits is what an approver decides: the person's note and why it was reopened are part of
// it (read by the approvers and the person only).
const waitingOutput = differencesOutput.extend({
  items: z.array(differenceSchema.extend({ entry: entrySchema.nullable() })),
});

// --- Reads ----------------------------------------------------------------------------------------

export const staffingTimeWaiting = defineOperation({
  name: "staffing.time.waiting",
  description:
    "Tool-only (a shipped pack's tool): time entries waiting for an approver, dated from `from` " +
    "to `to` (local dates, default the last 62 days; at most 62), each beside its shift: minutes " +
    "started and finished early or late, within the tolerance or not, unrostered (a job, other " +
    "work), over 12 hours. An approver reads everyone's (or one account's); anyone else reads " +
    "their own only. A person at the screen. Read-only.",
  input: z.object({
    from: localDate.optional(),
    to: localDate.optional(),
    account: entityId.optional(),
  }),
  output: waitingOutput,
  permission: "records:read",
  risk: "read",
  toolOnly: true,
  mcp: { expose: false },
  auditReads: true,
  auditSummary: (output) => ({ entries: output.items.length }),
  async handler(input, ctx) {
    const call = await assertTimeCall(ctx, "staffing.time.waiting");
    const reader = await readerOf(ctx, call, input.account);
    const { from, to } = await rangeOf(ctx, input);
    const found = await differencesOf(ctx, {
      from,
      to,
      ...reader,
      states: ["waiting"],
      notRecorded: false,
    });
    return { from, to, tolerance: found.tolerance, items: found.items };
  },
});

export const staffingTimeDifferences = defineOperation({
  name: "staffing.time.differences",
  description:
    "Tool-only (a shipped pack's tool): the roster beside what was recorded, from `from` to `to` " +
    "(local dates of each start, at most 62 days): each entry with the minutes it started and " +
    "finished early or late against its shift and whether that is within the tolerance; " +
    "unrostered entries (a job, other work); entries over 12 hours; and each past shift of " +
    "someone counted by time with nothing recorded on it (not recorded). An approver reads " +
    "everyone's (or one account's); anyone else reads their own only. Nothing about why. A " +
    "person at the screen. Read-only.",
  input: z.object({ from: localDate, to: localDate, account: entityId.optional() }),
  output: differencesOutput,
  permission: "records:read",
  risk: "read",
  toolOnly: true,
  mcp: { expose: false },
  auditReads: true,
  auditSummary: (output) => ({ items: output.items.length }),
  async handler(input, ctx) {
    const call = await assertTimeCall(ctx, "staffing.time.differences");
    const reader = await readerOf(ctx, call, input.account);
    const { from, to } = await rangeOf(ctx, input);
    const found = await differencesOf(ctx, { from, to, ...reader });
    return out(from, to, found);
  },
});

// --- Approve, reject, reopen ----------------------------------------------------------------------

const changeInput = z.object({
  id: entityId,
  startsAt: localDateTime.optional(),
  endsAt: localDateTime.optional(),
  zone: z.string().min(1).max(64).optional(),
  breakMinutes: z.number().int().min(0).max(600).optional(),
});

export const staffingTimeApprove = defineOperation({
  name: "staffing.time.approve",
  description:
    "Tool-only (a shipped pack's tool): approve time entries that wait (ids, up to 100), as they " +
    "are or, for those named in `changes`, changed: startsAt and endsAt (local date-times in " +
    "zone, the entry's own if left out) and the break minutes. The times as recorded are kept " +
    "beside the approved ones. Whoever approves time, never their own entries. All or none: an " +
    "entry changed meanwhile fails the whole call. The person is told when their time was " +
    "approved changed. Returns the approved entries.",
  input: z.object({
    ids: z.array(entityId).min(1).max(APPROVE_MAX),
    changes: z.array(changeInput).max(APPROVE_MAX).optional(),
  }),
  output: z.object({ approved: z.array(entrySchema) }),
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  mcp: { expose: false },
  redact: ["changes"],
  auditSummary: (output) => ({
    entries: output.approved.map((e) => e.id),
    changed: output.approved.filter((e) => e.recorded !== null).length,
  }),
  async handler(input, ctx) {
    const call = await assertTimeCall(ctx, "staffing.time.approve");
    await assertApprover(ctx, call, "approve time");
    const ids = [...new Set(input.ids)];
    const changes = new Map<string, z.infer<typeof changeInput>>();
    for (const c of input.changes ?? []) {
      if (!ids.includes(c.id)) {
        throw new ValidationError("A change names an entry that is not being approved", {
          field: "changes",
        });
      }
      if (changes.has(c.id)) {
        throw new ValidationError("One change an entry", { field: "changes" });
      }
      changes.set(c.id, c);
    }
    const entries = await entriesOf(ctx, ids);
    await assertApprover(ctx, call, "approve time", entries);
    for (const e of entries) assertWaiting(e);
    await assertNotOwn(ctx, call, entries);
    const { org } = await zones(ctx);
    const me = actingAccount(ctx);
    const now = secondsOf(ctx.now);

    // The new times of each entry changed, checked as entered time is, less the days back (an
    // approver corrects what was recorded, however long ago, until the period is locked).
    const planned = new Map<string, Partial<StoredEntry>>();
    for (const e of entries) {
      const c = changes.get(e.id);
      if (!c || e.ends === null) continue;
      if (c.startsAt === undefined && c.endsAt === undefined && c.breakMinutes === undefined) {
        throw new ValidationError("A change names a start, a finish or a break", {
          field: "changes",
        });
      }
      const checked = c.zone ?? e.zone;
      if (!isTimezone(checked)) {
        throw new ValidationError(`${checked} is not a time zone`, { field: "zone" });
      }
      const starts = c.startsAt !== undefined ? instantOf(c.startsAt, checked) : e.starts;
      const ends = c.endsAt !== undefined ? instantOf(c.endsAt, checked) : e.ends;
      const breakMins = c.breakMinutes ?? e.break_minutes;
      if (starts === e.starts && ends === e.ends && breakMins === e.break_minutes) continue;
      if (!(ends > starts)) {
        throw new ValidationError("An entry must finish after it starts", { field: "changes" });
      }
      if (ends - starts > ENTRY_MAX_HOURS * 3600) {
        throw new ValidationError(`One entry is at most ${ENTRY_MAX_HOURS} hours`, {
          field: "changes",
        });
      }
      if (ends > now) {
        throw new ValidationError("An approved entry has finished", { field: "changes" });
      }
      if (breakMins * 60 >= ends - starts) {
        throw new ValidationError("The break must be shorter than the time worked", {
          field: "changes",
        });
      }
      if (starts !== e.starts || ends !== e.ends) {
        await assertFree(ctx, e.account_id, starts, ends, e.id);
      }
      planned.set(e.id, {
        starts,
        ends,
        break_minutes: breakMins,
        zone: checked,
        local_date: localParts(starts * 1000, org).date,
        // The first times recorded stay beside, however often it is approved changed.
        recorded_starts: e.recorded_starts ?? e.starts,
        recorded_ends: e.recorded_ends ?? e.ends,
        recorded_break_minutes: e.recorded_break_minutes ?? e.break_minutes,
      });
    }

    const instants = entries.flatMap((e) => [e.starts, planned.get(e.id)?.starts ?? e.starts]);
    const locked = await lockedOver(ctx, Math.min(...instants), Math.max(...instants));
    if (instants.some(locked)) throw lockedRefusal();

    const approved = [];
    for (const e of entries) {
      const set = {
        ...planned.get(e.id),
        state: "approved" as const,
        approved_by: me,
        approved_at: ctx.now,
        reopened_why: null,
        updated_at: ctx.now,
      };
      // Guarded on the entry exactly as it was read: one corrected, withdrawn or decided a moment
      // before fails the whole approval rather than approve what the approver did not see.
      ctx.write(
        ...guarded(
          ctx.db,
          ctx.db
            .updateTable("core_time_entry")
            .set(set)
            .where((eb) => unchanged(eb, e)),
        ),
      );
      approved.push(await itemOf(ctx, e.id, rowOf({ ...set, id: e.id }, e)));
    }

    // The person is told once when their time was approved changed (not why, not the times).
    const changedFor = new Map<string, number>();
    for (const e of entries) {
      if (planned.has(e.id)) changedFor.set(e.account_id, (changedFor.get(e.account_id) ?? 0) + 1);
    }
    // Never who approved, never the times: the person reads them in My time.
    for (const [account, n] of changedFor) {
      await queueNotice(ctx, {
        to: [account],
        title: "Your recorded time was approved with changes",
        body: `${n === 1 ? "An entry" : `${n} entries`} of yours ${n === 1 ? "was" : "were"} approved with changed times. See them in My time.`,
        humanOnly: true,
      });
    }
    return { approved };
  },
});

export const staffingTimeReject = defineOperation({
  name: "staffing.time.reject",
  description:
    "Tool-only (a shipped pack's tool): send back a time entry that waits, saying why (seen by " +
    "the person and whoever approves time). The person is told, corrects it and it waits again. " +
    "Whoever approves time, never their own entries. Returns the entry.",
  input: z.object({ id: entityId, why }),
  output: z.object({ entry: entrySchema }),
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  mcp: { expose: false },
  redact: ["why"],
  auditSummary: (output) => ({ entry: output.entry.id, account: output.entry.account }),
  async handler(input, ctx) {
    const call = await assertTimeCall(ctx, "staffing.time.reject");
    await assertApprover(ctx, call, "send back time");
    const [entry] = (await entriesOf(ctx, [input.id])) as [StoredEntry];
    await assertApprover(ctx, call, "send back time", [entry]);
    assertWaiting(entry);
    await assertNotOwn(ctx, call, [entry]);
    await assertPeriodOpen(ctx, entry.starts);
    const set = {
      state: "rejected" as const,
      rejected_why: input.why,
      // From now on an approver decides it: the host never approves it on a match, and its person
      // corrects it rather than withdraw it and enter it again.
      held: "approver" as const,
      reopened_why: null,
      updated_at: ctx.now,
    };
    ctx.write(
      ...guarded(
        ctx.db,
        ctx.db
          .updateTable("core_time_entry")
          .set(set)
          .where((eb) => unchanged(eb, entry)),
      ),
    );
    await queueNotice(ctx, {
      to: [entry.account_id],
      title: "Your recorded time was sent back",
      body: "An approver sent back an entry of your time. See which, and why, and correct it in My time.",
      humanOnly: true,
    });
    return { entry: await itemOf(ctx, entry.id, rowOf({ ...set, id: entry.id }, entry)) };
  },
});

export const staffingTimeReopen = defineOperation({
  name: "staffing.time.reopen",
  description:
    "Tool-only (a shipped pack's tool): reopen an approved time entry, saying why, while its pay " +
    "period is open: it waits again (the host does not approve it on a match while reopened). " +
    "Whoever approves time, never their own entries. Returns the entry.",
  input: z.object({ id: entityId, why }),
  output: z.object({ entry: entrySchema }),
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  mcp: { expose: false },
  redact: ["why"],
  auditSummary: (output) => ({ entry: output.entry.id, account: output.entry.account }),
  async handler(input, ctx) {
    const call = await assertTimeCall(ctx, "staffing.time.reopen");
    await assertApprover(ctx, call, "reopen time");
    const [entry] = (await entriesOf(ctx, [input.id])) as [StoredEntry];
    await assertApprover(ctx, call, "reopen time", [entry]);
    if (entry.state !== "approved") {
      throw new ConflictError("Only an approved entry is reopened.", {
        rule: "time_not_approved",
        entry: entry.id,
        state: entry.state,
      });
    }
    await assertNotOwn(ctx, call, [entry]);
    await assertPeriodOpen(ctx, entry.starts);
    const set = {
      state: "waiting" as const,
      approved_by: null,
      approved_at: null,
      reopened_why: input.why,
      held: "approver" as const,
      updated_at: ctx.now,
    };
    ctx.write(
      ...guarded(
        ctx.db,
        ctx.db
          .updateTable("core_time_entry")
          .set(set)
          .where((eb) => unchanged(eb, entry)),
      ),
    );
    return { entry: await itemOf(ctx, entry.id, rowOf({ ...set, id: entry.id }, entry)) };
  },
});

// --- Entered for someone --------------------------------------------------------------------------

export const staffingTimeEnterFor = defineOperation({
  name: "staffing.time.enterFor",
  description:
    "Tool-only (a shipped pack's tool): enter time someone else worked (they forgot, or have no " +
    "phone), saying why: account, startsAt and endsAt (local date-times in zone, the " +
    "organisation's if left out), the unpaid break minutes, and what it was against (one of " +
    "their shifts, a job, or null for other work). Up to the setting's days back, never in a " +
    "locked pay period. It waits, never approved by the host on a match; whoever entered it may " +
    "approve it (it is not their own time). Whoever approves time. Returns the entry.",
  input: z.object({
    account: entityId,
    startsAt: localDateTime,
    endsAt: localDateTime,
    zone: z.string().min(1).max(64).optional(),
    breakMinutes: z.number().int().min(0).max(600).optional(),
    against: againstRef.nullable().optional(),
    note: z.string().max(500).optional(),
    why,
  }),
  output: z.object({ id: z.string(), entry: entrySchema }),
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  mcp: { expose: false },
  redact: ["note", "why"],
  auditSummary: (output) => ({ id: output.id, account: output.entry.account }),
  async handler(input, ctx) {
    const call = await assertTimeCall(ctx, "staffing.time.enterFor");
    await assertApprover(ctx, call, "enter time for someone else");
    const me = actingAccount(ctx);
    if (input.account === me) {
      throw new ValidationError("Enter your own time with staffing.time.enter", {
        field: "account",
        rule: "own_time",
      });
    }
    await requireAccount(ctx, input.account);
    const { org, zone } = await zones(ctx, input.zone);
    const starts = instantOf(input.startsAt, zone);
    const ends = instantOf(input.endsAt, zone);
    const breakMins = input.breakMinutes ?? 0;
    const date = await checkEntered(ctx, starts, ends, breakMins, org);
    const against = input.against ? await resolveAgainst(ctx, input.account, input.against) : null;
    // Where no pack declares the roster's rules, time is entered against a job whose readers the
    // caller holds, never as other work (nobody would approve it).
    if (!call.rostering) {
      await assertApprover(ctx, call, "enter time for someone else", [
        { against_object: against?.object ?? null } as StoredEntry,
      ]);
    }
    await assertFree(ctx, input.account, starts, ends);
    const id = newId("timeEntry");
    const values = {
      id,
      account_id: input.account,
      starts,
      ends,
      break_minutes: breakMins,
      zone,
      local_date: date,
      against_object: against?.object ?? null,
      against_record: against?.id ?? null,
      how: "by_approver" as const,
      how_why: input.why,
      held: "person" as const,
      state: "waiting" as const,
      note: input.note || null,
      made_by: me,
      created_at: ctx.now,
      updated_at: ctx.now,
    };
    ctx.write(ctx.db.insertInto("core_time_entry").values(values));
    return { id, entry: await itemOf(ctx, id, rowOf(values)) };
  },
});

// --- A record's time (stage 58 step 7) -----------------------------------------------------------

export const staffingTimeForRecord = defineOperation({
  name: "staffing.time.forRecord",
  description:
    "Tool-only (the tool of the pack that declares the object's workedOn): the time recorded " +
    "against one record (a job), and against each crew place whose partOf leads to it now: " +
    "each entry's person (name), local date, minutes and state, and the total of approved " +
    "minutes. Waiting and rejected entries are listed, never totalled. No note, reason or " +
    "approver. For a person holding the object's readers permission, never an assistant. " +
    "Read-only.",
  input: z.object({ object: z.string().min(1).max(81), id: entityId }),
  output: z.object({
    object: z.string(),
    id: z.string(),
    items: z.array(
      z.object({
        id: z.string(),
        account: z.string(),
        name: z.string(),
        localDate: z.string(),
        minutes: z
          .number()
          .int()
          .nullable()
          .describe("Whole minutes less the break; null while open"),
        state: z.enum(["open", "waiting", "approved", "rejected"]),
        against: z
          .object({ object: z.string(), id: z.string() })
          .describe("The record itself, or a crew place counting to it"),
      }),
    ),
    approvedMinutes: z.number().int().describe("The total of the approved entries' minutes"),
  }),
  permission: "records:read",
  risk: "read",
  toolOnly: true,
  mcp: { expose: false },
  auditReads: true,
  auditSummary: (output) => ({
    object: output.object,
    id: output.id,
    entries: output.items.length,
  }),
  async handler(input, ctx) {
    await assertTimeCall(ctx, "staffing.time.forRecord");
    const object = getObject(input.object);
    const declared = object?.workedOn;
    if (!object || !declared) {
      throw new ValidationError(`${input.object} is not something time is recorded against`, {
        field: "object",
        rule: "not_worked_on",
      });
    }
    // Through the declaring pack's own tool, for a person holding its readers permission.
    if (ctx.extension?.id !== object.extension) {
      throw new ForbiddenError("A record's time is read through its own pack's tools.", {
        rule: "other_pack",
      });
    }
    if (!(await holdsPackPermission(ctx.db, actingAccount(ctx), declared.readers))) {
      throw new ForbiddenError("Only someone who reads this time may read it.", {
        rule: "readers",
      });
    }
    const items = await recordTime(ctx.db, object, input.id);
    if (!items) throw new NotFoundError(input.object, input.id);
    return {
      object: object.name,
      id: input.id,
      items,
      approvedMinutes: items.reduce(
        (sum, e) => sum + (e.state === "approved" ? (e.minutes ?? 0) : 0),
        0,
      ),
    };
  },
});

export const staffingTimeApproveOperations = [
  staffingTimeWaiting,
  staffingTimeDifferences,
  staffingTimeApprove,
  staffingTimeReject,
  staffingTimeReopen,
  staffingTimeEnterFor,
  staffingTimeForRecord,
] as const;
