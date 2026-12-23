// Whether a group could work at some times (stage 104, ADR 1780): what a pack needs to offer only
// the times a whole crew can make, before anything is written. For some staff accounts it gives
// each one's live shifts in a window (the roster every member of staff already reads,
// `staffing.week`) and, for each candidate span, whether everyone is inside their usual hours and
// not away. It never judges a clash or a gap between two shifts: the pack knows which shifts are
// at one place, and compares the candidates with the shifts itself. The write still decides
// (`double_booked`); this read only saves offering a time that would be refused.
//
// Who is away is told only to someone who rosters, as a person (ADRs 0625 and 0629). Anyone else
// learns only that a time does not work, and only for a group they are in.

import type { Kysely } from "kysely";
import { z } from "zod";
import { addDaysToDate } from "../automations/cron.ts";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject, listObjects } from "../fields/index.ts";
import { defineOperation } from "../operation.ts";
import { onlyForOf, openCovers } from "../staffing/hours.ts";
import { awayAmong, awayRowsFrom } from "../staffing/index.ts";
import { actingAccount, mayRoster } from "../staffing/rosterers.ts";
import {
  accountId,
  assertShippedToolRun,
  objectName,
  recordId,
  requireAccount,
} from "./staffing.ts";

// biome-ignore lint/suspicious/noExplicitAny: x_* tables are not in CoreDatabase; names come from the registry.
type AnyDb = Kysely<any>;

/** The most accounts, candidate spans and days one call reads. */
export const FIT_MAX_ACCOUNTS = 12;
export const FIT_MAX_CANDIDATES = 64;
export const FIT_MAX_DAYS = 7;
/** How far ahead someone who does not roster may ask, in days. */
export const FIT_OWN_DAYS_AHEAD = 21;
const FIT_MAX_SHIFTS = 500;
const DAY = 86_400;

const span = z.object({ starts: z.string().datetime(), ends: z.string().datetime() });
const seconds = (instant: string) => Math.floor(Date.parse(instant) / 1000);
const iso = (s: number) => new Date(s * 1000).toISOString();

