// ADR 1600 (issue #924): a provider's callback on a host of many clients. Every client's OAuth
// return arrives at the deployment's one address with no client, so the state its connect flow
// sent names the client, MACed under that client's own secret; the door (callback-door.ts) checks
// it and hands the request to that client's gatekeeper, which checks its own flow as before.
//
// Two clients here, each with the environment the directory would build for it, connecting a
// Google calendar through the operator's one app (the fake provider of calendar-fakes.ts). The
// clients share this file's schema (the two-client suite keeps schemas apart), so what is shown is
// the door: which client it hands a callback to, and that it hands a refused one to nobody.
import { type ActingUser, type IntegrationRuntime, invokeByName } from "@composable-os/core";
import { nameCallbackState } from "@composable-os/db/callbacks";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import type { ClientRecord } from "@composable-os/db/registry";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
// The directory builds a client's environment; only it may, so a test reaches the builder itself.
import { buildClientEnvironment } from "../../../packages/db/src/client-environment-build.ts";
import { inClientScope } from "../src/client-scope.ts";
import { answerCallback } from "../src/connections/callback-door.ts";
import { inProcessConnections } from "../src/connections/gatekeepers.ts";
import { calendarGatekeeper, googleProvider } from "../src/connections/modules/calendar.ts";
import { ConnectionsProcess } from "../src/connections/process.ts";
import { newConnectionsKey, secretKey } from "../src/connections/seal.ts";
import { blobStore, integrationRuntime } from "../src/integrations/runtime.ts";
import { ClientRunner } from "../src/runner.ts";
import { calendarVars, FakeCalendarProvider } from "./calendar-fakes.ts";
import { createAdmin, createMember } from "./helpers.ts";

const host = env as unknown as Env;
const google = new FakeCalendarProvider("google");

const CALLBACK_HOSTNAME = "callbacks.fleet.example";
const REDIRECT = `https://${CALLBACK_HOSTNAME}/gatekeeper/google/callback`;
const ORIGIN = { a: "https://gym-a-admin.fleet.example", b: "https://gym-b-admin.fleet.example" };

/** Each client scope's environment, as the directory resolves it for the connections process. */
const scopes = new Map<string, Env>();
/** Each client's environment by its id, as the directory admits it for the door. */
const clients = new Map<string, Env>();
/** What the door handed on: the client it chose and the state the gatekeeper was given. */
const handed: { client: string; state: string | null }[] = [];
let fleet: Env;

const record = (id: string): ClientRecord =>
  ({
    id,
    environment: "live",
    status: "active",
    tier: "standard",
    repository: null,
    locationHint: null,
    schemaVersion: null,
    secretGeneration: "a1".repeat(16),
    imported: false,
  }) as ClientRecord;

const hex = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex");

function clientEnv(id: string): Env {
  const built = buildClientEnvironment(fleet, {
    client: record(id),
    settings: {},
    database: host.DB,
    derived: { CALLBACK_STATE_SECRET: hex() },
  });
  scopes.set(jobScopeOf(built), built);
  clients.set(id, built);
  return built;
}

/** A callback at the one address, through the door as the runner's `gatekeeperCallback` wires it. */
function door(vendor: string, request: Request): Promise<Response> {
  return answerCallback<Env>(vendor, request, {
    environmentOf: async (client) => clients.get(client) ?? null,
    fetchAs: (clientEnvironment, v, inner) => {
      handed.push({
        client: [...clients].find(([, e]) => e === clientEnvironment)?.[0] ?? "?",
        state: new URL(inner.url).searchParams.get("state"),
      });
      return inClientScope(clientEnvironment, () =>
        new ClientRunner(clientEnvironment).gatekeeperFetch(v, inner),
      );
    },
  });
}

function client(clientEnvironment: Env, origin: string) {
  const base = integrationRuntime(clientEnvironment);
  const integrations: IntegrationRuntime = {
    ...base,
    startConnect: (input) => base.startConnect({ ...input, appOrigin: origin }),
  };
  return <T>(user: ActingUser, name: string, input: unknown) =>
    invokeByName(name, input, {
      actor: "human" as const,
      user,
      origin: { surface: "ui" as const },
      db: clientEnvironment.DB,
      integrations,
      blobs: blobStore(clientEnvironment),
    }) as Promise<T>;
}

interface Started {
  connection: { id: string; status: string };
  connect: { url: string; nonce: string };
}

let envA: Env;
let envB: Env;
let opA: ReturnType<typeof client>;
let opB: ReturnType<typeof client>;
let admin: ActingUser;
let member: ActingUser;

