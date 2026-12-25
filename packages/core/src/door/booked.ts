// What a Person has booked around now (stage 169, ADR 2291), across every object whose records book
// one and say when they came (`personRules.came`): it opens the door a little before it starts, and
// checking in ticks it.
import type { Kysely } from "kysely";
import { registryFieldName } from "../extensions/naming.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { titleOf } from "../operations/record-defaults.ts";
import { bookedThing } from "../person-stops/enforce.ts";
import { viewColumnOf } from "../records/columns.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";

export interface BookedNow {
  object: ObjectDefinition;
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  /** They have been marked as here. */
  came: boolean;
}

/** The most bookings of one person around now that are read. */
const BOOKINGS_READ = 50;

/** The states of `enter` the host may move out of, into the state that says they came. */
export function tickedFrom(object: ObjectDefinition): string[] {
  const rules = object.personRules;
  const to = rules?.came?.state;
  if (!rules || !to) return [];
  return rules.enter.filter((state) =>
    (object.states?.moves ?? []).some(
      (m) =>
        m.to === to &&
        m.by.includes("host") &&
        (Array.isArray(m.from) ? m.from : [m.from]).includes(state),
    ),
  );
}

/** What a person has booked, or came to, that ends after `from` and starts before `until`. */
export async function bookedBetween(
  ctx: Pick<HandlerContext, "db">,
  personId: string,
  from: string,
  until: string,
): Promise<BookedNow[]> {
  const out: BookedNow[] = [];
  const reader = orgReader(ctx.db);
  for (const object of listObjects()) {
    const rules = object.personRules;
    const states = tickedFrom(object);
    if (!rules?.came || !states.length) continue;
    const person = columnOf(object, rules.person);
    const state = columnOf(object, object.states?.field);
    // Its times are its own fields, or those of the one record it names (the SDK's check).
    const via = rules.at.includes(".") ? rules.at.split(".")[0] : undefined;
    const link = columnOf(object, via);
    const times = via ? relationTarget(object, via) : object;
    const time = (path: string) => {
      const name = path.split(".").at(-1) as string;
      return times && object.extension && via
        ? columnOf(times, registryFieldName(object.extension, times.name, name))
        : times && columnOf(times, name);
    };
    const starts = time(rules.at);
    const ends = time(rules.came.ends);
    if (!person || !state || !times || !starts || !ends || (via && !link)) continue;
    // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
    const db = ctx.db as Kysely<any>;
    const on = via ? "h" : "t";
    let query = db.selectFrom(visibleSource(reader, object, "t"));
    if (via) query = query.innerJoin(visibleSource(reader, times, "h"), "h.id", `t.${link}`);
    const rows = (await query
      .selectAll("t")
      .select([`${on}.${starts} as came_starts`, `${on}.${ends} as came_ends`])
      .where(`t.${person}`, "=", personId)
      .where(`t.${state}`, "in", [...states, rules.came.state])
      .where(`${on}.${ends}`, ">", from)
      .where(`${on}.${starts}`, "<", until)
      .limit(BOOKINGS_READ)
      .execute()) as Record<string, unknown>[];
    for (const row of rows) {
      const values: Record<string, unknown> = {};
      for (const field of object.fields) {
        const at = viewColumnOf(field);
        if (at && Object.hasOwn(row, at)) values[field.name] = row[at];
      }
      const kind = (await bookedThing(ctx, object, values)).what[0];
      out.push({
        object,
        id: String(row.id),
        title: (kind ? await titleOf(reader, kind.object, kind.id) : null) ?? object.label,
        startsAt: String(row.came_starts),
        endsAt: String(row.came_ends),
        came: row[state] === rules.came.state,
      });
    }
  }
  return out.sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id));
}

function columnOf(object: ObjectDefinition, name: string | undefined): string | null {
  const field = name ? object.fields.find((f) => f.name === name) : undefined;
  return field ? viewColumnOf(field) : null;
}

function relationTarget(object: ObjectDefinition, name: string): ObjectDefinition | undefined {
  const to = object.fields.find((f) => f.name === name)?.options?.to;
  return to ? getObject(to) : undefined;
}