export const staffingFit = defineOperation({
  name: "staffing.fit",
  description:
    "Tool-only (a shipped pack's tool): what is needed to offer only the times some staff " +
    "accounts can all make: the accounts given, or the people on the shifts that follow a " +
    "record's times (together: a visit), which are then left out as the ones moved. Answers each account's live shifts between from and to (object, id " +
    "and times, without the minutes kept free around them), leaving out the records in exclude " +
    "(the shifts being moved), and for each candidate span whether everyone is working then: " +
    "inside their usual hours and not away. Someone with no usual hours works at any time; hours " +
    "for some kinds of work only are not usual hours. A person who rosters is also told who is " +
    "not working and why (outside_hours, away). Anyone else, and an assistant, gets the answer " +
    "alone, must be one of the accounts, and asks from yesterday to " +
    `${FIT_OWN_DAYS_AHEAD} days ahead only. A record with nobody on it answers every time as ` +
    "working. It does not compare a candidate with the shifts: " +
    `the caller does. At most ${FIT_MAX_ACCOUNTS} accounts, ${FIT_MAX_CANDIDATES} candidates and ` +
    `${FIT_MAX_DAYS} days. Read-only.`,
  input: z.object({
    accounts: z.array(accountId).min(1).max(FIT_MAX_ACCOUNTS).optional(),
    together: z
      .object({ object: objectName, id: recordId })
      .optional()
      .describe(
        "A record whose times shifts follow (a visit): its shifts' people, in place of accounts",
      ),
    from: z.string().datetime(),
    to: z.string().datetime(),
    candidates: z.array(span).max(FIT_MAX_CANDIDATES).default([]),
    exclude: z
      .array(z.object({ object: objectName, id: recordId }))
      .max(40)
      .default([]),
  }),
  output: z.object({
    people: z.array(
      z.object({
        account: z.string(),
        name: z.string(),
        usualHours: z.boolean().describe("Whether they have usual hours in the window"),
      }),
    ),
    shifts: z.array(
      z.object({
        account: z.string(),
        object: z.string(),
        id: z.string(),
        starts: z.string(),
        ends: z.string(),
      }),
    ),
    truncated: z.boolean().describe("More shifts fall in the window than were read"),
    candidates: z.array(
      z.object({
        starts: z.string(),
        ends: z.string(),
        working: z.boolean().describe("Everyone is inside their usual hours and not away"),
        notWorking: z
          .array(z.object({ account: z.string(), reason: z.enum(["outside_hours", "away"]) }))
          .optional()
          .describe("Who is not, and why: only to a person who rosters"),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  toolOnly: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    await assertShippedToolRun(ctx, "staffing.fit");
    const excluded = new Set(input.exclude.map((e) => `${e.object}\u0000${e.id}`));
    let accounts = [...new Set(input.accounts ?? [])];
    if (input.together) {
      // The people on the shifts that follow the record's times (ADR 0751), which are the shifts
      // being moved: each is left out of its person's own shifts.
      const parent = getObject(input.together.object);
      if (!parent) throw new NotFoundError("object", input.together.object);
      for (const follower of listObjects()) {
        const def = follower.staffed;
        if (!def?.timesFrom || def.timesFromObject !== parent.name) continue;
        const table = objectTableOf(follower.name);
        const link = follower.fields.find((f) => f.name === def.timesFrom)?.column;
        if (!table || !link) continue;
        const rows = (await (ctx.db as AnyDb)
          .selectFrom(table)
          .select("id")
          .where(link, "=", input.together.id)
          .where("deleted_at", "is", null)
          .limit(200)
          .execute()) as { id: string }[];
        if (!rows.length) continue;
        for (const row of rows) excluded.add(`${follower.name}\u0000${row.id}`);
        const claims = await ctx.db
          .selectFrom("core_staff_time")
          .select("account_id")
          .where("object_type", "=", follower.name)
          .where(
            "record_id",
            "in",
            rows.map((r) => r.id),
          )
          .execute();
        accounts = [...new Set([...accounts, ...claims.map((c) => c.account_id)])];
      }
    }
    if (!accounts.length && !input.together) {
      throw new ValidationError(
        "Nobody to ask about: give accounts, or a record with people on it",
        {
          field: "accounts",
          rule: "fit_nobody",
        },
      );
    }
    const rosters = await mayRoster(ctx);
    if (!rosters && accounts.length > 0 && !accounts.includes(actingAccount(ctx))) {
      throw new ForbiddenError("Only someone who rosters asks about a group they are not in.", {
        rule: "fit_own_group",
      });
    }
    if (accounts.length > FIT_MAX_ACCOUNTS) {
      throw new ValidationError(`At most ${FIT_MAX_ACCOUNTS} people a call`, {
        field: "accounts",
        rule: "fit_people",
      });
    }
    // Someone named is checked; someone already on the record's shifts stands, active or not.
    for (const account of input.accounts ?? []) await requireAccount(ctx, account);
    const from = seconds(input.from);
    const to = seconds(input.to);
    if (!(to > from)) throw new ValidationError("to must be after from", { field: "to" });
    if (to - from > FIT_MAX_DAYS * DAY) {
      throw new ValidationError(`At most ${FIT_MAX_DAYS} days a call`, {
        field: "to",
        rule: "fit_range",
      });
    }
    // Someone who does not roster asks about the days around now, not any week of the year.
    const nowS = Math.floor(Date.parse(ctx.now) / 1000);
    if (!rosters && (from < nowS - DAY || to > nowS + FIT_OWN_DAYS_AHEAD * DAY)) {
      throw new ForbiddenError(
        `Only someone who rosters asks more than ${FIT_OWN_DAYS_AHEAD} days ahead, or about the past.`,
        { rule: "fit_window" },
      );
    }
    const candidates = input.candidates.map((c) => ({
      starts: seconds(c.starts),
      ends: seconds(c.ends),
    }));
    for (const c of candidates) {
      if (!(c.ends > c.starts) || c.starts < from || c.ends > to) {
        throw new ValidationError("Each candidate ends after it starts, between from and to", {
          field: "candidates",
          rule: "fit_candidate",
        });
      }
    }

    // The roster: every live claim of these accounts in the window, without its margins.
    if (!accounts.length) {
      // A record with nobody on it: nothing stands against any time.
      return {
        people: [],
        shifts: [],
        truncated: false,
        candidates: candidates.map((c) => ({
          starts: iso(c.starts),
          ends: iso(c.ends),
          working: true,
          ...(rosters && ctx.extension?.tool?.calledBy?.actor === "human"
            ? { notWorking: [] }
            : {}),
        })),
      };
    }
    const held = await ctx.db
      .selectFrom("core_staff_time")
      .select([
        "account_id",
        "object_type",
        "record_id",
        "starts",
        "ends",
        "margin_before",
        "margin_after",
      ])
      .where("account_id", "in", accounts)
      .where("starts", "<", to)
      .where("ends", ">", from)
      .orderBy("starts")
      .orderBy("record_id")
      .limit(FIT_MAX_SHIFTS + 1)
      .execute();
    const shifts = held
      .slice(0, FIT_MAX_SHIFTS)
      .filter((row) => !excluded.has(`${row.object_type}\u0000${row.record_id}`))
      .map((row) => ({
        account: row.account_id,
        object: row.object_type,
        id: row.record_id,
        starts: iso(row.starts + row.margin_before),
        ends: iso(row.ends - row.margin_after),
      }));

    // Usual hours that can apply in the window (as `staffing.hours.list` picks them), and time off.
    const firstDate = addDaysToDate(iso(from).slice(0, 10), -1);
    const lastDate = addDaysToDate(iso(to).slice(0, 10), 1);
    const hoursRows = accounts.length
      ? await ctx.db
          .selectFrom("core_staff_hours")
          .selectAll()
          .where("account_id", "in", accounts)
          .where((eb) =>
            eb.or([
              eb.and([
                eb("kind", "in", ["extra", "day"]),
                eb("ends_at", ">=", firstDate),
                eb("starts_at", "<=", `${lastDate}T23:59:59.999Z`),
              ]),
              eb.and([
                eb("kind", "=", "weekly"),
                eb.or([eb("until_date", "is", null), eb("until_date", ">=", firstDate)]),
                eb("from_date", "<=", lastDate),
              ]),
            ]),
          )
          .execute()
      : [];
    const tellWhy = rosters && ctx.extension?.tool?.calledBy?.actor === "human";
    const people: {
      account: string;
      usual: typeof hoursRows;
      away: Awaited<ReturnType<typeof awayRowsFrom>>;
    }[] = [];
    for (const account of accounts) {
      people.push({
        account,
        // Hours for some kinds of work only are an appointment book's, not when someone works.
        usual: hoursRows.filter((row) => row.account_id === account && onlyForOf(row) === null),
        away: candidates.length ? await awayRowsFrom(ctx, account, from) : [],
      });
    }
    const named = await ctx.db
      .selectFrom("core_user")
      .select(["id", "name", "email"])
      .where("id", "in", accounts)
      .execute();
    return {
      people: accounts.map((account) => {
        const row = named.find((n) => n.id === account);
        return {
          account,
          name: row?.name || row?.email || "This person",
          usualHours: (people.find((p) => p.account === account)?.usual.length ?? 0) > 0,
        };
      }),
      shifts,
      truncated: held.length > FIT_MAX_SHIFTS,
      candidates: candidates.map((c) => {
        const notWorking: { account: string; reason: "outside_hours" | "away" }[] = [];
        for (const person of people) {
          if (awayAmong(person.away, c.starts, c.ends)) {
            notWorking.push({ account: person.account, reason: "away" });
          } else if (person.usual.length && !openCovers(person.usual, c.starts, c.ends)) {
            notWorking.push({ account: person.account, reason: "outside_hours" });
          }
        }
        return {
          starts: iso(c.starts),
          ends: iso(c.ends),
          working: notWorking.length === 0,
          ...(tellWhy ? { notWorking } : {}),
        };
      }),
    };
  },
});

export const staffingFitOperations = [staffingFit] as const;
