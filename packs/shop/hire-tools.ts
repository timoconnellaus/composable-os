// Hire and lockers: what staff do at the desk and what somebody does in the app (stage 185, ADR
// 2453). A tool asks and reports; the host picks a free one, prices it, charges it, and refuses what
// is taken. Nothing here works out a price or a due date.
import {
  defineTool,
  LENT_EACH,
  LENT_LENGTHS,
  LENT_UNTIL_GIVEN_UP,
  OpsCallError,
  z,
} from "@composable-os/sdk";
import { HIRE, HIRE_SETUP, LEND, LOAN, UNIT } from "./hire.ts";
import {
  all,
  allOf,
  among,
  type Ctx,
  type HostRecord,
  is,
  namesOf,
  num,
  text,
  texts,
} from "./read.ts";

const id = z.string().min(1).max(64);
const money = z.number().min(0).max(1_000_000);
const each = z.enum(LENT_EACH);
const when = z.string().datetime({ offset: true });
const picture = z.object({ media: z.string(), alt: z.string() });

const pictureOf = (value: unknown): z.infer<typeof picture> | null => {
  const v = value as { media?: unknown; alt?: unknown } | null;
  return v && typeof v.media === "string" ? { media: v.media, alt: text(v.alt) ?? "" } : null;
};

// --- What can be hired, as staff set it up ---------------------------------------------------------

const unitOut = z.object({
  id: z.string(),
  name: z.string(),
  size: z.string().nullable(),
  location: z.string().nullable(),
  shared: z.boolean().describe("Several alike, with no numbers on them"),
  most: z.number().describe("How many: 1 for a numbered one"),
  out: z.number().describe("How many are out now"),
});
const hireOut = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  picture: picture.nullable(),
  kind: z.enum(["gear", "locker"]),
  length: z.number().nullable(),
  lengthUnit: z.enum(LENT_LENGTHS),
  price: z.number().nullable(),
  weekPrice: z.number().nullable(),
  monthPrice: z.number().nullable(),
  memberPrice: z.number().nullable(),
  memberPlans: z.array(z.string()),
  notBack: z.number().nullable(),
  open: z.boolean().describe("People take one themselves in the app"),
  total: z.number(),
  out: z.number(),
  units: z.array(unitOut),
});

const HAS_ONE = ["out", "late"];

async function readHires(ctx: Ctx, only?: string): Promise<z.infer<typeof hireOut>[]> {
  const found = await all(ctx, "record.list", HIRE, {
    filter: { and: [is("state", "active"), ...(only ? [is("id", only)] : [])] },
    sort: { field: "name", direction: "asc" },
  });
  const ids = found.map((h) => h.id);
  const [units, loans] = await Promise.all([
    allOf(ctx, "record.list", UNIT, "hire", ids, [is("state", "active")]),
    allOf(ctx, "record.list", LOAN, "hire", ids, [among("state", HAS_ONE)]),
  ]);
  const outOf = (unit: string) => loans.filter((l) => l.values.unit === unit).length;
  return found.map((h) => {
    const v = h.values;
    const own = units
      .filter((u) => u.values.hire === h.id)
      .sort((a, b) => (num(a.values.order) ?? 0) - (num(b.values.order) ?? 0))
      .map((u) => ({
        id: u.id,
        name: text(u.values.name) ?? "",
        size: text(u.values.size),
        location: text(u.values.location),
        shared: u.values.shared === true,
        most: u.values.shared === true ? (num(u.values.most) ?? 0) : 1,
        out: outOf(u.id),
      }));
    return {
      id: h.id,
      name: text(v.name) ?? "",
      description: text(v.description),
      picture: pictureOf(v.picture),
      kind: v.kind === "locker" ? ("locker" as const) : ("gear" as const),
      length: num(v.length),
      lengthUnit: LENT_LENGTHS.find((u) => u === v.lengthUnit) ?? "visit",
      price: num(v.price),
      weekPrice: num(v.weekPrice),
      monthPrice: num(v.monthPrice),
      memberPrice: num(v.memberPrice),
      memberPlans: texts(v.memberPlans),
      notBack: num(v.notBack),
      open: v.open === true,
      total: own.reduce((n, u) => n + u.most, 0),
      out: loans.filter((l) => l.values.hire === h.id).length,
      units: own,
    };
  });
}

