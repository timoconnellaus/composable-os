// Things lent and brought back (stage 185, ADR 2453). A loan is a record like any other: a pack's
// tool makes one and moves it, and the host writes its unit, times and price (lends/index.ts). What
// a tool can't know is here:
//
//   lend.options   a pack's tool only: what can be lent now, to one person: which are free, for how
//                  much each way, and until when
//   lend.charge    a person's: the amount set for one that wasn't brought back, once
//   lend.renew     the minute cron's, as the host: the next week or month of one that is kept
import type { CrmDb } from "@composable-os/db";
import { LENT_EACH } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { z } from "zod";
import { businessName } from "../agreements/copy.ts";
import type { EventSink } from "../automations/types.ts";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { GateFloor } from "../gate.ts";
import { invoke } from "../invoke.ts";
import { columnOn, dueBack, freeUnits, type Lender } from "../lends/free.ts";
import {
  lenderOf,
  lenders,
  loadHire,
  openPlaces,
  placesFor,
  priceFor,
  renewed,
} from "../lends/index.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { MembersNow } from "../orders/member-price.ts";
import { loadOrderCurrency, noOrderCurrency, toMinorUnits } from "../orders/settings.ts";
import { addPendingCharge } from "../owing/charges.ts";
import { SYSTEM_USER } from "../users.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { loadRecord, updateRecord } from "./record.ts";

// biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema; names come from the registry.
type AnyDb = Kysely<any>;

const objectName = z.string().min(1).max(81);
const recordId = z.string().min(1).max(64);

const optionSchema = z.object({
  id: recordId,
  name: z.string(),
  ways: z.array(
    z.object({
      each: z.enum(LENT_EACH).describe("once, or each week or month until it is given up"),
      price: z.number().describe("What it costs this person, in the currency's major unit"),
      full: z.number().describe("What it costs others"),
    }),
  ),
  left: z.number().describe("How many are free for the whole of that time"),
  dueBack: z.string().describe("When one lent once is due back"),
  units: z
    .array(
      z.object({
        id: recordId,
        name: z.string(),
        left: z.number(),
        location: z.string().nullable(),
        place: z
          .string()
          .nullable()
          .describe("The name of its location; null with one location, or kept at none"),
        pooled: z.boolean().describe("One of several alike, not a numbered one"),
      }),
    )
    .describe("The free ones, to pick from: a customer's home location first"),
});

async function hiresOf(ctx: HandlerContext, { hire, lends }: Lender, open: boolean) {
  const state = columnOn(hire, hire.states?.field);
  const taken = columnOn(hire, lends.terms.open);
  const rows = (await (ctx.db as AnyDb)
    .selectFrom(visibleSource(orgReader(ctx.db), hire))
    .select("id")
    .$if(state !== null, (q) => q.where(state as string, "=", hire.states?.initial))
    .$if(open && taken !== null, (q) => q.where(taken as string, "=", true))
    .orderBy(columnOn(hire, hire.titleField) ?? "id")
    .limit(200)
    .execute()) as { id: string }[];
  return rows.map((r) => r.id);
}