const stateOf = (url: string) => new URL(url).searchParams.get("state") ?? "";
const withState = (back: string, state: string) => {
  const url = new URL(back);
  url.searchParams.set("state", state);
  return url.toString();
};
const handoff = async (response: Response) => {
  const html = await response.text();
  const match = /var ticket = "([^"]+)";\s*var target = "([^"]+)"/.exec(html);
  return { status: response.status, ticket: match?.[1] ?? "", target: match?.[2] ?? "" };
};

beforeAll(async () => {
  // The connections process holds the operator's provider app and the callback address; no
  // client's environment does.
  const processEnv = {
    ...(host as unknown as Record<string, unknown>),
    ...calendarVars("google"),
    COS_CALLBACK_HOSTNAME: CALLBACK_HOSTNAME,
  } as unknown as Env;
  const process = new ConnectionsProcess({
    env: processEnv,
    key: await secretKey(newConnectionsKey()),
    gatekeepers: [calendarGatekeeper(googleProvider, { fetch: google.fetch })],
    resolve: async (scope) => scopes.get(scope) ?? null,
  });
  fleet = {
    ...processEnv,
    CONNECTIONS: inProcessConnections(process),
    COS_PROPS_KEY: "callbacks-named-state-test-props-key-0123456789",
    COS_HOST_ENVIRONMENT: "live",
    COS_BINDING_KEY: "callbacks-named-state-test-binding-key-0123456789",
  } as unknown as Env;
  envA = clientEnv("gym-a");
  envB = clientEnv("gym-b");
  opA = client(envA, ORIGIN.a);
  opB = client(envB, ORIGIN.b);
  admin = await createAdmin();
  member = await createMember();
  await opA(admin, "integration.setVendor", { vendor: "google", enabled: true });
}, 60_000);

describe("a provider's callback on a host of many clients", () => {
  it("keeps the operator's app and the callback address out of every client's environment", () => {
    for (const built of [envA, envB] as unknown as Record<string, unknown>[]) {
      expect(built.GOOGLE_CALENDAR_CLIENT_ID).toBeUndefined();
      expect(built.GOOGLE_CALENDAR_CLIENT_SECRET).toBeUndefined();
      expect(built.COS_CALLBACK_HOSTNAME).toBeUndefined();
      expect(built.CALLBACK_STATE_SECRET).toMatch(/^[0-9a-f]{64}$/);
    }
    expect((envA as unknown as Record<string, unknown>).CALLBACK_STATE_SECRET).not.toBe(
      (envB as unknown as Record<string, unknown>).CALLBACK_STATE_SECRET,
    );
  });

  it("is answered by the client its state names, and by no client when the state is not that client's", async () => {
    const a = await opA<Started>(member, "connection.create", {
      vendor: "google",
      scope: "personal",
      sharingLevel: "full",
    });
    const b = await opB<Started>(member, "connection.create", {
      vendor: "google",
      scope: "personal",
      sharingLevel: "full",
    });
    // Each flow sends the provider to the one registered address, with a state naming its client.
    expect(new URL(a.connect.url).searchParams.get("redirect_uri")).toBe(REDIRECT);
    expect(new URL(b.connect.url).searchParams.get("redirect_uri")).toBe(REDIRECT);
    const stateA = stateOf(a.connect.url);
    const stateB = stateOf(b.connect.url);
    expect(stateA).toMatch(new RegExp(`^c1\\.gym-a\\.[A-Za-z0-9_-]{43}\\.${a.connection.id}\\.`));
    expect(stateB).toMatch(new RegExp(`^c1\\.gym-b\\.[A-Za-z0-9_-]{43}\\.${b.connection.id}\\.`));

    const backA = google.consent(a.connect.url, "ada@example.com");
    const backB = google.consent(b.connect.url, "bo@example.com");
    const [, , macA, ...restA] = stateA.split(".");
    const [, , macB] = stateB.split(".");
    const innerA = restA.join(".");

    // None of these reaches any client's gatekeeper: each is the same plain 404.
    const refused: [string, string, Request][] = [
      [
        "A's state renamed for B",
        "google",
        new Request(withState(backA, `c1.gym-b.${macA}.${innerA}`)),
      ],
      [
        "A's state under B's MAC",
        "google",
        new Request(withState(backA, `c1.gym-a.${macB}.${innerA}`)),
      ],
      [
        "a client that is not served",
        "google",
        new Request(withState(backA, `c1.gym-z.${macA}.${innerA}`)),
      ],
      ["the gatekeeper's own state, unnamed", "google", new Request(withState(backA, innerA))],
      ["no state", "google", new Request(REDIRECT)],
      ["two states", "google", new Request(`${backA}&state=${encodeURIComponent(stateB)}`)],
      ["another vendor's door", "microsoft", new Request(backA.replace("/google/", "/microsoft/"))],
      ["not a GET", "google", new Request(backA, { method: "POST", body: "x" })],
      [
        "a state A's secret never made",
        "google",
        new Request(
          withState(
            backA,
            await nameCallbackState(
              { CALLBACK_STATE_SECRET: hex() },
              { vendor: "google", client: "gym-a", inner: innerA },
            ),
          ),
        ),
      ],
    ];
    for (const [what, vendor, request] of refused) {
      const response = await door(vendor, request);
      expect(response.status, what).toBe(404);
      expect(await response.text(), what).toBe("Not found");
    }
    expect(handed).toEqual([]);

    // A's callback is handed to A alone, with the gatekeeper's own state, and hands back to A's
    // address with a ticket for A's connection: the refusals above used nothing up.
    const doneA = await handoff(await door("google", new Request(backA)));
    expect(handed).toEqual([{ client: "gym-a", state: innerA }]);
    expect(doneA).toMatchObject({ status: 200, target: ORIGIN.a });
    expect(doneA.ticket.startsWith(`${a.connection.id}.`)).toBe(true);
    const completed = await opA<{ connection: { status: string; accountLabel: string } }>(
      member,
      "connection.completeConnect",
      { connectionId: a.connection.id, ticket: doneA.ticket, nonce: a.connect.nonce },
    );
    expect(completed.connection).toMatchObject({
      status: "active",
      accountLabel: "ada@example.com",
    });

    // B's, at the same address, is handed to B.
    const doneB = await handoff(await door("google", new Request(backB)));
    expect(handed[1]?.client).toBe("gym-b");
    expect(doneB).toMatchObject({ status: 200, target: ORIGIN.b });
    expect(doneB.ticket.startsWith(`${b.connection.id}.`)).toBe(true);

    // Single use: A's callback again reaches A's gatekeeper, which says the link has expired.
    const replay = await door("google", new Request(backA));
    expect(replay.status).toBe(410);
    expect(handed[2]?.client).toBe("gym-a");
  });
});
