// Reads the pack's records for its tools: every record that matches, however many there are, since
// a count made from part of a list would be wrong with nothing said.
import type { ExtensionContext } from "@composable-os/sdk";

export type Ctx = Pick<ExtensionContext, "ops" | "caller">;

export interface HostRecord {
  id: string;
  title?: string | null;
  values: Record<string, unknown>;
}
interface Page {
  items: HostRecord[];
  nextCursor?: string | null;
}

export const text = (value: unknown): string | null =>
  typeof value === "string" && value ? value : null;
export const num = (value: unknown): number | null => (typeof value === "number" ? value : null);
export const texts = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

export const is = (field: string, value: unknown) => ({ field, op: "eq", value });
export const among = (field: string, value: readonly string[]) => ({ field, op: "in", value });

/** Which list a caller reads with: staff, a customer's own, or what the public may read. */
export type List = "record.list" | "my.list" | "public.list";

export async function all(
  ctx: Ctx,
  op: List,
  object: string,
  query: { filter?: unknown; sort?: unknown } = {},
): Promise<HostRecord[]> {
  const out: HostRecord[] = [];
  let cursor: string | null = null;
  do {
    const page: Page = await ctx.ops.call<Page>(op, {
      object,
      ...query,
      limit: 100,
      ...(cursor ? { cursor } : {}),
    });
    out.push(...page.items);
    cursor = page.nextCursor ?? null;
  } while (cursor);
  return out;
}

/** `all`, of the records whose `field` is one of many ids, asked for in groups. */
export async function allOf(
  ctx: Ctx,
  op: List,
  object: string,
  field: string,
  ids: readonly string[],
  and: readonly unknown[] = [],
): Promise<HostRecord[]> {
  const unique = [...new Set(ids)];
  const groups = Array.from({ length: Math.ceil(unique.length / 100) }, (_, i) =>
    unique.slice(i * 100, (i + 1) * 100),
  );
  const found = await Promise.all(
    groups.map((group) => all(ctx, op, object, { filter: { and: [among(field, group), ...and] } })),
  );
  return found.flat();
}

/** The names of the people named, for a staff list. */
export async function namesOf(ctx: Ctx, ids: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const people = [...new Set(ids)];
  for (let at = 0; at < people.length; at += 100) {
    const page = await ctx.ops.call<{ items: { id: string; displayName?: string | null }[] }>(
      "person.list",
      { filter: among("id", people.slice(at, at + 100)), limit: 100 },
    );
    for (const p of page.items) out.set(p.id, p.displayName ?? "");
  }
  return out;
}