export const lendOptions = defineOperation({
  name: "lend.options",
  description:
    "Tool-only (a pack's tool): what can be lent, for one person: which are free from a time, what " +
    "each way of having one costs them, a price for people on a plan included, and when it would " +
    "be due back. Staff for any person; a signed-in customer for themselves, and only what people " +
    "may take themselves. Read-only.",
  input: z.object({
    object: objectName.describe("The extension object whose records lend"),
    of: recordId.optional().describe("One thing that is lent. Left out: all of them"),
    personId: recordId.optional().describe("Staff only: who it would be for"),
    from: z.string().datetime({ offset: true }).optional().describe("When it goes out: now"),
    to: z.string().datetime({ offset: true }).optional().describe("When it is due back"),
    location: recordId.optional().describe("Only what is at this location, or at none"),
  }),
  output: z.object({ items: z.array(optionSchema), currency: z.string().nullable() }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  toolOnly: true,
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const lender = lenderOf(getObject(input.object));
    if (!lender) throw new NotFoundError("object", input.object);
    const caller = ctx.principal;
    const customer = caller.kind === "customer";
    const personId = customer ? caller.personId : (input.personId ?? null);
    const ids = input.of ? [input.of] : await hiresOf(ctx, lender, customer);
    const { timezone } = await businessName(ctx.db);
    const from = customer || !input.from ? ctx.now : new Date(input.from).toISOString();
    const members = new MembersNow(ctx.db, ctx.now);
    // Somebody is offered none at a location the public isn't told of, and their own first.
    const theirs = customer ? await placesFor(ctx) : null;
    const names = theirs?.names ?? (await openPlaces(ctx.db, false));
    const several = names.size > 1;
    const far = (location: string | null) => Number(location !== null && location !== theirs?.home);
    const items: z.infer<typeof optionSchema>[] = [];
    for (const id of ids) {
      const hire = await loadHire(ctx, lender, id);
      if (!hire || (customer && hire.values[lender.lends.terms.open] !== true)) {
        if (input.of) throw new NotFoundError(lender.hire.name, id);
        continue;
      }
      const ways: z.infer<typeof optionSchema>["ways"] = [];
      for (const each of LENT_EACH) {
        const cost = await priceFor(ctx, lender, hire.values, each, personId, members);
        if (cost) ways.push({ each, ...cost });
      }
      const due =
        !customer && input.to
          ? new Date(input.to).toISOString()
          : dueBack(lender, hire.values, from, timezone);
      const free = await freeUnits(ctx, lender, {
        hire: id,
        from,
        to: due,
        location: input.location ?? null,
      });
      const units = theirs
        ? free
            .filter((u) => !u.location || names.has(u.location))
            .sort((a, b) => far(a.location) - far(b.location))
        : free;
      items.push({
        id,
        name: hire.title,
        ways,
        left: units.reduce((n, u) => n + u.left, 0),
        dueBack: due,
        units: units.map(({ title, ...u }) => ({
          ...u,
          name: title,
          place: (several && names.get(u.location ?? "")) || null,
        })),
      });
    }
    return { items, currency: await loadOrderCurrency(ctx.db) };
  },
});

export const lendCharge = defineOperation({
  name: "lend.charge",
  description:
    "Charge somebody the amount set for a thing they borrowed or hired and did not bring back. It " +
    "goes on their next payment, or on an order to pay when they have none coming. Once for each, " +
    "however often it is asked. Give the amount shown: it is refused when it has changed since.",
  input: z.object({
    object: objectName.describe("The extension object whose records lend"),
    id: recordId.describe("What they have out"),
    amount: z.number().positive().describe("In the currency's major unit, as set"),
  }),
  output: z.object({ id: recordId, charged: z.number(), orderId: z.string().nullable() }),
  permission: "subscriptions:manage",
  risk: "write",
  // Money for someone to pay: a person approves what an AI asks for (as charge.add).
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const lender = lenderOf(getObject(input.object));
    const notBack = lender?.lends.terms.notBack;
    const charged = lender?.lends.charged;
    if (!lender || !notBack || !charged) throw new NotFoundError("object", input.object);
    const { object, lends, hire } = lender;
    const found = await loadRecord(ctx, object, input.id);
    if (!found) throw new NotFoundError(object.name, input.id);
    const state = String(found.values[object.states?.field ?? ""]);
    if (state !== lends.states.out && state !== lends.states.late) {
      throw new ConflictError("It isn't out any more.", { rule: "lends", reason: "not_out" });
    }
    if (found.values[charged] != null) {
      throw new ConflictError("They were already charged for this.", {
        rule: "lends",
        reason: "charged",
      });
    }
    // What is set now, whether or not the hire is still offered.
    const terms = await loadRecord(orgReader(ctx.db), hire, String(found.values[lends.of]));
    if (Number(terms?.values[notBack] ?? 0) !== input.amount) {
      throw new ConflictError("The amount has changed. Look at it again, then charge it.", {
        rule: "lends",
        reason: "amount_changed",
      });
    }
    const personId = found.values[lends.person];
    if (typeof personId !== "string" || !personId) {
      throw new ConflictError("Their record was deleted, so nobody can be charged.", {
        rule: "lends",
        reason: "no_person",
      });
    }
    const currency = await loadOrderCurrency(ctx.db);
    if (!currency) throw noOrderCurrency();
    const amount = toMinorUnits(input.amount, currency);
    if (!amount) throw new ConflictError("That amount can't be charged");
    const row = await addPendingCharge(ctx, {
      personId,
      amount,
      title: `Not brought back: ${found.title ?? object.label}`.slice(0, 120),
      rule: object.extension ?? "lends",
      occasion: `lends:${input.id}:not_back`,
    });
    await updateRecord(
      ctx,
      object,
      input.id,
      { [charged]: input.amount },
      { by: "host", while: state },
    );
    return { id: input.id, charged: input.amount, orderId: row.order_id };
  },
});

