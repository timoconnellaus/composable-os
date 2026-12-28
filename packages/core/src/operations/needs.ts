// What something needs first: a level or a skill (stage 157, ADRs 2170 and 2171).
//
//   needs.choices   staff: everything that can be asked for here, in its lists
//   needs.check     staff, customers and visitors: what some records need, in words, and whether
//                   some people have it
//
// Both read; the rule itself is asked where someone books or buys (needs/enforce.ts). Which people
// have something is answered to staff about anyone they see, and to a customer about themselves or
// someone they act for. A visitor is told only what is needed.
import { z } from "zod";
import { ageOn } from "../ages/dates.ts";
import { savedName } from "../ages/enforce.ts";
import { birthDatesOf, businessDayAt } from "../ages/store.ts";
import { NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { type NeedRefusal, neededWords, refusalFor } from "../needs/enforce.ts";
import {
  askedItems,
  type NeedsAsked,
  neededObjects,
  neededRecords,
  needFacts,
  needsAskedOf,
} from "../needs/facts.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { isLiveDependant } from "../visibility/guardians.ts";
import { visibleSource } from "../visibility/index.ts";

const place = z.object({ object: z.string(), id: z.string(), title: z.string() });

export const needsChoices = defineOperation({
  name: "needs.choices",
  description:
    "Everything a class type, a one to one, a plan or a pass can need first: levels and skills, " +
    "by the list each is in. Empty when nothing here can be needed. Read-only.",
  input: z.object({}).strict(),
  output: z.object({
    lists: z.array(
      z.object({
        of: z.string().describe("The object, for a need's `of`: levels.level, levels.skill"),
        label: z.string().describe('What one is: "Level", "Skill"'),
        id: z.string().nullable(),
        title: z.string().nullable().describe("The list's name: Belts"),
        ordered: z.boolean().describe("One counts as every one below it, and `upTo` may be given"),
        items: z.array(z.object({ id: z.string(), title: z.string() })).describe("Lowest first"),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    const lists = [];
    for (const object of neededObjects()) {
      const groups = new Map<string | null, Awaited<ReturnType<typeof neededRecords>>>();
      for (const record of await neededRecords(ctx.db, object)) {
        const group = record.groupTitle === null ? null : record.group;
        groups.set(group, [...(groups.get(group) ?? []), record]);
      }
      for (const [id, records] of groups) {
        records.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.title.localeCompare(b.title));
        lists.push({
          of: object.name,
          label: object.label,
          id,
          title: records[0]?.groupTitle ?? null,
          ordered: object.needed?.order !== undefined,
          items: records.map((record) => ({ id: record.id, title: record.title })),
        });
      }
    }
    lists.sort(
      (a, b) =>
        Number(b.ordered) - Number(a.ordered) || (a.title ?? "").localeCompare(b.title ?? ""),
    );
    return { lists };
  },
});

/** The people a call may ask about: everyone staff see, or a customer's own and those they act for. */
async function askable(ctx: HandlerContext, ids: readonly string[]): Promise<string[]> {
  const wanted = [...new Set(ids)];
  if (!wanted.length) return [];
  const { principal } = ctx;
  if (principal.kind === "public") {
    throw new ValidationError("Sign in to see what you have", { field: "personIds" });
  }
  if (principal.kind === "customer") {
    for (const id of wanted) {
      if (id !== principal.personId && !(await isLiveDependant(ctx.db, principal.personId, id))) {
        throw new NotFoundError("person", id);
      }
    }
    return wanted;
  }
  const rows = await ctx.db
    .selectFrom(visibleSource(ctx, "person"))
    .select(["id"])
    .where("id", "in", wanted)
    .execute();
  const seen = new Set(rows.map((row) => row.id));
  return wanted.filter((id) => seen.has(id));
}

export const needsCheck = defineOperation({
  name: "needs.check",
  description:
    "What some class types, one to ones, plans or passes need first, in words (null: nothing), " +
    "and for each person asked about whether they have it today: met is false with why and where " +
    "they get it, or null when it depends on an age and they have no date of birth. A customer " +
    "asks about themselves or someone they act for; a visitor names nobody. Read-only.",
  input: z
    .object({
      object: z.string().min(1).max(81).describe("The object, e.g. bookings.classtype"),
      ids: z.array(z.string().min(1).max(64)).min(1).max(100),
      personIds: z.array(z.string().min(1).max(64)).max(200).default([]).describe("Who (per_…)"),
    })
    .strict(),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        words: z.string().nullable().describe('"Needs Reformer Intro"; null: nothing is needed'),
        needs: z
          .array(z.object({ of: z.string(), id: z.string(), upTo: z.string().nullable() }))
          .describe("The levels and skills themselves, for finding what a level opens"),
        people: z.array(
          z.object({
            personId: z.string(),
            met: z.boolean().nullable(),
            message: z.string().nullable().describe("Why not, when they do not have it"),
            from: z.array(place).describe("Where they get it. Empty: they ask"),
          }),
        ),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const object = getObject(input.object);
    if (!object?.needs) {
      throw new ValidationError(`${input.object} has nothing it can need`, {
        object: input.object,
      });
    }
    const found = await needsAskedOf(ctx.db, object, input.ids, ctx);
    const asks = [...found.values()].flat();
    const people = await askable(ctx, input.personIds);
    if (!asks.length) return { items: [...found.keys()].map(nothing(people)) };
    const today = await businessDayAt(ctx.db, ctx.now);
    const facts = await needFacts(
      ctx.db,
      asks.map((ask) => ask.needs),
      people,
      today,
    );
    const born = asks.some((ask) => ask.needs.under !== null)
      ? await birthDatesOf(ctx.db, people)
      : new Map<string, { birthDate: string }>();
    const names = new Map<string, string | null>();
    for (const id of people) names.set(id, await savedName(ctx.db, id));
    const self = ctx.principal.kind === "customer" ? ctx.principal.personId : null;
    const answer = async (asked: readonly NeedsAsked[], personId: string) => {
      const date = born.get(personId)?.birthDate;
      let refusal: NeedRefusal | null = null;
      for (const { title, needs } of asked) {
        refusal = await refusalFor(ctx, facts, {
          title,
          needs,
          who: { personId, name: names.get(personId) ?? null, self: personId === self },
          age: async () => (date ? ageOn(date, today) : null),
        });
        if (refusal) break;
      }
      return {
        personId,
        met: refusal ? (refusal.rule === "birth_date_needed" ? null : false) : true,
        message: refusal?.message ?? null,
        from: refusal?.from ?? [],
      };
    };
    const items = [];
    for (const [id, asked] of found) {
      const words = asked.flatMap(({ needs }) => neededWords(facts, needs) ?? []);
      if (!words.length) {
        items.push(nothing(people)(id));
        continue;
      }
      const answers = [];
      for (const personId of people) answers.push(await answer(asked, personId));
      items.push({
        id,
        words: words.join(". "),
        needs: asked.flatMap(({ needs }) =>
          askedItems(needs).map((item) => ({ of: item.of, id: item.id, upTo: item.upTo ?? null })),
        ),
        people: answers,
      });
    }
    return { items };
  },
});

/** The answer for a record that needs nothing: everyone may. */
const nothing = (people: readonly string[]) => (id: string) => ({
  id,
  words: null,
  needs: [],
  people: people.map((personId) => ({ personId, met: true, message: null, from: [] })),
});

export const needsOperations = [needsChoices, needsCheck] as const;
