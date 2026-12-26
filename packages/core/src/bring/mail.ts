// What to bring, in a reminder (stage 179, ADR 2391). The host words both parts itself, from the
// record: what this person still needs, never what they said they have; and what is good to know.
// Every name and line shown must be one a person wrote, as every value a routine email shows is.
import {
  formatMoney,
  type GearChoice,
  gearChoicesOf,
  knowWords,
  stillNeededWords,
  unroutineText,
} from "@composable-os/sdk";
import { getObject } from "../fields/index.ts";
import { locationOfRecord } from "../locations/index.ts";
import { recordAt } from "../locations/values.ts";
import { loadOrderCurrency, toMinorUnits } from "../orders/settings.ts";
import { type Db, type Fill, type Records, text, type Values } from "../routine-mail/records.ts";
import { type BringSource, documentIn } from "./gear.ts";
import { numbersSaid } from "./numbers.ts";

/** The longest each part may be: a reminder, not a leaflet. */
const GEAR_WORDS_MAX = 400;
const KNOW_WORDS_MAX = 1200;

interface Reached {
  object: string;
  id: string;
  values: Values;
}

/** The record a path of relations ends at; each relation followed is noted, as `walk` does. */
async function reached(
  records: Records,
  object: string,
  record: Values,
  path: string,
): Promise<Reached | null> {
  let at: Reached = { object, id: String(record.id), values: record };
  for (const part of path.split(".")) {
    const to = getObject(at.object)?.fields.find((f) => f.name === part)?.options?.to;
    const id = text(at.values[part]);
    if (!to || !id) return null;
    records.note(at.object, at.id, part, "link");
    const values = await records.get(to, id);
    if (!values) return null;
    at = { object: to, id, values };
  }
  return at;
}

export async function bringSlot(
  db: Db,
  records: Records,
  object: string,
  record: Values,
  name: string,
  slot: { bring: "gear" | "know"; of?: string | undefined },
  fill: Fill,
): Promise<void> {
  fill.values[name] = null;
  const spec = getObject(object)?.bringOf;
  const paths = slot.of === undefined ? spec?.of : [slot.of];
  if (!paths) return;
  const sources: Reached[] = [];
  for (const path of paths) {
    const found = await reached(records, object, record, path);
    if (found && getObject(found.object)?.bring) sources.push(found);
  }
  if (slot.bring === "know") {
    const lines: unknown[] = [];
    for (const source of sources) {
      const field = getObject(source.object)?.bring?.know;
      if (!field || !source.values[field]) continue;
      records.note(source.object, source.id, field);
      lines.push(documentIn(source.values[field]));
    }
    if (!lines.length) return;
    const booked = getObject(object);
    const location = booked ? await locationOfRecord({ db }, booked, record) : null;
    const at: Pick<BringSource, "object" | "values">[] = [];
    for (const s of sources) {
      const on = getObject(s.object);
      if (on) at.push({ object: on, values: await recordAt(db, on, s.id, s.values, location) });
    }
    const numbers = await numbersSaid(db, at, location);
    const words = knowWords(lines, numbers).map((line) => `${line}.`);
    if (words.length) say(words.join(" "), KNOW_WORDS_MAX);
    return;
  }
  if (!spec || (spec.unless && record[spec.unless] === true)) return;
  // What they were asked, and anything added since: that is not said yet either.
  const kept = new Map(
    gearChoicesOf(documentIn(record[spec.choices])).map((c) => [c.item, c] as const),
  );
  const choices: GearChoice[] = [];
  for (const source of sources) {
    const field = getObject(source.object)?.bring?.gear;
    const to = getObject(source.object)?.fields.find((f) => f.name === field)?.options?.to;
    const target = to ? getObject(to) : undefined;
    const ids = field ? documentIn(source.values[field]) : null;
    if (!field || !target?.gear || !Array.isArray(ids)) continue;
    for (const id of ids.map(String)) {
      if (choices.some((c) => c.item === id)) continue;
      const choice = kept.get(id);
      if (choice?.way === "own" || choice?.way === "none") continue;
      const item = await records.get(target.name, id);
      const title = item ? text(item[target.titleField ?? ""]) : null;
      if (!item || !title) continue;
      records.note(source.object, source.id, field, "link");
      records.note(target.name, id, target.titleField ?? "");
      choices.push({
        item: id,
        name: title,
        must: item[target.gear.must] === true,
        way: choice?.way ?? null,
        price: choice?.price ?? 0,
      });
    }
  }
  if (!choices.length) return;
  const currency = await loadOrderCurrency(db);
  const money = (amount: number) =>
    formatMoney((currency ? toMinorUnits(amount, currency) : null) ?? 0, currency ?? "") ??
    String(amount);
  const words = stillNeededWords(choices, Boolean(record[spec.paid]), money);
  if (words) say(words, GEAR_WORDS_MAX);

  function say(value: string, max: number) {
    fill.values[name] = value;
    const why = unroutineText(value, max);
    if (why) fill.problems.push({ slot: name, why: `${name} holds ${why}` });
  }
}
