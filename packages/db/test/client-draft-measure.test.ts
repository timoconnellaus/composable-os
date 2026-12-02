// How long a preview copy holds live writes (stage 87 step 2, ADR 1091): a client's database
// filled with the demo seed, then copied under its hold, ClientDb to ClientDb, as cos-client-db
// fills a copy. Always for a small business; with MEASURE_COPY=1 also for a database of 50 MB
// (`MEASURE_COPY=1 pnpm --filter @composable-os/db exec vitest run test/client-draft-measure.test.ts`).
// The times are workerd's on the machine that runs it, printed for ADR 1091.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { type ClientDb, type ClientDbSnapshot, clientDatabase } from "../src/client-db.ts";
import {
  copyObjectName,
  fillCopy,
  fillCopyFromSnapshot,
  type SnapshotSource,
} from "../src/client-draft.ts";
import { seedDatabase } from "../src/seed.ts";
import { clientDbHold } from "../src/sql-export.ts";

const real = env as unknown as {
  CLIENT_DB: DurableObjectNamespace<ClientDb>;
  TEST_MIGRATIONS: Parameters<ClientDb["migrate"]>[0];
  MEASURE_COPY?: string;
};

async function measure(client: string, targetBytes: number) {
  const ns = real.CLIENT_DB;
  const stub = ns.get(ns.idFromName(client));
  await stub.migrate(real.TEST_MIGRATIONS);
  const live = clientDatabase(ns, client);
  for (let seed = 1; (await stub.size()) < targetBytes; seed += 1) {
    await seedDatabase(live, {
      seed,
      people: 2000,
      organisations: 600,
      activities: 600,
      tasks: 600,
    });
  }
  const bytes = await stub.size();
  const copy = clientDatabase(ns, copyObjectName(client));
  // Before: ADR 0614's export under live's hold, imported part by part.
  const exported = await fillCopy(live, copy, { hold: clientDbHold(ns, client) });
  // After: the in-object snapshot (what cos-client-db's fillCopy takes first).
  const filled = await fillCopyFromSnapshot(copy, {
    snapshot: () => stub.snapshot() as Promise<ClientDbSnapshot>,
    snapshotPart: (id, index) =>
      stub.snapshotPart(id, index) as ReturnType<SnapshotSource["snapshotPart"]>,
  });
  if (!filled) throw new Error("the snapshot was refused");
  console.log(
    `preview copy of ${client}: ${(bytes / 1_048_576).toFixed(1)} MB; export under the hold: live held ${exported.heldMs} ms, fill ${exported.tookMs} ms; ` +
      `snapshot: live waited ${filled.heldMs} ms, fill ${filled.tookMs} ms (${filled.parts} parts)`,
  );
  expect(filled.method).toBe("snapshot");
  const people = (db: D1Database) =>
    db.prepare("SELECT count(*) AS n FROM core_person").first<{ n: number }>();
  expect(await people(clientDatabase(ns, copyObjectName(client)))).toEqual(await people(live));
  // Released at the end: live takes writes again.
  await live.prepare("INSERT OR REPLACE INTO core_meta (key, value) VALUES ('after', '1')").run();
  return filled;
}

describe("how long a preview copy holds live writes", () => {
  it("for a small business (about 2 MB)", async () => {
    const filled = await measure("measure-small", 2 * 1_048_576);
    expect(filled.heldMs).toBeGreaterThan(0);
  }, 300_000);

  it.skipIf(!real.MEASURE_COPY)(
    "for a database of 50 MB",
    async () => {
      const filled = await measure("measure-large", 50 * 1_048_576);
      expect(filled.heldMs).toBeGreaterThan(0);
    },
    3_600_000,
  );
});
