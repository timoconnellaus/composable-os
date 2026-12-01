// Live updates on a many-client host (stage 83 step 1, ADR 1030): each client's live room is its
// own object, reached at its own address through the app's real entry. A ticket one client's read
// signed is refused by the other's room, and a topic announced at one client never reaches a
// socket at the other's, even one holding a ticket for the same topic.
import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { type LiveCaller, liveTicketSigner, newId } from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { environmentFor } from "@composable-os/db/client-environment";
import { setUpTwoClients, TWO_CLIENTS } from "@composable-os/db/testing/two-clients";
import { beforeAll, describe, expect, it } from "vitest";
import { type AppParts, hostFetch } from "../src/server/entry.ts";
import { announceLive, type LiveEnv } from "../src/server/live/index.ts";
import { LIVE_CLOSE } from "../src/server/live/room.ts";

const { a, b } = TWO_CLIENTS;
const host = env as unknown as Env;
const parts: AppParts = {
  app: { fetch: () => new Response("app") },
  start: () => new Response("start"),
};

async function clientEnv(id: string): Promise<Env & LiveEnv> {
  const found = await environmentFor(host, id);
  if (!found.served) throw new Error(`no environment for ${id}`);
  return found.env as Env & LiveEnv;
}

interface Socket {
  ws: WebSocket;
  frames: string[];
  closed: number | null;
}

async function open(hostname: string): Promise<Socket> {
  const ctx = createExecutionContext();
  const response = await hostFetch(
    new Request(`https://${hostname}/api/v1/live`, { headers: { upgrade: "websocket" } }),
    host,
    ctx,
    parts,
  );
  await waitOnExecutionContext(ctx);
  expect(response.status).toBe(101);
  const ws = response.webSocket as WebSocket;
  ws.accept();
  const socket: Socket = { ws, frames: [], closed: null };
  ws.addEventListener("message", (event) => socket.frames.push(String(event.data)));
  ws.addEventListener("close", (event) => {
    socket.closed = event.code;
  });
  return socket;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A staff account in `client`'s database, and a ticket its live read would carry. */
async function staffTicket(clientId: string, topics: string[]) {
  const clientEnvironment = await clientEnv(clientId);
  const id = newId("user");
  const at = new Date().toISOString();
  await createCrmDb(clientEnvironment.DB)
    .query.insertInto("core_user")
    .values({
      id,
      name: "Fixture coach",
      email: `${id.toLowerCase()}@example.test`,
      email_verified: 1,
      created_at: at,
      updated_at: at,
      role: "member",
    } as never)
    .execute();
  const caller: LiveCaller = { kind: "staff", id };
  const signer = liveTicketSigner({
    secret: clientEnvironment.BETTER_AUTH_SECRET as string,
    client: clientEnvironment.COS_CLIENT_ID ?? "",
  });
  return (await signer.sign(caller, topics)).ticket;
}

const SAME = "fx.session.person=per_same";

beforeAll(async () => {
  await setUpTwoClients(env);
});

describe("live rooms on a many-client host (ADR 1030)", () => {
  it("a ticket of one client is refused by the other's room", async () => {
    const ticketOfA = await staffTicket(a.id, [SAME]);
    const atB = await open(b.hostname);
    atB.ws.send(JSON.stringify({ ticket: ticketOfA }));
    await wait(200);
    expect(atB.closed).toBe(LIVE_CLOSE.ticket);

    const atA = await open(a.hostname);
    atA.ws.send(JSON.stringify({ ticket: ticketOfA }));
    await wait(200);
    expect(atA.closed).toBeNull();
    atA.ws.close();
  });

  it("a topic announced at one client never reaches the other's sockets", async () => {
    const atA = await open(a.hostname);
    const atB = await open(b.hostname);
    atA.ws.send(JSON.stringify({ ticket: await staffTicket(a.id, [SAME]) }));
    atB.ws.send(JSON.stringify({ ticket: await staffTicket(b.id, [SAME]) }));
    await wait(200);
    await announceLive(await clientEnv(a.id), [SAME]);
    await wait(450);
    expect(atA.frames).toEqual(['{"changed":[1]}']);
    expect(atB.frames).toEqual([]);
    expect(atB.closed).toBeNull();
    atA.ws.close();
    atB.ws.close();
  });
});
