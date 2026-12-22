// Stored email bodies on one runner of two clients (stage 66; ADR 0616): two clients syncing the
// same message id write the same key, kept apart by the files wrapper in the one bucket. The
// sending checks that were beside this moved to the Node suite with the email-send module (stage
// 73 step 6): test/email-send-module-per-client.test.ts and test/host-mail-clients.test.ts.
import { environmentFor } from "@composable-os/db/client-environment";
import { env } from "@composable-os/db/testing/env";
import { setUpTwoClients, TWO_CLIENTS } from "@composable-os/db/testing/two-clients";
import { beforeAll, describe, expect, it } from "vitest";

const { a, b } = TWO_CLIENTS;
const host = env as unknown as Env;

async function clientEnv(id: string): Promise<Env> {
  const found = await environmentFor(host, id);
  if (!found.served) throw new Error(`no environment for ${id}`);
  return found.env;
}

let aEnv: Env;
let bEnv: Env;

beforeAll(async () => {
  await setUpTwoClients(env);
  aEnv = await clientEnv(a.id);
  bEnv = await clientEnv(b.id);
}, 60_000);

describe("stored email bodies", () => {
  it("are each client's own under the same key: gym-b never reads gym-a's", async () => {
    // A synced body is stored as `email-bodies/<external key>` (packages/core sync/ingest.ts): two
    // clients syncing the same message id write the same key, kept apart by the files wrapper.
    const key = `email-bodies/${encodeURIComponent(`<same-${crypto.randomUUID()}@mail.test>`)}`;
    await aEnv.BLOBS?.put(key, "gym-a's body");
    expect(await bEnv.BLOBS?.get(key)).toBeNull();
    await bEnv.BLOBS?.put(key, "gym-b's body");
    expect(await (await aEnv.BLOBS?.get(key))?.text()).toBe("gym-a's body");
    expect(await (await bEnv.BLOBS?.get(key))?.text()).toBe("gym-b's body");
    // Listing the prefix shows each only its own, by its own key.
    const listed = await aEnv.BLOBS?.list({ prefix: "email-bodies/" });
    expect(listed?.objects.map((o) => o.key)).toContain(key);
    for (const o of listed?.objects ?? []) expect(o.key.startsWith("email-bodies/")).toBe(true);
    // In the one bucket, under each client's own prefix.
    expect(await (await host.BLOBS?.get(`clients/${a.id}/${key}`))?.text()).toBe("gym-a's body");
    expect(await (await host.BLOBS?.get(`clients/${b.id}/${key}`))?.text()).toBe("gym-b's body");
    expect(await host.BLOBS?.get(key)).toBeNull();
    // gym-a cannot climb out of its part to reach gym-b's.
    await expect(aEnv.BLOBS?.get(`../${b.id}/${key}`) as Promise<unknown>).rejects.toThrow();
  });
});
