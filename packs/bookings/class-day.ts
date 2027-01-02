// What staff's screens say of a class on the day (stage 173): the most it takes now and by how many
// it is over, who else gives it, the places kept for staff, whether people just turn up, and whether
// it has too few people. The host works each out (capacity.kept, state.ahead); this reads them.
import { type ExtensionContext, z } from "@composable-os/sdk";
import { type Small, smallOf } from "./ahead.ts";
import { BOOKING, CLASS, everyPage, flag, type RecordShape, text } from "./tools.ts";

const CLASS_COACH = "bookings.classcoach";

export const dayOut = z.object({
  turnUp: z.boolean().describe("Nobody books it: people just turn up, and staff tick them in"),
  limit: z
    .number()
    .nullable()
    .describe("The most it takes now: fewer than its places while its staff members take fewer"),
  over: z.number().describe("How many more have a place than it takes now. Nobody loses theirs"),
  unstaffed: z
    .boolean()
    .describe("Places are counted for each staff member and nobody gives it yet: it takes nobody"),
  forStaff: z.number().describe("Places only staff can give out now"),
  also: z
    .array(
      z.object({
        id: z.string().describe("The record that puts them on this class"),
        staffMemberId: z.string().nullable(),
        name: z.string().nullable(),
        everyWeek: z.boolean(),
      }),
    )
    .describe("Who else gives it, beside its staff member"),
  short: z
    .object({
      at: z.string().describe("When it is looked at"),
      needs: z.number(),
      has: z.number(),
      byItself: z.boolean().describe("True: it is called off then. False: staff are asked"),
    })
    .nullable()
    .describe("While it has fewer people than it needs; null once it has enough, or is kept on"),
});
export type ClassDay = z.infer<typeof dayOut>;

interface Kept {
  each: number | null;
  people: number;
  limit: number;
  over: number;
  staff: number;
}

/** Too few now, and not left on by the host at the time it looked. */
const stillShort = (now: number) => (one: Small) =>
  one.has < one.needs && !(one.byItself && Date.parse(one.at) <= now);

/** Each class's facts for the day, by its id. */
export async function classDays(
  ctx: ExtensionContext,
  classes: readonly RecordShape[],
  types: Map<string, Record<string, unknown>>,
  namesOf: (ids: (string | null)[]) => Promise<Map<string, Record<string, unknown>>>,
): Promise<Map<string, ClassDay>> {
  const out = new Map<string, ClassDay>();
  if (!classes.length) return out;
  const ids = classes.map((c) => c.id);
  const now = Date.now();
  const on = classes.filter((c) => text(c.values.state) === "scheduled");
  const toCome = on.filter((c) => Date.parse(text(c.values.startsAt) ?? "") > now);
  const kept = new Map<string, Kept>();
  for (let i = 0; i < on.length; i += 100) {
    const { items } = await ctx.ops.call<{ items: ({ id: string } & Kept)[] }>("capacity.kept", {
      object: CLASS,
      ids: on.slice(i, i + 100).map((c) => c.id),
    });
    for (const one of items) kept.set(one.id, one);
  }
  const [also, small] = await Promise.all([
    everyPage(ctx, "record.list", {
      object: CLASS_COACH,
      filter: {
        and: [
          { field: "class", op: "in", value: ids },
          { field: "state", op: "eq", value: "booked" },
        ],
      },
    }),
    toCome.length
      ? smallOf(
          ctx,
          toCome.map((c) => c.id),
        )
      : Promise.resolve([]),
  ]);
  const coaches = await namesOf(also.map((a) => text(a.values.staffMember)));
  const short = new Map(small.filter(stillShort(now)).map((s) => [s.id, s]));
  for (const klass of classes) {
    const type = types.get(text(klass.values.classType) ?? "");
    const most = kept.get(klass.id);
    const few = short.get(klass.id);
    out.set(klass.id, {
      turnUp: flag(type?.turnUp),
      limit: most?.limit ?? null,
      over: most?.over ?? 0,
      unstaffed: most !== undefined && most.each !== null && most.people === 0,
      forStaff: most?.staff ?? 0,
      also: also
        .filter((a) => text(a.values.class) === klass.id)
        .map((a) => ({
          id: a.id,
          staffMemberId: text(a.values.staffMember),
          name: text(coaches.get(text(a.values.staffMember) ?? "")?.name),
          everyWeek: flag(a.values.everyWeek),
        })),
      short: few ? { at: few.at, needs: few.needs, has: few.has, byItself: few.byItself } : null,
    });
  }
  return out;
}

export interface ListMarks {
  firstTime: boolean;
  birthday: boolean;
  owes: boolean;
  visits: number | null;
}

export const marksOut = z
  .object({
    firstTime: z.boolean().describe("They have not been before"),
    birthday: z.boolean().describe("It is their birthday; never said of a child"),
    owes: z.boolean().describe("They owe the business money"),
    visits: z.number().nullable().describe("The milestone this visit is: their 100th; null: none"),
  })
  .describe("What staff want to know as somebody walks in");

const NONE: ListMarks = { firstTime: false, birthday: false, owes: false, visits: null };

/** First time, a birthday and money owed, for the people on one class's list. */
export async function marksOf(
  ctx: ExtensionContext,
  klass: { id: string; startsAt: string | null },
  anyone: boolean,
): Promise<(personId: string | null) => ListMarks> {
  if (!anyone || !klass.startsAt) return () => NONE;
  const { marks } = await ctx.ops.call<{ marks: ({ personId: string } & ListMarks)[] }>(
    "person.listMarks",
    { records: BOOKING, value: klass.id, at: klass.startsAt },
  );
  const by = new Map(
    marks.map(({ personId, firstTime, birthday, owes, visits }) => [
      personId,
      { firstTime, birthday, owes, visits: visits ?? null },
    ]),
  );
  return (personId) => by.get(personId ?? "") ?? NONE;
}