export const hires = defineTool({
  description:
    "What can be hired: gear and lockers people bring back, with how long each is for, what it " +
    "costs, its numbers or how many there are, and how many are out now. `plans`: the plans a " +
    "cheaper price can be for, null where there are none. Read-only.",
  input: z.object({ id: id.optional().describe("Only this one") }),
  output: z.object({
    hires: z.array(hireOut),
    plans: z.array(z.object({ id: z.string(), name: z.string() })).nullable(),
    currency: z.string().nullable(),
  }),
  risk: "read",
  permission: [LEND, HIRE_SETUP],
  async handler(input, ctx) {
    const [found, plans, options] = await Promise.all([
      readHires(ctx, input.id),
      all(ctx, "record.list", "memberships.plan", {
        sort: { field: "title", direction: "asc" },
      }).catch((error) => {
        // No plans here: the pack that has them is not installed.
        if (error instanceof OpsCallError) return null;
        throw error;
      }),
      ctx.ops.call<Options>("lend.options", { object: LOAN }),
    ]);
    return {
      hires: found,
      plans: plans?.map((p) => ({ id: p.id, name: text(p.values.title) ?? "" })) ?? null,
      currency: options.currency,
    };
  },
});

export const findPeople = defineTool({
  description:
    "Look a person up by name to lend or sell them something: at most 10 people whose name contains " +
    "the text, each with their email so two of one name are told apart. Read-only.",
  input: z.object({ query: z.string().trim().min(2).max(100) }),
  output: z.object({
    people: z.array(z.object({ id: z.string(), name: z.string(), email: z.string().nullable() })),
  }),
  risk: "read",
  permission: LEND,
  async handler(input, ctx) {
    const { items } = await ctx.ops.call<{
      items: { id: string; displayName?: string | null; primaryEmail?: string | null }[];
    }>("person.list", {
      filter: { field: "displayName", op: "contains", value: input.query },
      limit: 10,
    });
    return {
      people: items.map((p) => ({
        id: p.id,
        name: p.displayName ?? "",
        email: p.primaryEmail ?? null,
      })),
    };
  },
});

const unitIn = z.object({
  id: id.optional().describe("Left out: a new one"),
  name: z.string().trim().min(1).max(80).describe("Glove set 4, Locker 12"),
  size: z.string().trim().max(40).nullable().optional(),
  location: id.nullable().optional(),
});
const countIn = z.object({
  location: id.nullable().optional().describe("Where they are kept; left out, anywhere"),
  count: z.number().int().min(0).max(10_000),
});

