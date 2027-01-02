// Message blanks in a staff member's text (stage 104 piece S3, ADR 1471).
//
// A shipped pack declares, for one of its objects, the blanks a message about a record may hold
// (`messageBlanks`, `@composable-os/sdk`): each a field of the record and the words a person picks
// it by. Here the host fills them for one text:
//   - it reads the record as the person writing (the visibility seam), so a blank adds no reach;
//   - the record must belong to the person the text goes to (its Person, or a party in a role the
//     declaration names), so a text about one person's record never goes to another;
//   - every value is written by the display helpers and checked (`messageBlankValue`): no link,
//     no address, no phone number, no markup, no brace;
//   - a blank with nothing to fill it is named, and `text.send` refuses the text before it goes.
// A blank is written in a text as the host's own details are: its label in braces, lower case
// (`{day of the visit}`). Nothing a caller passes becomes a blank's value.
import type { CoreDatabase } from "@composable-os/db";
import { jsonColumn } from "@composable-os/db";
import {
  type MessageBlanksManifest,
  type MessageBlanksObjectManifest,
  messageBlankKey,
  messageBlankValue,
} from "@composable-os/sdk";
import { type Kysely, sql } from "kysely";
import { ConflictError, NotFoundError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { loadRecord } from "../operations/record.ts";
import { loadRecords } from "../operations/record-shape.ts";
import { inProductWords } from "../product.ts";
import type { Reader } from "../visibility/index.ts";

type Db = Kysely<CoreDatabase>;
type Values = Record<string, unknown> & { id: string };

/** The record a text is about: an object by its registry name (`jobs.visit`) and a record's id. */
export interface TextAbout {
  object: string;
  id: string;
}

/** One blank of the record a text is about, as the message writer offers it. */
export interface TextBlank {
  /** How it is written in a text, in braces: `day of the visit`. */
  key: string;
  /** Its name in the pack's declaration: `jobs.visit.day`. */
  name: string;
  /** The heading it is offered under: "The visit". */
  group: string;
  /** What goes in for this record; null when there is nothing to put in. */
  value: string | null;
  /** Why there is nothing to put in. */
  problem: string | null;
}

/** The shipped, active packs' declarations, by extension id. */
async function declarations(
  db: Db,
  extension?: string,
): Promise<Map<string, MessageBlanksManifest>> {
  let query = db
    .selectFrom("core_extensions")
    .select(["id", sql<unknown>`manifest -> 'messageBlanks'`.as("messageBlanks")])
    .where("source", "=", "shipped")
    .where("status", "=", "active");
  if (extension) query = query.where("id", "=", extension);
  const out = new Map<string, MessageBlanksManifest>();
  for (const row of await query.execute()) {
    if (row.messageBlanks == null) continue;
    try {
      out.set(row.id, inProductWords(jsonColumn<MessageBlanksManifest>(row.messageBlanks)));
    } catch {
      // A manifest that cannot be read declares nothing.
    }
  }
  return out;
}

/** Every way a declared blank is written, across the installed packs. */
export async function declaredBlankKeys(db: Db): Promise<Set<string>> {
  const keys = new Set<string>();
  for (const declared of (await declarations(db)).values()) {
    for (const object of Object.values(declared)) {
      for (const blank of Object.values(object.blanks)) keys.add(messageBlankKey(blank.label));
    }
  }
  return keys;
}

/** The object a relation field of `object` points to, by registry name. */
function targetOf(object: ObjectDefinition, field: string): string | null {
  return object.fields.find((f) => f.name === field)?.options?.to ?? null;
}

/**
 * Looks up keys one at a time and reads those asked for in the same turn together, each once: a
 * list of two hundred texts reads its records in a query or two, not one a row.
 */
function together<V>(read: (keys: string[]) => Promise<ReadonlyMap<string, V>>) {
  const cache = new Map<string, Promise<V | undefined>>();
  let batch: { keys: string[]; found: Promise<ReadonlyMap<string, V>> } | null = null;
  return (key: string): Promise<V | undefined> => {
    let found = cache.get(key);
    if (!found) {
      if (!batch) {
        const keys: string[] = [];
        // After everything already waiting has had its turn to ask.
        const turn = Promise.resolve().then(() => Promise.resolve());
        batch = {
          keys,
          found: turn.then(() => {
            batch = null;
            return read(keys);
          }),
        };
      }
      batch.keys.push(key);
      found = batch.found.then((all) => all.get(key));
      cache.set(key, found);
    }
    return found;
  };
}

/** Reads records as the caller, each once. */
function recordsFor(reader: Reader) {
  const objects = new Map<string, (id: string) => Promise<Values | undefined>>();
  return async (object: string, id: string): Promise<Values | null> => {
    const definition = getObject(object);
    if (!definition) return null;
    let get = objects.get(object);
    if (!get) {
      get = together(async (ids) => {
        const records = await loadRecords(reader, definition, ids);
        return new Map([...records].map(([at, r]) => [at, { ...r.values, id: r.id }]));
      });
      objects.set(object, get);
    }
    return (await get(id)) ?? null;
  };
}

/** The people who are a party to a record in one of some roles, as `<person> <role>`. */
const partiesFor = (db: Db, object: string) =>
  together(async (records) => {
    const rows = await db
      .selectFrom("core_party")
      .select(["record_id", "person_id", "role"])
      .where("object_type", "=", object)
      .where("record_id", "in", records)
      .execute();
    const found = new Map<string, Set<string>>();
    for (const row of rows) {
      const held = found.get(row.record_id) ?? new Set();
      found.set(row.record_id, held.add(`${row.person_id} ${row.role}`));
    }
    return found;
  });

/** The value at `path` from a record, through relations; undefined when the caller cannot reach it. */
async function walk(
  get: ReturnType<typeof recordsFor>,
  object: string,
  record: Values,
  path: string,
): Promise<unknown> {
  const segments = path.split(".");
  let currentObject = object;
  let current: Values | null = record;
  for (const [i, segment] of segments.entries()) {
    if (!current) return undefined;
    const value = current[segment];
    if (i === segments.length - 1) return value;
    const definition = getObject(currentObject);
    const to = definition ? targetOf(definition, segment) : null;
    if (typeof value !== "string" || !value || !to) return undefined;
    currentObject = to;
    current = await get(to, value);
  }
  return undefined;
}

/** Whether a message about the record may go to `personId`: its Person, or a named party. */
async function belongsTo(
  parties: ReturnType<typeof partiesFor>,
  get: ReturnType<typeof recordsFor>,
  about: TextAbout,
  record: Values,
  declared: MessageBlanksObjectManifest,
  customerField: string | undefined,
  personId: string,
): Promise<boolean> {
  const path = declared.person ?? customerField;
  if (path && (await walk(get, about.object, record, path)) === personId) return true;
  if (!declared.parties?.length) return false;
  const held = await parties(about.id);
  return declared.parties.some((role) => held?.has(`${personId} ${role}`));
}

/**
 * The blanks of the record a text to `personId` is about, each with what goes in for it, read as
 * `reader`. An object that declares none has none. A record the caller cannot read is not found;
 * one that is not this person's is refused.
 */
export async function textBlanks(
  reader: Reader,
  personId: string,
  about: TextAbout,
): Promise<TextBlank[]> {
  return blanksReader(reader)(personId, about);
}

/** `textBlanks` for many texts: what several of them need is read once, and together. */
export function blanksReader(
  reader: Reader,
): (personId: string, about: TextAbout) => Promise<TextBlank[]> {
  const get = recordsFor(reader);
  const packs = new Map<string, ReturnType<typeof declarations>>();
  const parties = new Map<string, ReturnType<typeof partiesFor>>();
  return (personId, about) => {
    const extension = getObject(about.object)?.extension;
    if (extension && !packs.has(extension)) {
      packs.set(extension, declarations(reader.db, extension));
    }
    if (!parties.has(about.object)) parties.set(about.object, partiesFor(reader.db, about.object));
    return blanksOf(personId, about, {
      get,
      declared: extension ? packs.get(extension) : undefined,
      parties: parties.get(about.object) as ReturnType<typeof partiesFor>,
    });
  };
}

async function blanksOf(
  personId: string,
  about: TextAbout,
  read: {
    get: ReturnType<typeof recordsFor>;
    declared: ReturnType<typeof declarations> | undefined;
    parties: ReturnType<typeof partiesFor>;
  },
): Promise<TextBlank[]> {
  const { get } = read;
  const definition = getObject(about.object);
  const extension = definition?.extension;
  if (!definition || !extension) throw new NotFoundError(about.object, about.id);
  const local = about.object.slice(extension.length + 1);
  const declared = (await read.declared)?.get(extension)?.[local];
  const record = await get(about.object, about.id);
  if (!record) throw new NotFoundError(about.object, about.id);
  if (!declared) return [];
  const customerField = definition.customer?.field;
  if (!(await belongsTo(read.parties, get, about, record, declared, customerField, personId))) {
    throw new ConflictError("This text was not sent: what it is about is not this person's", {
      refusal: { code: "missing_detail", detail: "what the text is about is not this person's" },
    });
  }
  const group = declared.label ?? definition.label;
  const blanks: TextBlank[] = [];
  for (const [name, blank] of Object.entries(declared.blanks)) {
    const written = messageBlankValue(blank, {
      value: await walk(get, about.object, record, blank.field),
      zone: blank.zone ? await walk(get, about.object, record, blank.zone) : undefined,
      currency: blank.currency ? await walk(get, about.object, record, blank.currency) : undefined,
    });
    blanks.push({
      key: messageBlankKey(blank.label),
      name: `${about.object}.${name}`,
      group,
      value: "value" in written ? written.value : null,
      problem: "problem" in written ? written.problem : null,
    });
  }
  return blanks;
}

/**
 * Why nothing more is sent by itself about a record, or null: its pack says some of its states end
 * the matter (`over`), and it is in one of them or in the Trash. A record whose pack says nothing
 * is never over here. Read as the host: nobody is at the keyboard.
 */
export async function recordOver(reader: Reader, about: TextAbout): Promise<string | null> {
  const definition = getObject(about.object);
  const extension = definition?.extension;
  if (!definition || !extension) return null;
  const local = about.object.slice(extension.length + 1);
  const declared = (await declarations(reader.db, extension)).get(extension)?.[local];
  const field = definition.states?.field;
  if (!declared?.over?.length || !field) return null;
  const record = await loadRecord(reader, definition, about.id);
  if (!record) return `${definition.label} deleted`;
  const state = String(record.values[field] ?? "");
  if (!declared.over.includes(state)) return null;
  const options = definition.fields.find((f) => f.name === field)?.options?.choices ?? [];
  const label = options.find((choice) => choice.value === state)?.label ?? state;
  return `${definition.label} marked ${label}`;
}

const BLANK = /\{([a-z ]{1,40})\}/g;

/**
 * `words` with each blank of the record put in. `missing` names the blanks left with nothing in
 * them: one of the record's with no value, and one a pack declares (`declared`) that this text has
 * no record for. The host's own details and any other `{word}` are left for `fillText`.
 */
export function fillTextBlanks(
  words: string,
  blanks: readonly TextBlank[],
  declared: ReadonlySet<string> = new Set(),
): { words: string; missing: { key: string; why: string }[] } {
  const byKey = new Map(blanks.map((blank) => [blank.key, blank]));
  const missing: { key: string; why: string }[] = [];
  const miss = (key: string, why: string) => {
    if (!missing.some((m) => m.key === key)) missing.push({ key, why });
  };
  const filled = words.replace(BLANK, (whole, raw: string) => {
    const key = raw.trim().replace(/\s+/g, " ");
    const blank = byKey.get(key);
    if (blank) {
      if (blank.value !== null) return blank.value;
      miss(key, blank.problem ?? "it is empty");
      return whole;
    }
    if (declared.has(key)) miss(key, "this text has nothing to take it from");
    return whole;
  });
  return { words: filled, missing };
}

/** Whether the words hold anything that could be a pack's blank (a cheap look before a query). */
export function mayHoldBlanks(words: string): boolean {
  BLANK.lastIndex = 0;
  return BLANK.test(words);
}

/**
 * The words of a staff member's text with the record's blanks filled, or the refusal: a blank
 * with nothing to fill it stops the text before anything is sent or counted.
 */
export async function fillStaffTextBlanks(
  reader: Reader,
  input: { personId: string; words: string; about?: TextAbout | undefined },
): Promise<{ words: string } | { refusal: { code: "missing_detail"; detail: string } }> {
  if (!input.about && !mayHoldBlanks(input.words)) return { words: input.words };
  const blanks = input.about ? await textBlanks(reader, input.personId, input.about) : [];
  const filled = fillTextBlanks(input.words, blanks, await declaredBlankKeys(reader.db));
  const first = filled.missing[0];
  if (first) {
    return {
      refusal: {
        code: "missing_detail",
        detail: `nothing to put in {${first.key}}: ${first.why}`,
      },
    };
  }
  return { words: filled.words };
}
