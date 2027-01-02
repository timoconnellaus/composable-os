// The installed extensions, each with its stored manifest, kept between reads. A large pack's is
// about a megabyte, and every call of its tools, and every call those make in turn, needs it: kept,
// a call asks only whether the row has changed (the gym's timetable read it some forty times).
//
// Postgres gives a row a new address and writer on any write (`ctid`, `xmin`), so an upgrade or a
// changed word is never answered with an older one, nor a write that was rolled back with what it
// wrote. Each client keeps its own (clientState).

import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import type { ExtensionManifest } from "@composable-os/sdk";
import { type Kysely, sql } from "kysely";
import { clientState } from "../client-scope.ts";
import { currentProduct, inProductWords } from "../product.ts";

const manifests = clientState(() => ({
  /** By extension id, the newest one only: writing a row pushes no other pack's out. */
  kept: new Map<string, { key: string; stored: ExtensionManifest }>(),
  /** What `wordedManifest` answered last for a stored one, with the glossary it was worded in. */
  worded: new WeakMap<object, { glossary: unknown; manifest: ExtensionManifest }>(),
}));

/** Nobody changes what everybody shares. */
function frozen<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const one of Object.values(value)) frozen(one);
  }
  return value;
}

const version = sql<string>`ctid::text || ' ' || xmin::text`.as("row_version");

/** The installed extensions (all, one by id, or the one acting as `userId`), manifests as stored. */
export async function installedExtensions(
  db: Kysely<CoreDatabase>,
  which: { id?: string; userId?: string },
) {
  const { kept } = manifests.get();
  let query = db
    .selectFrom("core_extensions")
    .select(["id", "source", "status", "version", "commit_oid", "installed_at", "updated_at"])
    .select(version);
  if (which.id !== undefined) query = query.where("id", "=", which.id);
  if (which.userId !== undefined) query = query.where("user_id", "=", which.userId);
  const rows = (await query.execute()).map((row) => {
    const key = JSON.stringify([
      row.id,
      row.row_version,
      row.version,
      row.commit_oid,
      row.installed_at,
      row.updated_at,
    ]);
    const held = kept.get(row.id);
    return {
      extension: { id: row.id, source: row.source, status: row.status },
      row: row.row_version,
      key,
      // Held from here on, so nothing another call does to what is kept changes this answer.
      stored: held?.key === key ? held.stored : undefined,
    };
  });
  // A removed pack's goes with it.
  const there = new Set(rows.map((row) => row.extension.id));
  const asked = which.id !== undefined ? [which.id] : which.userId === undefined ? kept.keys() : [];
  for (const id of asked) if (!there.has(id)) kept.delete(id);
  const missing = rows.filter((row) => !row.stored).map((row) => row.extension.id);
  const read = missing.length
    ? await db
        .selectFrom("core_extensions")
        .select(["id", "manifest"])
        .select(version)
        .where("id", "in", missing)
        .execute()
    : [];
  return rows.flatMap(({ extension, row, key, stored }) => {
    if (stored) return [{ ...extension, stored }];
    const now = read.find((one) => one.id === extension.id);
    // Removed between the two reads: gone.
    if (!now) return [];
    const manifest = frozen(jsonColumn<ExtensionManifest>(now.manifest));
    // Written between the two reads: answered as it is now, not kept under the older row.
    if (now.row_version === row) kept.set(extension.id, { key, stored: manifest });
    return [{ ...extension, stored: manifest }];
  });
}

/** A stored manifest in the words of the product the code runs under (ADR 1400). */
export function wordedManifest(stored: ExtensionManifest): ExtensionManifest {
  const { worded } = manifests.get();
  const glossary = currentProduct()?.glossary;
  const last = worded.get(stored);
  if (last && last.glossary === glossary) return last.manifest;
  const manifest = frozen(inProductWords(stored));
  worded.set(stored, { glossary, manifest });
  return manifest;
}