export const saveHire = defineTool({
  description:
    "Add or change something people can hire: how many there are (`counts`, one for each location) " +
    "or each numbered one (`units`), how long it is for, its price, a price each week or month for " +
    "one that is kept, and what staff may charge when it isn't brought back. A numbered one left " +
    "out of `units` is taken off the list; somebody who has it keeps it until it is back.",
  input: z.object({
    id: id.optional().describe("Left out: a new one"),
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(2_000).nullable().optional(),
    picture: picture.nullable().optional(),
    kind: z.enum(["gear", "locker"]),
    length: z.number().int().min(1).max(365).nullable(),
    lengthUnit: z.enum(LENT_LENGTHS),
    price: money.nullable(),
    weekPrice: money.nullable(),
    monthPrice: money.nullable(),
    memberPrice: money.nullable(),
    memberPlans: z.array(id).max(100).optional(),
    notBack: money.nullable(),
    open: z.boolean(),
    counts: z.array(countIn).max(100).optional().describe("Several alike, with no numbers"),
    units: z.array(unitIn).max(500).optional().describe("Numbered ones, in order"),
  }),
  output: z.object({ hire: hireOut }),
  risk: "write",
  humanOnly: true,
  permission: HIRE_SETUP,
  async handler(input, ctx) {
    const { id: known, counts, units, memberPlans, ...values } = input;
    const written = { ...values, ...(memberPlans ? { memberPlans } : {}) };
    const hireId = known
      ? await ctx.ops
          .call<HostRecord>("record.update", {
            object: HIRE,
            id: known,
            values: written,
          })
          .then(() => known)
      : (await ctx.ops.call<HostRecord>("record.create", { object: HIRE, values: written })).id;
    const now = await all(ctx, "record.list", UNIT, {
      filter: { and: [is("hire", hireId), is("state", "active")] },
    });
    const kept = new Set<string>();
    const write = async (unit: string | undefined, to: Record<string, unknown>) => {
      if (unit) {
        kept.add(unit);
        const old = now.find((u) => u.id === unit)?.values ?? {};
        const same = Object.entries(to).every(([k, v]) => (old[k] ?? null) === (v ?? null));
        if (!same) await ctx.ops.call("record.update", { object: UNIT, id: unit, values: to });
        return;
      }
      await ctx.ops.call("record.create", { object: UNIT, values: { ...to, hire: hireId } });
    };
    for (const { count, location } of counts ?? []) {
      const pile = now.find(
        (u) => u.values.shared === true && (text(u.values.location) ?? null) === (location ?? null),
      );
      if (!pile && count === 0) continue;
      await write(pile?.id, {
        name: input.name,
        shared: true,
        most: count,
        location: location ?? null,
      });
    }
    for (const [order, unit] of (units ?? []).entries()) {
      await write(unit.id, {
        name: unit.name,
        size: unit.size || null,
        location: unit.location ?? null,
        order,
      });
    }
    if (counts || units) {
      for (const old of now) {
        if (kept.has(old.id)) continue;
        await ctx.ops.call("record.update", {
          object: UNIT,
          id: old.id,
          values: { state: "retired" },
        });
      }
    }
    const [hire] = await readHires(ctx, hireId);
    if (!hire)
      throw new OpsCallError("conflict", "It was changed by somebody else. Open it again.");
    return { hire };
  },
});

// --- What's out -----------------------------------------------------------------------------------

const loanOut = z.object({
  id: z.string(),
  name: z.string().describe("Which one: Locker 12"),
  hireId: z.string(),
  hire: z.string(),
  kind: z.enum(["gear", "locker"]),
  size: z.string().nullable(),
  personId: z.string().nullable(),
  person: z.string(),
  state: z.enum(["booked", "out", "late", "back", "cancelled"]),
  outAt: z.string(),
  due: z.string().nullable().describe("Null: kept until it is given up"),
  each,
  paidTo: z.string().nullable(),
  price: z.number(),
  notBack: z.number().nullable().describe("What may be charged when it isn't brought back"),
  charged: z.number().nullable().describe("What was charged for it already"),
  shared: z.boolean(),
  location: z.string().nullable(),
});
type LoanOut = z.infer<typeof loanOut>;

const dueOf = (value: unknown) => {
  const at = text(value);
  return !at || Date.parse(at) >= Date.parse(LENT_UNTIL_GIVEN_UP) ? null : at;
};

async function shown(ctx: Ctx, loans: HostRecord[]): Promise<LoanOut[]> {
  const get = (key: string) => loans.flatMap((l) => text(l.values[key]) ?? []);
  const [hireRows, unitRows, names] = await Promise.all([
    allOf(ctx, "record.list", HIRE, "id", get("hire")),
    allOf(ctx, "record.list", UNIT, "id", get("unit")),
    namesOf(ctx, get("person")),
  ]);
  const hireOf = new Map(hireRows.map((r) => [r.id, r.values]));
  const unitOf = new Map(unitRows.map((r) => [r.id, r.values]));
  return loans.map((l) => {
    const v = l.values;
    const hire = hireOf.get(String(v.hire)) ?? {};
    const unit = unitOf.get(String(v.unit)) ?? {};
    const personId = text(v.person);
    return {
      id: l.id,
      name: text(v.name) ?? text(hire.name) ?? "",
      hireId: String(v.hire),
      hire: text(hire.name) ?? "",
      kind: hire.kind === "locker" ? "locker" : "gear",
      size: text(unit.size),
      personId,
      person: (personId && names.get(personId)) || "Somebody whose record was deleted",
      state: v.state as LoanOut["state"],
      outAt: String(v.outAt),
      due: dueOf(v.due),
      each: LENT_EACH.find((e) => e === v.each) ?? "once",
      paidTo: text(v.paidTo),
      price: num(v.price) ?? 0,
      notBack: num(hire.notBack),
      charged: num(v.charged),
      shared: unit.shared === true,
      location: text(unit.location),
    };
  });
}

