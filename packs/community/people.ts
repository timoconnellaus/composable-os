// Who is in a group, for the business's own people (stage 159): read, added by name and taken out.
// A child is never offered or added (ADR 2191): looking one up offers their parents and guardians,
// who are then there for that child. The host says who is a child, and refuses one whoever asks.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import { namesOf } from "./check.ts";
import { GROUP, type HostRecord, MEMBER, type Page } from "./names.ts";
import { childrenOf, codeOf, id, text, together } from "./tools.ts";

const is = (field: string, value: unknown) => ({ field, op: "eq", value });
const PAGE = 100;

interface Joins {
  person: string;
  child: boolean;
  join: string[];
}
/** Who joins for each: themselves or, for a child, their parents. */
export const joinsFor = async (ctx: ExtensionContext, people: string[]): Promise<Joins[]> =>
  people.length
    ? (await ctx.ops.call<{ people: Joins[] }>("circle.whoJoins", { people })).people
    : [];

export const groupPeople = defineTool({
  description:
    "Who is in a group now, a page at a time: each person's name and, for a children's class, the " +
    "children they are there for. Read-only.",
  input: z.object({ groupId: id, cursor: z.string().max(1000).optional() }),
  output: z.object({
    everyone: z.boolean().describe("Everyone is in it, so nobody is listed"),
    people: z.array(
      z.object({
        memberId: z.string(),
        personId: z.string(),
        name: z.string(),
        forChild: z.string().nullable(),
        childIds: z.array(z.string()),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  risk: "read",
  async handler(input, ctx) {
    const group = await ctx.ops.call<HostRecord>("record.get", {
      object: GROUP,
      id: input.groupId,
    });
    if (group.values.people === "everyone") return { everyone: true, people: [], nextCursor: null };
    const page = await ctx.ops.call<Page>("record.list", {
      object: MEMBER,
      filter: { and: [is("group", input.groupId), is("state", "in")] },
      sort: { field: "createdAt", direction: "asc" },
      limit: PAGE,
      ...(input.cursor ? { cursor: input.cursor } : {}),
    });
    const names = await namesOf(
      ctx,
      "person",
      page.items.flatMap((one) => [text(one.values.person), ...(childrenOf(one) ?? [])]),
    );
    return {
      everyone: false,
      people: page.items.flatMap((one) => {
        const person = text(one.values.person);
        // Someone in the Trash is in no chat, and has no name to show.
        if (!person || !names.has(person)) return [];
        const childIds = childrenOf(one) ?? [];
        return [
          {
            memberId: one.id,
            personId: person,
            name: names.get(person) ?? "Someone",
            forChild: together(childIds.flatMap((child) => names.get(child) ?? [])),
            childIds,
          },
        ];
      }),
      nextCursor: page.nextCursor,
    };
  },
});

export const findPeople = defineTool({
  description:
    "People to add to a group, by name or email. A child is never offered: their parents and " +
    "guardians are, each with the child they would be there for. Whoever is in it is left out. " +
    "Read-only.",
  input: z.object({ groupId: id, find: z.string().trim().min(2).max(100) }),
  output: z.object({
    people: z.array(
      z.object({
        personId: z.string(),
        name: z.string(),
        child: z.object({ id: z.string(), name: z.string() }).nullable(),
      }),
    ),
    noParent: z.array(z.string()).describe("Children found with no parent on file, by name"),
  }),
  risk: "read",
  async handler(input, ctx) {
    const { items } = await ctx.ops.call<{ items: { id: string; name: string | null }[] }>(
      "person.find",
      { query: input.find },
    );
    const names = new Map(items.map((one) => [one.id, one.name ?? "Someone"]));
    const joins = await joinsFor(ctx, [...names.keys()]);
    const offered = joins.flatMap(({ person, child, join }) =>
      join.map((one) => ({ person: one, child: child ? person : null })),
    );
    if (!offered.length) {
      return {
        people: [],
        noParent: joins.filter((one) => one.child).map((one) => names.get(one.person) ?? "Someone"),
      };
    }
    const [parents, there] = await Promise.all([
      namesOf(
        ctx,
        "person",
        offered.map((one) => one.person).filter((one) => !names.has(one)),
      ),
      ctx.ops.call<Page>("record.list", {
        object: MEMBER,
        filter: {
          and: [
            is("group", input.groupId),
            is("state", "in"),
            { field: "person", op: "in", value: [...new Set(offered.map((one) => one.person))] },
          ],
        },
        limit: PAGE,
      }),
    ]);
    const placeOf = new Map(there.items.map((one) => [text(one.values.person), one]));
    /** In it already: for themselves, or for this child. A second child is one more to be there for. */
    const isIn = (person: string, child: string | null) => {
      const place = placeOf.get(person);
      const children = childrenOf(place);
      return place !== undefined && (!children || !child || children.includes(child));
    };
    return {
      people: offered
        .filter((one) => !isIn(one.person, one.child))
        .map((one) => ({
          personId: one.person,
          name: names.get(one.person) ?? parents.get(one.person) ?? "Someone",
          child: one.child ? { id: one.child, name: names.get(one.child) ?? "Someone" } : null,
        })),
      noParent: joins
        .filter((one) => one.child && !one.join.length)
        .map((one) => names.get(one.person) ?? "Someone"),
    };
  },
});

/**
 * One more child for a parent already in a group for another. A place of their own is left as it
 * is. Whether it changed.
 */
export async function alsoFor(
  ctx: ExtensionContext,
  place: HostRecord,
  children: readonly string[],
): Promise<boolean> {
  const before = childrenOf(place);
  if (!before) return false;
  const forChild = [...new Set([...before, ...children])];
  if (forChild.length === before.length) return false;
  await ctx.ops.call("record.update", { object: MEMBER, id: place.id, values: { forChild } });
  return true;
}

export const addPerson = defineTool({
  description:
    "Puts someone in a group, back in it if they had left. With `childIds` they are there for those " +
    "children, who must be theirs, beside any they are there for already. A child is refused: only " +
    "a parent or guardian is in a group for one.",
  input: z.object({
    groupId: id,
    personId: id,
    childIds: z.array(id).min(1).max(20).optional(),
  }),
  output: z.object({ added: z.boolean() }),
  risk: "write",
  async handler(input, ctx) {
    const asked = [...new Set(input.childIds ?? [input.personId])];
    const joins = await joinsFor(ctx, asked);
    const theirs = joins.filter(
      (one) => one.join.includes(input.personId) && one.child === Boolean(input.childIds),
    );
    if (theirs.length !== asked.length) {
      throw new OpsCallError(
        "invalid_input",
        "They can't be in this group. For a child, add their parent or guardian.",
        { rule: "child" },
      );
    }
    // Written whole: back for themselves, they are not still there for a child they came with.
    const values = { state: "in", forChild: input.childIds ? asked : null };
    const { items } = await ctx.ops.call<Page>("record.list", {
      object: MEMBER,
      filter: { and: [is("group", input.groupId), is("person", input.personId)] },
      limit: 1,
    });
    const before = items[0];
    if (before?.values.state === "in") return { added: await alsoFor(ctx, before, asked) };
    if (before) {
      await ctx.ops.call("record.update", { object: MEMBER, id: before.id, values });
      return { added: true };
    }
    try {
      await ctx.ops.call("record.create", {
        object: MEMBER,
        values: { group: input.groupId, person: input.personId, ...values },
      });
      return { added: true };
    } catch (error) {
      // Added by somebody else a moment ago.
      if (codeOf(error) === "conflict") return { added: false };
      throw error;
    }
  },
});

export const takeOut = defineTool({
  description:
    "Takes someone out of a group. They stop reading it and its chat at once; what they said " +
    "stays, and a later booking does not put them back.",
  input: z.object({ memberId: id }),
  output: z.object({ out: z.boolean() }),
  risk: "write",
  async handler(input, ctx) {
    await ctx.ops.call("record.update", {
      object: MEMBER,
      id: input.memberId,
      values: { state: "left" },
    });
    return { out: true };
  },
});