export const lendRenew = defineOperation({
  name: "lend.renew",
  description:
    "Platform use only (the minute cron, as the host): the next week or month of something kept " +
    "until it is given up, once the one before has ended. It is charged on the person's next " +
    "payment, once for each. With no payment coming any more it is due back instead.",
  input: z.object({ object: objectName, id: recordId }),
  output: z.object({ id: recordId, ended: z.boolean() }),
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("lend.renew is the host's own step: only the platform calls it", {
        rule: "lends",
        reason: "host_only",
      });
    }
    const lender = lenderOf(getObject(input.object));
    if (!lender) throw new NotFoundError("object", input.object);
    const { object, lends } = lender;
    const found = await loadRecord(ctx, object, input.id);
    if (!found) throw new NotFoundError(object.name, input.id);
    const state = String(found.values[object.states?.field ?? ""]);
    const paidTo = found.values[lends.paidTo];
    if (
      state !== lends.states.out ||
      typeof paidTo !== "string" ||
      Date.parse(paidTo) > Date.parse(ctx.now)
    ) {
      throw new ConflictError(`${object.label} is not due`, { rule: "lends", reason: "not_due" });
    }
    const { values, ended } = await renewed(ctx, lender, input.id, {
      ...found.values,
      [lends.paidTo]: new Date(paidTo).toISOString(),
    });
    // Only while it is still out: one given back a moment ago is not charged (the batch fails).
    await updateRecord(ctx, object, input.id, values, { by: "host", while: state });
    return { id: input.id, ended };
  },
});

export const lendOperations = [lendOptions, lendCharge, lendRenew] as const;

/** The minute cron's step: what is kept and paid to a moment now past. Nothing lent, nothing read. */
export async function runLendsDue(
  db: CrmDb,
  options: { floor?: GateFloor; clock?: () => Date; events?: EventSink } = {},
): Promise<{ renewed: number; ended: number; failed: number }> {
  const result = { renewed: 0, ended: 0, failed: 0 };
  const now = (options.clock?.() ?? new Date()).toISOString();
  for (const { object, lends } of lenders()) {
    const [state, paidTo] = [
      columnOn(object, object.states?.field),
      columnOn(object, lends.paidTo),
    ];
    if (!state || !paidTo) continue;
    const rows = (await (db.query as AnyDb)
      .selectFrom(visibleSource(orgReader(db.query), object))
      .select("id")
      .where(state, "=", lends.states.out)
      .where(paidTo, "<=", now)
      .orderBy(paidTo)
      .limit(100)
      .execute()) as { id: string }[];
    for (const { id } of rows) {
      try {
        const { ended } = await invoke(
          "lend.renew",
          { object: object.name, id },
          {
            actor: "automation",
            user: SYSTEM_USER,
            origin: { surface: "system", automationId: "system.lends" },
            db,
            ...options,
          },
        );
        result[ended ? "ended" : "renewed"] += 1;
      } catch (error) {
        if (error instanceof ConflictError) continue;
        result.failed += 1;
        console.error("lends: the next one could not be charged", {
          object: object.name,
          id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }
  return result;
}