const loanNow = async (ctx: Ctx, loanId: string): Promise<LoanOut> => {
  const record = await ctx.ops.call<HostRecord>("record.get", { object: LOAN, id: loanId });
  return (await shown(ctx, [record]))[0] as LoanOut;
};

/** How far ahead "Needed for a class" looks. */
const AHEAD_MS = 24 * 3_600_000;

export const whatsOut = defineTool({
  description:
    "Who has something of ours: everything out now, the late ones first and then by when it is due " +
    "back, and what is kept for a booking in the next day, to hand out. Read-only.",
  input: z.object({
    location: id.optional().describe("Only what is kept at this location, or at none"),
    personId: id.optional().describe("Only this person's"),
  }),
  output: z.object({
    out: z.array(loanOut),
    needed: z.array(loanOut),
    timezone: z.string().nullable(),
  }),
  risk: "read",
  permission: LEND,
  async handler(input, ctx) {
    const whose = input.personId ? [is("person", input.personId)] : [];
    const until = new Date(Date.now() + AHEAD_MS).toISOString();
    const [out, needed, zone] = await Promise.all([
      all(ctx, "record.list", LOAN, {
        filter: { and: [among("state", HAS_ONE), ...whose] },
        sort: { field: "due", direction: "asc" },
      }),
      all(ctx, "record.list", LOAN, {
        filter: {
          and: [is("state", "booked"), { field: "outAt", op: "lte", value: until }, ...whose],
        },
        sort: { field: "outAt", direction: "asc" },
      }),
      ctx.ops.call<{ timezone: string | null }>("settings.timezone", {}),
    ]);
    const rows = (await shown(ctx, [...out, ...needed])).filter(
      (l) => !input.location || l.location === null || l.location === input.location,
    );
    return {
      out: [...rows.filter((l) => l.state === "late"), ...rows.filter((l) => l.state === "out")],
      needed: rows.filter((l) => l.state === "booked"),
      timezone: zone.timezone,
    };
  },
});

const choice = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  picture: picture.nullable(),
  kind: z.enum(["gear", "locker"]),
  ways: z.array(z.object({ each, price: z.number(), full: z.number() })),
  left: z.number(),
  dueBack: z.string(),
  units: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      size: z.string().nullable(),
      left: z.number(),
      place: z.string().nullable().describe("Which location it is at; null where there is one"),
    }),
  ),
});
interface Options {
  currency: string | null;
  items: {
    id: string;
    name: string;
    ways: { each: (typeof LENT_EACH)[number]; price: number; full: number }[];
    left: number;
    dueBack: string;
    units: { id: string; name: string; left: number; place: string | null }[];
  }[];
}

/** What is free now for one person, with its words and picture. */
async function choicesFor(
  ctx: Ctx,
  op: "record.list" | "public.list",
  ask: Record<string, unknown>,
) {
  const options = await ctx.ops.call<Options>("lend.options", { object: LOAN, ...ask });
  const ids = options.items.map((i) => i.id);
  const [about, units] = await Promise.all([
    allOf(ctx, op, HIRE, "id", ids),
    allOf(ctx, op, UNIT, "hire", ids),
  ]);
  const sizes = new Map(units.map((u) => [u.id, text(u.values.size)]));
  return {
    currency: options.currency,
    hires: options.items.map((item) => {
      const v = about.find((a) => a.id === item.id)?.values ?? {};
      return {
        ...item,
        description: text(v.description),
        picture: pictureOf(v.picture),
        kind: v.kind === "locker" ? ("locker" as const) : ("gear" as const),
        units: item.units.map((u) => ({
          id: u.id,
          name: u.name,
          size: sizes.get(u.id) ?? null,
          left: u.left,
          place: u.place,
        })),
      };
    }),
  };
}

export const hireChoices = defineTool({
  description:
    "What is free to lend now at the desk, for one person: each thing with how many are left, which " +
    "ones, what each way of having it costs them and when it would be due back. Read-only.",
  input: z.object({ personId: id.optional(), location: id.optional() }),
  output: z.object({ hires: z.array(choice), currency: z.string().nullable() }),
  risk: "read",
  permission: LEND,
  handler: (input, ctx) => choicesFor(ctx, "record.list", input),
});

