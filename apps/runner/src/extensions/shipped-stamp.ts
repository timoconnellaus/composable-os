// The record of a finished install of the shipped extensions (issue #558, ADR 0040 as amended
// 2026-11-28). `installShipped` runs once per cos-app isolate and client; before this record each
// run asked the workspace object for every pack's commit and read every pack's row twice, so a
// release with five packs cost a new isolate's first request some fifteen calls even when nothing
// had changed. Now a run that ended with nothing failed writes, in the client's own database
// (`core_meta`, key `shipped_install`):
//
// - what was installed: a hash of this deployment's shipped list (each extension's id, version,
//   whether it is optional, and a hash of its files), with the client it was installed for
//   (`clientStampOf`: another client's record, copied into this client's database, never matches);
// - what the extensions table held then: a hash of each row's id, source and commit;
// - the outcomes, each `installed` written as `unchanged` (which it is now).
//
// The next run reads the record and the table in one query and, when both still match, asks the
// workspace object in one call whether it holds each shipped extension's recorded commit (its
// storage, no git): then it answers the outcomes again, with no install. The workspace check is
// what keeps a copied database honest: a client's database moved to another host (`cos client
// import`, `cos install --import`) arrives without this host's workspace, and its packs' source
// must be committed there again. Exports also leave the record out and imports delete it
// (packages/db sql-export.ts, `HOST_ONLY_META`). Anything that changes
// what a full run would do changes one of the two: a new release or a changed COS_PACKS or
// COS_ORG_EXTENSIONS (the list), an admin's install, rollback, eject or uninstall (the table).
// A run where a pack's install failed writes nothing, so the next isolate tries again, as before.
// A run where only the product's setup failed (stage 91, ADR 1161 as amended 2026-12-03) writes
// the record with a time to try again (`retry`), backing off from five minutes, doubling with each
// failed run, to six hours: a setup entry that keeps failing is not run again on every request.
// A release or a change to the client's packs or product changes the list, and runs it at once.
import {
  currentProduct,
  productSetupHash,
  type ShippedInstallResult,
  sha256Hex,
} from "@composable-os/core";
import { type CrmDb, dialectSql } from "@composable-os/db";
import { clientStampOf } from "@composable-os/db/client-environment";
import { sql } from "kysely";
import { clientKeyOf } from "../client-scope.ts";
import { contentHash } from "../executor/worker-code.ts";
import { type ShippedListEnv, shippedExtensions } from "./shipped-list.ts";

export const SHIPPED_STAMP_KEY = "shipped_install";

/** Whether the workspace object holds each shipped extension at its commit (one call). */
export type HoldsShipped = (commits: { id: string; commit: string }[]) => Promise<boolean>;

interface Stamp {
  list: string;
  rows: string;
  results: ShippedInstallResult[];
  /** The product's setup failed: when to run the install again, and how many runs have failed. */
  retry?: { at: string; failures: number };
}

/** The first wait after a failed setup, and the longest. */
export const SETUP_RETRY_FIRST_MS = 5 * 60_000;
export const SETUP_RETRY_MAX_MS = 6 * 60 * 60_000;

/** How long to wait after the `failures`th failed run in a row. */
export function setupRetryDelay(failures: number): number {
  return Math.min(SETUP_RETRY_FIRST_MS * 2 ** Math.max(0, failures - 1), SETUP_RETRY_MAX_MS);
}

// By environment (stage 66 step 5, ADR 0617): one client's list, with the settings it was made
// from, so a changed COS_PACKS on the same environment object is hashed again.
const listHashes = new WeakMap<object, { settings: string; hash: Promise<string> }>();

/**
 * The hash of what this deployment installs as shipped, for this client, with its product's setup
 * (stage 91, ADR 1161): a release that changes the setup, or a client moved to another product,
 * runs the install and its setup again.
 */
export async function shippedListHash(env: ShippedListEnv): Promise<string> {
  const product = currentProduct();
  const setup = product ? productSetupHash(product) : "";
  return setup ? sha256Hex(`${await packsListHash(env)}:${setup}`) : packsListHash(env);
}

