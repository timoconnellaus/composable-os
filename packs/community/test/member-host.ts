// The host a member's tools call, over plain rows: what each test gives is what this member may see.
import { OpsCallError } from "@composable-os/sdk";
import { createTestHost } from "@composable-os/sdk/testing";
import extension from "../index.ts";

export type Values = Record<string, unknown>;
export type Row = { id: string; values: Values };
type Filter = { and?: Filter[]; field?: string; op?: string; value?: unknown };

const matches = (row: Row, filter?: Filter): boolean => {
  if (!filter) return true;
  if (filter.and) return filter.and.every((one) => matches(row, one));
  const has = row.values[filter.field ?? ""];
  if (filter.op === "in") return (filter.value as unknown[]).includes(has);
  // Times, all written the same way.
  if (filter.op === "lte") return has !== undefined && String(has) <= String(filter.value);
  if (filter.op === "gt") return has !== undefined && String(has) > String(filter.value);
  return has === filter.value;
};

/** A list as the host answers one: what matches, in order, up to the limit. */
function list(rows: Row[], input: Values): { items: Row[]; nextCursor: null } {
  const sort = input.sort as { field: string; direction: string } | undefined;
  const items = rows.filter((row) => matches(row, input.filter as Filter));
  if (sort) {
    const way = sort.direction === "desc" ? -1 : 1;
    items.sort((a, b) =>
      String(a.values[sort.field]) < String(b.values[sort.field]) ? -way : way,
    );
  }
  return { items: items.slice(0, (input.limit as number | undefined) ?? 50), nextCursor: null };
}

/** The host's own-record operations over plain rows, as one member may see them. */
export function app(rows: Record<string, Row[]> = {}, standing: Values = {}, clash?: string) {
  const calls: [string, Values][] = [];
  const of = (object: unknown) => {
    const name = String(object).replace("community.", "");
    rows[name] ??= [];
    return rows[name];
  };
  const find = (input: Values) => {
    const row = of(input.object).find((one) => one.id === input.id);
    if (!row) throw new OpsCallError("not_found", "Not found");
    return row;
  };
  const kept =
    (name: string, act: (input: Values) => unknown) =>
    (input: unknown): unknown => {
      calls.push([name, input as Values]);
      return act(input as Values);
    };
  const host = createTestHost(extension, {
    operations: {
      "circle.standing": () => ({
        on: true,
        refusal: null,
        pausedUntil: null,
        everyone: true,
        photos: true,
        name: "Tom F",
        business: "Kestrel Lane Gym",
        replies: { "community.comment": true, "community.like": true },
        settings: { houseRules: "Be kind.", contact: "hello@example.com" },
        ...standing,
      }),
      "circle.replies": (input) => ({
        posts: (input.ids as string[]).map((id) => ({
          id,
          replies: { "community.like": { count: 3, mine: true } },
        })),
      }),
      "my.list": (input) => list(of(input.object), input as Values),
      "circle.pictures": (input) => ({
        pictures: of(input.object)
          .filter((row) => (input.ids as string[]).includes(row.id) && row.values.face)
          .map((row) => ({ id: row.id, picture: row.values.face })),
      }),
      // The Content pack's, under "content.category" and "content.post"; not on where neither is.
      "public.list": (input) => {
        if (!rows["content.category"]) {
          const object = "content.category";
          throw new OpsCallError("invalid_input", `Unknown object "${object}"`, { object });
        }
        return list(of(input.object), input as Values);
      },
      "content.list": (input) => list(of(input.object), input as Values),
      "my.get": (input) => find(input as Values),
      "my.create": kept("create", (input) => {
        if (clash) throw new OpsCallError(clash, "Already there");
        const row = { id: `new_${calls.length}`, values: { ...(input.values as Values) } };
        of(input.object).push(row);
        return row;
      }),
      "my.update": kept("update", (input) => Object.assign(find(input).values, input.values)),
      "my.delete": kept("delete", (input) => {
        const list = of(input.object);
        list.splice(list.indexOf(find(input)), 1);
        return {};
      }),
    },
  });
  const caller = { kind: "customer", customerId: "cus_1", personId: "per_tom" } as never;
  return {
    rows,
    calls,
    run: <T = Values>(tool: string, input: Values = {}) => host.runTool<T>(tool, input, { caller }),
  };
}