const loanAnswer = z.object({ loan: loanOut });

/** The first one free at a location; undefined when none was chosen, and the host picks any. */
async function freeAt(
  ctx: Ctx,
  { hire, location, each, due }: { hire: string; location?: string; each: string; due?: string },
): Promise<string | undefined> {
  if (!location) return undefined;
  const { items } = await ctx.ops.call<Options>("lend.options", {
    object: LOAN,
    of: hire,
    location,
    ...(due ? { to: due } : each === "once" ? {} : { to: LENT_UNTIL_GIVEN_UP }),
  });
  const unit = items[0]?.units[0]?.id;
  if (!unit) throw new OpsCallError("conflict", "None is free here. Look at another location.");
  return unit;
}

export const lendOne = defineTool({
  description:
    "Lend something at the desk to one person, now. The host picks a free one unless `unit` names " +
    "one, at `location` when that is given, says when it is due back, and puts what it costs on their " +
    "next payment, or on an order to pay when they have none coming.",
  input: z.object({
    hire: id,
    personId: id,
    each: each.default("once"),
    unit: id.optional(),
    location: id.optional().describe("Where it is lent: only one kept there, or at none"),
    due: when.optional().describe("When it is due back, if not the usual time"),
  }),
  output: loanAnswer,
  risk: "write",
  // It puts a price on somebody's next payment: a person's press, or a person's yes.
  personApproves: true,
  permission: LEND,
  async handler(input, ctx) {
    const unit = input.unit ?? (await freeAt(ctx, input));
    const made = await ctx.ops.call<HostRecord>("record.create", {
      object: LOAN,
      values: {
        hire: input.hire,
        person: input.personId,
        each: input.each,
        ...(unit ? { unit } : {}),
        ...(input.due ? { due: input.due } : {}),
      },
    });
    return { loan: await loanNow(ctx, made.id) };
  },
});

const loanId = id.describe("The hire's id (whatsOut)");

/** Moves a hire from a state it is read in, so two people pressing at once do it once. */
async function moved(
  ctx: Ctx,
  loan: string,
  to: string,
  values: Record<string, unknown> = {},
): Promise<{ loan: LoanOut }> {
  const now = await ctx.ops.call<HostRecord>("record.get", { object: LOAN, id: loan });
  const from = String(now.values.state);
  if (from !== to) {
    await ctx.ops.call("record.update", {
      object: LOAN,
      id: loan,
      from,
      values: { ...values, state: to },
    });
  }
  return { loan: await loanNow(ctx, loan) };
}

export const handOut = defineTool({
  description:
    "Hand out something kept for a booking. `unit` names the one they took, when it is not the one " +
    "kept (another size).",
  input: z.object({ loanId, unit: id.optional() }),
  output: loanAnswer,
  risk: "write",
  permission: LEND,
  async handler(input, ctx) {
    if (!input.unit) return moved(ctx, input.loanId, "out");
    const unit = await ctx.ops.call<HostRecord>("record.get", { object: UNIT, id: input.unit });
    return moved(ctx, input.loanId, "out", { unit: unit.id, name: text(unit.values.name) });
  },
});

export const giveBack = defineTool({
  description:
    "Something hired is back: it is free for the next person at once. For a locker, this ends it, " +
    "and nothing more is charged from today.",
  input: z.object({ loanId }),
  output: loanAnswer,
  risk: "write",
  permission: LEND,
  handler: (input, ctx) => moved(ctx, input.loanId, "back", { backAt: new Date().toISOString() }),
});

export const putBackOut = defineTool({
  description: "Undo giveBack: they still have it. Refused when somebody else has it by now.",
  input: z.object({ loanId }),
  output: loanAnswer,
  risk: "write",
  permission: LEND,
  handler: (input, ctx) => moved(ctx, input.loanId, "out", { backAt: null }),
});

export const longer = defineTool({
  description:
    "Give somebody longer with something: a new time it is due back. Refused when it is promised to " +
    "somebody else before then.",
  input: z.object({ loanId, due: when }),
  output: loanAnswer,
  risk: "write",
  permission: LEND,
  async handler(input, ctx) {
    const loan = await loanNow(ctx, input.loanId);
    await ctx.ops.call("record.update", {
      object: LOAN,
      id: input.loanId,
      ...(loan.state === "late" ? { from: "late" } : {}),
      values: { due: input.due, ...(loan.state === "late" ? { state: "out" } : {}) },
    });
    return { loan: await loanNow(ctx, input.loanId) };
  },
});

