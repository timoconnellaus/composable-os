// Free times (stage 49 step 4, ADRs 0762 and 0763): the start times at which a booked shift (an
// appointment, `staffed.open`) of one kind can be made now, and who is free at each. Tool-only:
// a shipped pack's tool calls it, for the staff member, the customer or the visitor who called
// the tool (Bookings' freeTimes opens it to them). A customer or visitor is answered as their
// own create would be judged: inside the create rules' window, nothing when only staff book it.
// Read-only; it says when someone is free, never why a time is not.
import type { Kysely } from "kysely";
import { z } from "zod";
import { spenderOf } from "../allowance/records.ts";
import { NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { loadLocation } from "../locations/index.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { loadGeneralSettings } from "../settings.ts";
import {
  FREE_MAX_DAYS,
  FREE_MAX_PROVIDERS,
  type FreeQuery,
  freeTimes,
  lastsOf,
  whyNotFree,
} from "../staffing/free.ts";
import { kindObjectOf } from "../staffing/kinds.ts";
import { requestEndsOf } from "../visibility/capacity.ts";
import { isLiveDependant } from "../visibility/guardians.ts";
import { visibleSource } from "../visibility/index.ts";
import { assertShippedRun } from "./staffing.ts";

// biome-ignore lint/suspicious/noExplicitAny: x_* tables are not in CoreDatabase; names come from the registry.
type AnyDb = Kysely<any>;

const DAY = 86_400;

const timeSchema = z.object({
  startsAt: z.string(),
  endsAt: z.string(),
  /** Who is free then: the shift's person values (coach profiles), in order. */
  providers: z.array(z.string()),
  /** The first of the kind's rooms free then, or null when it needs none. */
  room: z.string().nullable(),
  /** With `until`: when that request stops being in time for one made then (a free cancel). */
  until: z.string().nullable().optional(),
});

/** Whether the call is from outside the organisation (a customer or the public, ADR 0414). */
const outsideCaller = (ctx: HandlerContext) => ctx.principal.kind !== "staff";

/** How many times are told until when a request is in time: enough for a screen about one. */
const UNTIL_MOST = 20;

/** Until when `request` is in time for a shift of `kind` made at `startsAt`, as the host judges. */
async function untilOf(
  ctx: HandlerContext,
  object: ObjectDefinition,
  kind: string,
  request: string,
  startsAt: string,
  location: string | undefined,
): Promise<string | null> {
  const def = object.staffed;
  const anchor = spenderOf(object)?.movedFrom?.anchor;
  if (!def) return null;
  const ends = await requestEndsOf(ctx, object, object.states?.initial, {
    [def.kind]: kind,
    [def.starts]: startsAt,
    ...(anchor ? { [anchor.field]: startsAt } : {}),
    // How late is still in time may be the location's own (stage 168).
    ...(location && object.located && !object.located.via
      ? { [object.located.field]: location }
      : {}),
  });
  return Object.hasOwn(ends, request) ? (ends[request] ?? null) : null;
}

export const staffingFree = defineOperation({
  name: "staffing.free",
  description:
    "Tool-only (a shipped pack's tool): the free start times of one kind of booked work (a " +
    "service's appointments, an object declaring staffed.open) between from and to (ISO " +
    "instants; default the next 7 days, at most 31), soonest first, each with who is free then " +
    "(the shift's person values, a staff profile) and the first free room. Free means within " +
    "open hours, not away, no other shift (buffers included), a room free, no closure, not over " +
    "the client's own; for a customer or a visitor also inside the booking window. providers " +
    "limits it to some (at most 20); client is whose own bookings to leave out (a customer: " +
    "themselves, the default, or a child of theirs). With at, only that one start time is judged. " +
    "Never says why a time is not free, but to a shipped pack's automation or to a person who " +
    "asks about one (why). Read-only.",
  input: z.object({
    object: z.string().min(1).max(81),
    kind: z.string().min(1).max(64).describe("The kind record (a service)"),
    length: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("One of the kind's own lengths, by its record; left out, the kind's length"),
    moving: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe(
        "One the caller may read that is being moved: the times are for as long as it was booked " +
          "for, whatever the kind or its length says now; length is then not read",
      ),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    at: z
      .string()
      .datetime()
      .optional()
      .describe(
        "Staff and automations: only this start time, whether or not it is one that is offered; " +
          "with moving, as if that one were not there. from and to are then not read",
      ),
    providers: z.array(z.string().min(1).max(64)).min(1).max(FREE_MAX_PROVIDERS).optional(),
    client: z.string().min(1).max(64).optional().describe("A Person id"),
    location: z.string().min(1).max(64).optional().describe("Only at this location (loc_…)"),
    until: z
      .string()
      .min(1)
      .max(60)
      .optional()
      .describe(
        "A request the object declares (cancel): each of the first 20 times then says until when " +
          "it is in time for one made at it, so the caller is told before they book",
      ),
  }),
  output: z.object({
    times: z.array(timeSchema),
    zone: z
      .string()
      .describe(
        "The location's time zone, else the organisation's: days and times are shown in it",
      ),
    why: z
      .enum(["closed", "away", "busy"])
      .nullable()
      .optional()
      .describe("With at, when nobody is free then: closed, whoever gives it is away, or not free"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  toolOnly: true,
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const outside = outsideCaller(ctx);
    if (!outside) await assertShippedRun(ctx, "staffing.free");
    if (outside && input.at) {
      throw new ValidationError("Leave out at: ask with from and to", { field: "at" });
    }
    const object = getObject(input.object);
    if (!object?.staffed?.open) throw new NotFoundError("object", input.object);
    const kindName = kindObjectOf(object);
    const kindObject = kindName ? getObject(kindName) : undefined;
    // The kind as the caller may read it: the public sees only what is public (a service while
    // it is offered), staff every record not in the Trash.
    const kind = kindObject
      ? await (ctx.db as AnyDb)
          .selectFrom(visibleSource(ctx, kindObject))
          .select("id")
          .where("id", "=", input.kind)
          .executeTakeFirst()
      : undefined;
    if (!kindName || !kind) throw new NotFoundError(kindName ?? input.object, input.kind);
    const nowSeconds = Math.floor(Date.parse(ctx.now) / 1000);
    const start = input.at ?? input.from;
    const from = start ? Math.floor(Date.parse(start) / 1000) : nowSeconds;
    const to = input.at
      ? from + 1
      : input.to
        ? Math.floor(Date.parse(input.to) / 1000)
        : from + 7 * DAY;
    if (!(to > from)) throw new ValidationError("to must be after from", { field: "to" });
    if (to - from > FREE_MAX_DAYS * DAY) {
      throw new ValidationError(`Free times cover at most ${FREE_MAX_DAYS} days a call`, {
        field: "to",
        rule: "free_range",
      });
    }
    // Whose own bookings are left out: a customer's are theirs, or a live dependant's; the
    // public names nobody (it reads no one's bookings).
    let client: string | null = input.client ?? null;
    const principal = ctx.principal;
    if (principal.kind === "customer") {
      client ??= principal.personId;
      if (
        client !== principal.personId &&
        !(await isLiveDependant(ctx.db, principal.personId, client))
      ) {
        throw new NotFoundError("person", client);
      }
    } else if (outside && client !== null) {
      throw new NotFoundError("person", client);
    }
    let seconds: number | null = null;
    if (input.moving) {
      const { kind: of } = object.staffed;
      const one = await ctx.records.get(object.name, input.moving);
      seconds = lastsOf(object, one.values);
      if (one.values[of] !== input.kind || !seconds) {
        throw new NotFoundError(object.name, input.moving);
      }
    }
    const place = input.location ? await loadLocation(ctx, input.location) : undefined;
    const query: FreeQuery = {
      object,
      kind: input.kind,
      length: input.length,
      seconds,
      from,
      to,
      providers: input.providers,
      client,
      location: input.location,
      customerRules: outside,
      ...(input.at ? { exact: true, exclude: input.moving } : {}),
    };
    const times = await freeTimes(ctx, query);
    // Who is away is a person's to read, or an automation's to say; never an assistant's (ADR 0629).
    const tool = ctx.extension?.tool;
    const why =
      input.at && !times.length && (!tool || tool.calledBy?.actor === "human")
        ? await whyNotFree(ctx, query)
        : null;
    // Who is free is named by the shift's person value: a staff profile. Where the person is a
    // staff account itself (a user field), a customer or visitor is told the times only, never
    // an account id (the review of PR #430).
    const named = !outside || object.staffed.who.account !== undefined;
    const iso = (s: number) => new Date(s * 1000).toISOString();
    const until = input.until;
    const ends = until
      ? await Promise.all(
          times
            .slice(0, UNTIL_MOST)
            .map((t) => untilOf(ctx, object, input.kind, until, iso(t.starts), input.location)),
        )
      : [];
    return {
      zone: place?.timezone ?? (await loadGeneralSettings(ctx.db)).timezone,
      times: times.map((t, i) => ({
        ...(until ? { until: ends[i] ?? null } : {}),
        startsAt: iso(t.starts),
        endsAt: iso(t.ends),
        providers: named ? t.providers.map((p) => p.who) : [],
        room: t.rooms[0] ?? null,
      })),
      ...(input.at ? { why } : {}),
    };
  },
});

export const staffingFreeOperations = [staffingFree] as const;
