// What on sale would pay for something a Person's own pass does not (stage 182, ADR 2423), for the
// refusal's words: "Your Off-peak pass doesn't cover this. These do: Unlimited, 2 a week." Read from
// what each plan and pass type grants, by the same conditions a spend is judged by, so the answer is
// never a guess of the pack's own.
import { listObjects } from "../fields/index.ts";
import type { GrantDefinition, ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { covers, holderOf, payingObjects, rowValues, type Values } from "./records.ts";

/** How many are named: enough to choose from, short enough to read. */
const NAMED = 3;
/** The most records of one object read for it. */
const READ = 100;

/** The things on sale whose holders pay for `object`, with how each fills its holder. */
function sellers(object: ObjectDefinition) {
  const holders = new Set(payingObjects(object).map((o) => o.name));
  return listObjects().flatMap((item) =>
    [item.sellable?.recurring?.grants, item.sellable?.grants].flatMap((grants) => {
      const holder = grants && holders.has(grants.object) ? grants.object : undefined;
      return grants && holder ? [{ item, set: grants.set as GrantDefinition["set"], holder }] : [];
    }),
  );
}

/** What a record on sale would give its holder's fields. */
function granted(item: Values, id: string, set: GrantDefinition["set"]): Values {
  const out: Values = {};
  for (const [field, source] of Object.entries(set)) {
    if (source === "item") {
      out[field] = id;
      // The holder's terms read through it (`plan.rooms`) are the record's own.
      for (const [name, value] of Object.entries(item)) out[`${field}.${name}`] = value;
    } else if (source.startsWith("item.")) out[field] = item[source.slice(5)] ?? null;
  }
  return out;
}

/** The names of what is on sale to the public that covers `values`, at most three. */
export async function whatCovers(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Values,
): Promise<string[]> {
  const names: string[] = [];
  for (const { item, set, holder } of sellers(object)) {
    const when = item.public?.when;
    const def = holderOf(listObjects().find((o) => o.name === holder) as ObjectDefinition);
    const state = when && !Array.isArray(when) ? (when as { field: string; in?: unknown }) : null;
    const field = state ? item.fields.find((f) => f.name === state.field) : undefined;
    const column = field ? viewColumnOf(field) : null;
    if (!def || !column || !Array.isArray(state?.in) || !item.titleField) continue;
    const rows = (await ctx.db
      .selectFrom(visibleSource(orgReader(ctx.db), item))
      .selectAll()
      .where(column as never, "in", jsonList(state.in.map(String)) as never)
      .limit(READ)
      .execute()) as Values[];
    for (const row of rows) {
      const record = rowValues(item, row);
      const name = record[item.titleField];
      if (typeof name !== "string" || !name || names.includes(name)) continue;
      if (covers(def, object, values, granted(record, String(row.id), set))) names.push(name);
      if (names.length === NAMED) return names;
    }
  }
  return names;
}