// --- In the app -----------------------------------------------------------------------------------

const mineOut = z.object({
  id: z.string(),
  name: z.string(),
  hire: z.string(),
  kind: z.enum(["gear", "locker"]),
  state: z.enum(["booked", "out", "late"]),
  outAt: z.string(),
  due: z.string().nullable().describe("Null: theirs until they give it up"),
  each,
  paidTo: z.string().nullable(),
  price: z.number(),
});

export const myHires = defineTool({
  description:
    "A signed-in customer's own: what they have on hire or kept for a booking, with when it is due " +
    "back, and what they can take themselves, such as a free locker, with its price for them. " +
    "Read-only.",
  input: z.object({}),
  output: z.object({
    mine: z.array(mineOut),
    open: z.array(choice),
    currency: z.string().nullable(),
    timezone: z.string().nullable(),
  }),
  risk: "read",
  audiences: ["customer"],
  async handler(_input, ctx) {
    const [loans, open, zone] = await Promise.all([
      all(ctx, "my.list", LOAN, {
        filter: among("state", ["booked", ...HAS_ONE]),
        sort: { field: "due", direction: "asc" },
      }),
      choicesFor(ctx, "public.list", {}),
      ctx.ops.call<{ timezone: string | null }>("settings.timezone", {}),
    ]);
    const about = await allOf(
      ctx,
      "public.list",
      HIRE,
      "id",
      loans.flatMap((l) => text(l.values.hire) ?? []),
    );
    return {
      ...{ open: open.hires, currency: open.currency, timezone: zone.timezone },
      mine: loans.map((l) => {
        const v = l.values;
        const hire = about.find((a) => a.id === v.hire)?.values ?? {};
        return {
          id: l.id,
          name: text(v.name) ?? text(hire.name) ?? "",
          hire: text(hire.name) ?? text(v.name) ?? "",
          kind: hire.kind === "locker" ? ("locker" as const) : ("gear" as const),
          state: v.state as "booked" | "out" | "late",
          outAt: String(v.outAt),
          due: dueOf(v.due),
          each: LENT_EACH.find((e) => e === v.each) ?? "once",
          paidTo: text(v.paidTo),
          price: num(v.price) ?? 0,
        };
      }),
    };
  },
});

export const takeOne = defineTool({
  description:
    "Take something to hire, such as a locker, for the signed-in customer: one they were shown as " +
    "free (myHires). What it costs goes on their next payment. A week or a month goes on until they " +
    "give it up.",
  input: z.object({
    hire: id,
    each,
    unit: id.optional().describe("Which one; left out, any that is free at their own location"),
  }),
  output: z.object({ id: z.string(), name: z.string() }),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    const made = await ctx.ops.call<HostRecord>("my.create", {
      object: LOAN,
      values: {
        hire: input.hire,
        each: input.each,
        ...(input.unit ? { unit: input.unit } : {}),
      },
    });
    return { id: made.id, name: text(made.values.name) ?? "" };
  },
});

export const giveUp = defineTool({
  description:
    "Give up a locker or anything else the signed-in customer keeps by the week or month. Nothing " +
    "more is charged, and what they paid already stays paid. A locker is free for others at once. " +
    "Gear is theirs to bring back, by `due`, when what they paid for ends.",
  input: z.object({ id }),
  output: z.object({
    id: z.string(),
    due: z.string().nullable().describe("When to bring it back; null for a locker"),
  }),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    const loan = await ctx.ops.call<HostRecord>("my.get", { object: LOAN, id: input.id });
    const [hire] = await allOf(ctx, "public.list", HIRE, "id", [String(loan.values.hire)]);
    const locker = hire?.values.kind === "locker";
    const now = await ctx.ops.call<HostRecord>("my.update", {
      object: LOAN,
      id: input.id,
      values: locker ? { state: "back" } : { stopped: true },
    });
    return { id: input.id, due: locker ? null : dueOf(now.values.due) };
  },
});
