// bring.* and wording.numbers (stage 179, ADRs 2390 and 2392).
//
//   bring.options     a pack's tool only: what something not booked yet, or a booking of the
//                     caller's own, asks its person for, what each way costs them, what they said
//                     last time, and what is good to know
//   wording.numbers   anyone: the numbers a business's own words may state and what they say now
//
// A caller learns only of what they may see: each record named must be one they can read, and a
// customer asks for themselves or a child linked to them.
import { fillNumbers, GEAR_PAID, GEAR_WAYS, gearChoicesOf, knowWords } from "@composable-os/sdk";
import { z } from "zod";
import { bringSources, documentIn, gearAsked, lastAnswers, startFrom } from "../bring/gear.ts";
import { numbersSaid } from "../bring/numbers.ts";
import { NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { locationOfRecord } from "../locations/index.ts";
import { recordAt } from "../locations/values.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { pathReader } from "../records/windows.ts";
import { isLiveDependant } from "../visibility/guardians.ts";
import { orgReader } from "../visibility/index.ts";
import { loadRecord } from "./record-shape.ts";

const way = z.enum(GEAR_WAYS).describe("own, borrow, buy, or none: they go without");

const askedSchema = z.object({
  id: z.string(),
  name: z.string(),
  must: z.boolean().describe("Nobody books without an answer; `own` is always enough"),
  ways: z.array(
    z.object({
      way,
      price: z.number().describe("In the currency's major unit"),
      free: z.boolean().describe("Free with a plan they hold"),
    }),
  ),
  gone: z
    .array(way)
    .describe("Ways usually offered that none are left for: say so, never offer them"),
  said: way.nullable().describe("What was said on this booking; null before one is made"),
  start: way.nullable().describe("What to start from: last time's answer, else the usual"),
  last: z.boolean().describe("The start is what they said last time"),
});

export const bringOptionsSchema = z.object({
  gear: z.array(askedSchema),
  know: z.array(z.string()).describe("Good to know, each a line as people read it"),
  currency: z.string().nullable(),
  due: z
    .number()
    .nullable()
    .describe(
      "What a booking's gear comes to; 0 before one is made. Null: a pack role alone is told " +
        "no money",
    ),
  paid: z.enum(GEAR_PAID).nullable().describe("How it was paid; null while it is not, or as due"),
});

/**
 * Whether a pack role alone allows this call: such a role is told who needs what, and nothing of
 * what anybody owes or paid. A permission granted beside it (the desk's) carries none of its limits.
 */
const byRoleAlone = (ctx: HandlerContext) =>
  Boolean(ctx.roleToday || ctx.roleLooksAfter || ctx.roleMine || ctx.roleWrites);

async function readable(ctx: HandlerContext, object: string, id: string): Promise<void> {
  await ctx.records.get(object, id).catch(() => {
    throw new NotFoundError(object, id);
  });
}

export const bringOptions = defineOperation({
  name: "bring.options",
  description:
    "Tool-only (a pack's tool): what to bring to something, for one person. `values` is what it " +
    "would be made with (a class); or `id`, one already booked. The gear, must-haves first, each " +
    "with the ways to have it (their own, borrow, buy) and what each costs this person, free " +
    "with a plan they hold included; what they said, or said last time; and the good to know " +
    "lines. Staff any person; a signed-in customer themselves or a child linked to them; a " +
    "visitor nobody. Read-only.",
  input: z.object({
    object: z.string().min(1).max(81).describe("An extension object that keeps what was said"),
    values: z.record(z.string().max(80), z.string().max(200).nullable()).default({}),
    id: z.string().min(1).max(64).optional().describe("One already booked"),
    personId: z.string().min(1).max(64).optional().describe("Left out: the caller"),
  }),
  output: bringOptionsSchema,
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  toolOnly: true,
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const object = getObject(input.object);
    const spec = object?.bringOf;
    if (!object || !spec) throw new NotFoundError("object", input.object);
    const caller = ctx.principal;
    let values: Record<string, unknown>;
    if (input.id !== undefined) {
      // Their own booking, as the seam shows it: anyone else's is not found.
      const found = await ctx.records.get(object.name, input.id).catch(() => {
        throw new NotFoundError(object.name, input.id as string);
      });
      values = found.values;
    } else {
      values = {};
      for (const [name, value] of Object.entries(input.values)) {
        const to = object.fields.find((f) => f.name === name)?.options?.to;
        if (value === null || name === spec.person) continue;
        if (to) await readable(ctx, to, value);
        values[name] = value;
      }
      const personId = input.personId ?? (caller.kind === "customer" ? caller.personId : null);
      if (personId && caller.kind === "public") throw new NotFoundError("person", personId);
      if (
        personId &&
        caller.kind === "customer" &&
        personId !== caller.personId &&
        !(await isLiveDependant(ctx.db, caller.personId, personId))
      ) {
        throw new NotFoundError("person", personId);
      }
      if (personId) values[spec.person] = personId;
    }
    const reader = orgReader(ctx.db);
    const paths = pathReader(reader, object, values);
    const sources = await bringSources(reader, object, spec, paths);
    const already = new Map(
      gearChoicesOf(documentIn(values[spec.choices])).map((c) => [c.item, c.way] as const),
    );
    const asked = await gearAsked(ctx, object, values, sources, {
      ids: [input.id ?? null],
      said: already,
    });
    const personId = values[spec.person];
    const last =
      asked.length && typeof personId === "string"
        ? await lastAnswers(ctx.db, object, personId, input.id)
        : new Map();
    const said = new Map(
      gearChoicesOf(documentIn(values[spec.choices])).map((c) => [c.item, c] as const),
    );
    const numbers = sources.length
      ? await numbersSaid(ctx.db, sources, await paths.location())
      : [];
    const noMoney = byRoleAlone(ctx);
    const paid = GEAR_PAID.find((one) => one === values[spec.paid]) ?? null;
    return {
      gear: asked.map(({ first: _first, ...a }) => {
        const chosen = said.get(a.id);
        const from = startFrom({ ...a, first: _first }, last);
        return {
          ...a,
          // What was agreed when it was booked, not what it would cost now.
          ways: a.ways.map((w) =>
            chosen && chosen.way === w.way && !noMoney ? { ...w, price: chosen.price } : w,
          ),
          said: chosen?.way ?? null,
          ...from,
        };
      }),
      know: knowWords(
        sources.map((s) => documentIn(s.values[s.object.bring?.know ?? ""])),
        numbers,
      ),
      currency: await loadOrderCurrency(ctx.db),
      due: noMoney ? null : Number(values[spec.due] ?? 0) || 0,
      paid: noMoney ? null : paid,
    };
  },
});

