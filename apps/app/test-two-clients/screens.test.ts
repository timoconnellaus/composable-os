// Screens on a many-client host (stage 83 step 4, ADRs 1030 and 1032): a TV is paired at one
// client's desk hostname, through the app's real entry, and is that client's screen only. Its
// credential is not a device at the other client, and a pairing code one client's TV shows is not
// a code the other's admin can type. All names here are fixture names.
import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { type ActingUser, invoke, invokeByName, newId } from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { environmentFor } from "@composable-os/db/client-environment";
import {
  NOT_STAFF_HOSTNAMES,
  setUpTwoClients,
  TWO_CLIENTS,
} from "@composable-os/db/testing/two-clients";
import { beforeAll, describe, expect, it } from "vitest";
import { type AppParts, hostFetch } from "../src/server/entry.ts";
import { DEVICE_COOKIE, PAIRING_COOKIE } from "../src/server/http/desk.ts";

const { a, b } = TWO_CLIENTS;
const host = env as unknown as Env;
const parts: AppParts = {
  app: { fetch: () => new Response("app") },
  start: () => new Response("start"),
};
const DESK = NOT_STAFF_HOSTNAMES.desk;

async function clientEnv(id: string) {
  const found = await environmentFor(host, id);
  if (!found.served) throw new Error(`no environment for ${id}`);
  return found.env as Env & { DESK_SECRET?: string };
}

async function deskCall(name: string, cookie = "") {
  const ctx = createExecutionContext();
  const response = await hostFetch(
    new Request(`https://${DESK}/api/desk/${name}`, {
      method: "POST",
      headers: {
        origin: `https://${DESK}`,
        "content-type": "application/json",
        "user-agent": "Fixture TV browser",
        "cf-connecting-ip": "192.0.2.40",
        ...(cookie ? { cookie } : {}),
      },
      body: "{}",
    }),
    host,
    ctx,
    parts,
  );
  await waitOnExecutionContext(ctx);
  return response;
}

const cookieOf = (response: Response, name: string) =>
  response.headers
    .getSetCookie()
    .find((c) => c.startsWith(`${name}=`))
    ?.split(";")[0];

async function adminAt(clientId: string): Promise<ActingUser> {
  const clientEnvironment = await clientEnv(clientId);
  const id = newId("user");
  const at = new Date().toISOString();
  await createCrmDb(clientEnvironment.DB)
    .query.insertInto("core_user")
    .values({
      id,
      name: "Fixture admin",
      email: `${id.toLowerCase()}@example.test`,
      email_verified: 1,
      created_at: at,
      updated_at: at,
      role: "admin",
    } as never)
    .execute();
  return { id, email: `${id.toLowerCase()}@example.test`, name: "Fixture admin", role: "admin" };
}

async function staffAt(clientId: string, user: ActingUser) {
  const clientEnvironment = await clientEnv(clientId);
  return {
    actor: "human" as const,
    user,
    origin: { surface: "ui" as const },
    db: createCrmDb(clientEnvironment.DB),
    desk: { secret: clientEnvironment.DESK_SECRET as string, origin: `https://${DESK}` },
  };
}

beforeAll(async () => {
  await setUpTwoClients(host);
}, 120_000);

describe("a screen on a many-client host", () => {
  it("is paired at its client's desk hostname, and is nothing at the other client", async () => {
    const clientA = await clientEnv(a.id);
    const clientB = await clientEnv(b.id);
    expect(clientA.DESK_SECRET).toBeTruthy();
    const adminA = await adminAt(a.id);
    const adminB = await adminAt(b.id);

    // The TV at gym-a's desk asks to be paired; gym-a's admin types its code.
    const started = await deskCall("screen.pairStart");
    expect(started.status, await started.clone().text()).toBe(200);
    const { code } = ((await started.json()) as { data: { code: string } }).data;
    const pairing = cookieOf(started, PAIRING_COOKIE) as string;
    expect(pairing).toBeTruthy();

    // Typed at gym-b, gym-a's code is not a code.
    const atB = await invoke(
      "screen.pair",
      { code, name: "Fixture TV" },
      await staffAt(b.id, adminB),
    ).catch((error: { details?: { rule?: string } }) => error);
    expect((atB as { details?: { rule?: string } }).details?.rule).toBe("screen_code");

    await invoke("screen.pair", { code, name: "Fixture TV" }, await staffAt(a.id, adminA));
    const polled = await deskCall("screen.pairPoll", pairing);
    expect(((await polled.json()) as { data: { state: string } }).data.state).toBe("paired");
    const device = cookieOf(polled, DEVICE_COOKIE) as string;
    expect(device).toBeTruthy();

    // At gym-a it is the screen.
    const current = await deskCall("screen.current", device);
    expect(current.status, await current.clone().text()).toBe(200);
    expect(((await current.json()) as { data: { name: string } }).data.name).toBe("Fixture TV");

    // gym-b has no desk hostname here, and its staff hostname serves no desk path.
    const ctx = createExecutionContext();
    const elsewhere = await hostFetch(
      new Request(`https://${b.hostname}/api/desk/screen.current`, {
        method: "POST",
        headers: { cookie: device, "content-type": "application/json" },
        body: "{}",
      }),
      host,
      ctx,
      parts,
    );
    await waitOnExecutionContext(ctx);
    expect([403, 404]).toContain(elsewhere.status);
    expect(await elsewhere.text()).not.toContain("Fixture TV");
    // And were gym-b's desk asked with gym-a's credential, it is no device there.
    const credential = device.slice(DEVICE_COOKIE.length + 1);
    const refused = await invokeByName(
      "screen.current",
      {},
      {
        principal: { kind: "device" },
        db: createCrmDb(clientB.DB),
        desk: {
          secret: clientB.DESK_SECRET as string,
          origin: `https://${DESK}`,
          request: {
            credential,
            token: null,
            userAgent: "Fixture TV browser",
            address: "192.0.2.40",
            issue: () => undefined,
          },
        },
      },
    ).catch((error: { details?: { rule?: string } }) => error);
    expect((refused as { details?: { rule?: string } }).details?.rule).toBe("device_not_enrolled");
  });
});
