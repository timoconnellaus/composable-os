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

/** More than any client installs; past it the one read longest ago goes. */
const MOST_KEPT = 60;
const manifests = clientState(() => ({
  kept: new Map<string, ExtensionManifest>(),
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
  const rows = (await query.execute()).map((row) => ({
    id: row.id,
    source: row.source,
    status: row.status,
    row: row.row_version,
    key: JSON.stringify([
      row.id,
      row.row_version,
      row.version,
      row.commit_oid,
      row.installed_at,
      row.updated_at,
    ]),
  }));
  const missing = rows.filter((row) => !kept.has(row.key)).map((row) => row.id);
  const read = missing.length
    ? await db
        .selectFrom("core_extensions")
        .select(["id", "manifest"])
        .select(version)
        .where("id", "in", missing)
        .execute()
    : [];
  return rows.flatMap(({ key, row, ...extension }) => {
    const now = read.find((one) => one.id === extension.id);
    const stored = kept.get(key) ?? (now && frozen(jsonColumn<ExtensionManifest>(now.manifest)));
    // Removed between the two reads: gone.
    if (!stored) return [];
    // Written between the two reads: answered as it is now, not kept under the older row.
    if (!now || now.row_version === row) {
      kept.delete(key);
      kept.set(key, stored);
      if (kept.size > MOST_KEPT) kept.delete(kept.keys().next().value as string);
    }
    return [{ ...extension, stored }];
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