/** The hash of the packs and extensions this deployment installs for this client. Once per isolate. */
function packsListHash(env: ShippedListEnv): Promise<string> {
  const key = clientKeyOf(env);
  const settings = JSON.stringify([
    env.COS_PACKS ?? "*",
    env.COS_RETIRED_PACKS ?? "",
    env.COS_ORG_EXTENSIONS ?? "",
    // The client's parts (stage 91 Part E): its product's and its additions'.
    env.COS_ADDITIONS ?? "",
    currentProduct()?.id ?? "",
  ]);
  const held = listHashes.get(key);
  if (held?.settings === settings) return held.hash;
  const hash = (async () => {
    const list = await shippedExtensions(env);
    const entries = await Promise.all(
      list.map(async (s) => [
        s.id,
        s.version,
        s.optional === true,
        await contentHash(s.files),
        // Only a retired pack's entry says so, so every other client's record stays as it was.
        ...(s.retired ? ["retired"] : []),
        // The product's switchable parts of it (stage 78 step 5), likewise only when it has some.
        ...(s.features?.length ? [["features", ...s.features]] : []),
        ...(s.retiredFeatures?.length ? [["retiredFeatures", ...s.retiredFeatures]] : []),
      ]),
    );
    return sha256Hex(JSON.stringify({ client: clientStampOf(env), entries }));
  })();
  const entry = { settings, hash };
  listHashes.set(key, entry);
  // A list that could not be read (COS_PACKS names a pack the release lacks) is read again.
  hash.catch(() => {
    if (listHashes.get(key) === entry) listHashes.delete(key);
  });
  return hash;
}

/** The stamp and a hash of the extensions table, in one query. */
async function read(
  db: CrmDb,
): Promise<{ stamp: Stamp | null; rows: string; shipped: { id: string; commit: string }[] }> {
  // The table's rows as one JSON array of [id, source, commit] (as text on both databases).
  const rowsJson = dialectSql<string | null>(db, {
    postgres: () =>
      sql`(SELECT coalesce(jsonb_agg(jsonb_build_array(id, source, commit_oid)), '[]'::jsonb)::text FROM core_extensions)`,
    sqlite: () =>
      sql`(SELECT json_group_array(json_array(id, source, commit_oid)) FROM core_extensions)`,
  });
  const result = await sql<{ stamp: string | null; rows: string | null }>`
    SELECT
      (SELECT value FROM core_meta WHERE key = ${SHIPPED_STAMP_KEY}) AS stamp,
      ${rowsJson} AS rows
  `.execute(db.query);
  const row = result.rows[0];
  const parsed = JSON.parse(row?.rows ?? "[]") as [string, string, string][];
  const rows = parsed.map((r) => JSON.stringify(r)).sort();
  const shipped = parsed
    .filter(([, source]) => source === "shipped")
    .map(([id, , commit]) => ({ id, commit }));
  let stamp: Stamp | null = null;
  try {
    stamp = row?.stamp ? (JSON.parse(row.stamp) as Stamp) : null;
  } catch {
    stamp = null;
  }
  return { stamp, rows: await sha256Hex(rows.join("\n")), shipped };
}

/**
 * The outcomes of the last install when nothing has changed since (one read, one workspace
 * call), or null: then a full install is needed.
 */
export async function stampedInstall(
  db: CrmDb,
  env: ShippedListEnv,
  holds: HoldsShipped,
  now: Date = new Date(),
): Promise<ShippedInstallResult[] | null> {
  const [list, { stamp, rows, shipped }] = await Promise.all([shippedListHash(env), read(db)]);
  if (!stamp || stamp.list !== list || stamp.rows !== rows || !Array.isArray(stamp.results)) {
    return null;
  }
  // The product's setup failed last time: run again once its wait is over.
  if (stamp.retry && now.getTime() >= Date.parse(stamp.retry.at)) return null;
  if (shipped.length && !(await holds(shipped))) return null;
  return stamp.results;
}

/**
 * Records a finished install: none where a pack's install failed. Where the product's setup
 * failed (`setupFailed`), with a time to try again, later with each failed run in a row.
 */
export async function recordInstall(
  db: CrmDb,
  env: ShippedListEnv,
  results: ShippedInstallResult[],
  options: { setupFailed?: boolean; now?: Date } = {},
): Promise<void> {
  if (results.some((r) => r.outcome === "failed")) return;
  const [list, { rows, stamp: before }] = await Promise.all([shippedListHash(env), read(db)]);
  const stamp: Stamp = {
    list,
    rows,
    results: results.map((r) => (r.outcome === "installed" ? { ...r, outcome: "unchanged" } : r)),
  };
  if (options.setupFailed) {
    // Failed runs in a row on the same list; a new list starts again from the first wait.
    const failures = (before?.list === list ? (before.retry?.failures ?? 0) : 0) + 1;
    const now = options.now ?? new Date();
    stamp.retry = {
      at: new Date(now.getTime() + setupRetryDelay(failures)).toISOString(),
      failures,
    };
  }
  const value = JSON.stringify(stamp);
  await db.query
    .insertInto("core_meta")
    .values({ key: SHIPPED_STAMP_KEY, value })
    .onConflict((oc) => oc.column("key").doUpdateSet({ value }))
    .execute();
}