export const wordingNumbers = defineOperation({
  name: "wording.numbers",
  description:
    "The numbers this business's own words may state and what each says now: {free cancel time} " +
    'in a house rule, a "Good to know" line or a paper people sign is always the number in its ' +
    "settings. With `texts`, those texts with the numbers put in; with `of`, one record's own " +
    "numbers first (a class type with its own free cancel time). Read-only.",
  input: z.object({
    texts: z.array(z.string().max(2000)).max(200).default([]),
    of: z
      .object({ object: z.string().min(1).max(81), id: z.string().min(1).max(64) })
      .optional()
      .describe("A record that may have numbers of its own"),
    at: z
      .object({ object: z.string().min(1).max(81), id: z.string().min(1).max(64) })
      .optional()
      .describe("A record at a location (a class): the numbers as they are there"),
  }),
  output: z.object({
    numbers: z.array(z.object({ name: z.string(), words: z.string(), label: z.string() })),
    texts: z.array(z.string()).describe("The texts given, in order, with the numbers put in"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const load = async (field: "of" | "at") => {
      const named = input[field];
      if (!named) return null;
      const object = getObject(named.object);
      if (!object) throw new ValidationError("No such kind of record", { field });
      await readable(ctx, object.name, named.id);
      const found = await loadRecord(orgReader(ctx.db), object, named.id);
      return found ? { object, id: named.id, values: found.values } : null;
    };
    const at = await load("at");
    const location = at ? await locationOfRecord(ctx, at.object, at.values) : null;
    const own = await load("of");
    const of = own
      ? [{ ...own, values: await recordAt(ctx.db, own.object, own.id, own.values, location) }]
      : [];
    const numbers = await numbersSaid(ctx.db, of, location);
    return { numbers, texts: input.texts.map((t) => fillNumbers(t, numbers)) };
  },
});

export const bringOperations = [bringOptions, wordingNumbers] as const;
