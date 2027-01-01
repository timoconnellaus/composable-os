// state.resolve (stage 31a step 3, ADR 0505): the dry run of a requested move (ADR 0503). A pack's
// tool asks, before a member confirms, which state their "cancel" would enter now (cancelled in
// time, or late), and is told the host's answer, the same `resolveStateRequest` the record
// operations run in the write, by the host's clock. Nothing is written. A customer asks only of
// their own record; another's is not found. Tool-only, as my.update is.
import { moveOrigins } from "@composable-os/sdk";
import { z } from "zod";
import { adultGoesToo } from "../ages/adults.ts";
import { makeUpAnswer } from "../allowance/make-ups.ts";
import { NotFoundError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { guestsGoing } from "../guests/shown.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { callerMover } from "../records/lifecycle.ts";
import { resolveStateRequest } from "../records/states.ts";
import { boundMoment, pathReader } from "../records/windows.ts";
import { unknownObject } from "../visibility/customer.ts";
import { type AnyRow, orgReader, ownedSource } from "../visibility/index.ts";
import { loadRecord } from "./record.ts";

export const stateResolve = defineOperation({
  name: "state.resolve",
  description:
    "From a tool: which state a requested move (such as `cancel`) would move a record to now, " +
    "decided by the host's clock and the object's windows exactly as the write would decide it " +
    "(a cancel more than the late-cancel time before a class is `cancelled`, later " +
    "`late_cancelled`). Writes nothing. Refused with the rule's details when no state may be " +
    "entered now. A customer asks only of their own records. Read-only.",
  input: z.object({
    object: z.string().min(1).max(81),
    id: z.string().min(1).max(64),
    request: z.string().min(1).max(40).describe("The request's name, e.g. cancel"),
  }),
  output: z.object({
    state: z.string().describe("The state the request would enter now"),
    label: z.string(),
    from: z.string().nullable().describe("The state the record is in"),
    until: z
      .string()
      .nullable()
      .describe(
        "When the move's window closes (ISO 8601): until then the request enters `state` (a " +
          "cancel in time is cancelled until the late-cancel time). Null when its window has no end.",
      ),
    adultToo: z
      .object({
        name: z.string(),
        self: z.boolean().describe("The one asking"),
        makeUp: z
          .boolean()
          .describe(
            "They get a make-up for it (`allowance.makeUp`): said to them and to staff only",
          ),
      })
      .nullable()
      .describe("The adult whose own place, made for this child, is given back with it"),
    guests: z
      .array(z.string())
      .describe("The first names of the guests they bring, whose places are given back with it"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  toolOnly: true,
  // It reads the record whole and what its windows name (a class's start), as the write does.
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const object = getObject(input.object);
    const field = object?.states?.field;
    const requests = object?.states?.requests;
    // Its own property only: `constructor` and the like are not requests.
    if (!object || !field || !requests || !Object.hasOwn(requests, input.request)) {
      throw unknownObject(input.object);
    }
    const caller = ctx.onBehalfOf ?? ctx.principal;
    if (caller.kind === "staff") {
      // Staff read with their own scope (the pipeline has checked the calling extension's grant
      // on the object, ADR 0507); nothing is read for them that they could not read themselves.
      const record = await loadRecord(ctx, object, input.id);
      if (!record) throw new NotFoundError(object.name, input.id);
      const resolved = await resolveStateRequest(
        ctx,
        object,
        record.values,
        { [field]: input.request },
        callerMover(ctx),
        input.id,
      );
      const state = String(resolved[field]);
      return {
        ...describe(object, field, state, record.values[field]),
        adultToo: await adultToo(ctx, object, input.id, record.values, state, null),
        guests: await guestsGoing(ctx.db, object, input.id, state),
        until: await windowEnd(ctx, object, field, record.values, state, input.id),
      };
    }
    // A customer: only their own record; another's (or none) is a record that is not there.
    // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view.
    const own = (await (ctx.db as any)
      .selectFrom(ownedSource({ principal: caller }, object))
      .select("id")
      .where("id", "=", input.id)
      .executeTakeFirst()) as AnyRow | undefined;
    if (!own) throw new NotFoundError(object.name, input.id);
    // The host's own reads from here, as the write's are (the whole record, the class its window
    // names and that class's type): org-wide, with the caller still the mover. A prototype, not a
    // spread, so the context's guarded getters (`actor` on a customer's call) are not touched.
    const host = Object.create(ctx, {
      principal: { value: orgReader(ctx.db).principal },
      onBehalfOf: { value: caller },
    }) as typeof ctx;
    const record = await loadRecord(host, object, input.id);
    if (!record) throw new NotFoundError(object.name, input.id);
    const resolved = await resolveStateRequest(
      host,
      object,
      record.values,
      { [field]: input.request },
      callerMover(host),
      input.id,
    );
    const state = String(resolved[field]);
    const me = caller.kind === "customer" ? caller.personId : null;
    return {
      ...describe(object, field, state, record.values[field]),
      adultToo: await adultToo(host, object, input.id, record.values, state, me),
      guests: await guestsGoing(host.db, object, input.id, state),
      until: await windowEnd(host, object, field, record.values, state, input.id, true),
    };
  },
});

/** Whose place goes with this one, when the move gives it up (ADR 2271). */
async function adultToo(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  values: Record<string, unknown>,
  to: string,
  me: string | null,
) {
  if (object.agesOf?.adult?.states.includes(to)) return null;
  const adult = await adultGoesToo(ctx, object, id, values);
  if (!adult) return null;
  const self = adult.personId === me;
  // What somebody else gets on their own pass is theirs to read, and the staff's.
  const makeUp =
    (self || me === null) && (await makeUpAnswer(ctx, object, adult.id, to))?.gives === true;
  return { name: adult.name, self, makeUp };
}

/**
 * When the window of the move to `to` from where the record is closes, read as the write reads it
 * (the class's start less the late-cancel minutes): null when it has no end or one is not known.
 */
async function windowEnd(
  ctx: HandlerContext,
  object: ObjectDefinition,
  field: string,
  values: Record<string, unknown>,
  to: string,
  id: string,
  customer = false,
): Promise<string | null> {
  const states = object.states;
  const stored = values[field];
  const origin = typeof stored === "string" && stored !== "" ? stored : states?.initial;
  const move = states?.moves.find(
    (m) => m.to === to && origin !== undefined && moveOrigins(m).includes(origin),
  );
  const window = customer ? (move?.customerWindow ?? move?.window) : move?.window;
  if (!window?.until) return null;
  const moment = await boundMoment(
    ctx,
    pathReader(ctx, object, { ...values, [field]: to }, undefined, id),
    window.until,
  );
  return moment === null ? null : new Date(moment).toISOString();
}

/** The answer: the state, its label, and where the record is now. */
function describe(object: ObjectDefinition, field: string, state: string, from: unknown) {
  const choices = object.fields.find((f) => f.name === field)?.options?.choices ?? [];
  return {
    state,
    label: choices.find((c) => c.value === state)?.label ?? state,
    from: typeof from === "string" ? from : null,
  };
}

export const stateResolveOperations = [stateResolve] as const;
