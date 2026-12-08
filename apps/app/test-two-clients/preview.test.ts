// The builder's preview hostname on a host of two clients (stage 87 step 2, ADR 1091): a request
// on a client's preview hostname runs in that client's draft scope (its copy as the database) only
// with a ticket; without one it is refused, and a ticket of one client is refused at the other's.
import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import {
  makePreviewViewers,
  type PreviewViewer,
  previewTicketKey,
  signPreviewTicket,
} from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { isDraftScope, previewCopyOf } from "@composable-os/db/client-draft";
import { clientOf, environmentFor } from "@composable-os/db/client-environment";
import {
  PREVIEW_HOSTNAMES,
  setUpTwoClients,
  TWO_CLIENTS,
} from "@composable-os/db/testing/two-clients";
import { asD1 } from "@composable-os/db/testing/two-clients-db";
import { beforeAll, describe, expect, it } from "vitest";
import { PREVIEW_ENTER_PATH, previewCookieName } from "../src/server/build/preview.ts";
import { type AppParts, hostFetch } from "../src/server/entry.ts";
import { authorize } from "../src/server/identity.ts";
import { requestEnv } from "../src/server/request-env.ts";

const { a, b } = TWO_CLIENTS;
const host = env as unknown as Env;

/** What the app below the entry was reached with: the client, and whether it was a draft scope. */
const reached: { client: string | null; draft: boolean; signedIn: string | null }[] = [];
const start = async (request: Request) => {
  const scope = requestEnv();
  const signedIn = await authorize(request, scope as never, { handlerType: "router" });
  reached.push({
    client: clientOf(scope),
    draft: isDraftScope(scope),
    signedIn: signedIn.ok ? (signedIn.principal?.userId ?? null) : null,
  });
  const { results } = await asD1(scope.DB)
    .prepare("SELECT value FROM core_meta WHERE key = 'preview-test'")
    .all<{ value: string }>();
  return new Response(results[0]?.value ?? "none");
};
const parts: AppParts = { app: { fetch: (request) => start(request) }, start };

async function fetchAt(hostname: string, path: string, init: RequestInit = {}) {
  const ctx = createExecutionContext();
  const response = await hostFetch(
    new Request(`https://${hostname}${path}`, init),
    host,
    ctx,
    parts,
  );
  await waitOnExecutionContext(ctx);
  return response;
}

async function liveEnvOf(id: string) {
  const admission = await environmentFor(host, id);
  if (admission.mode !== "many" || !admission.served) throw new Error(`${id} is not served`);
  return admission.env as Env;
}

/** A ticket for `viewer` as `subject`, minted with `client`'s own key (as `build.preview` does). */
async function ticketFor(client: string, viewer: PreviewViewer, subject: string) {
  const live = await liveEnvOf(client);
  const key = await previewTicketKey(live.BETTER_AUTH_SECRET as string);
  return (await signPreviewTicket(key, { client, viewer, subject, now: Date.now() })).ticket;
}

let staffOfA: string;

beforeAll(async () => {
  await setUpTwoClients(env as never);
  const live = await liveEnvOf(a.id);
  await asD1(live.DB)
    .prepare(
      "INSERT INTO core_meta (key, value) VALUES ('preview-test', 'live') ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    )
    .run();
  const copy = previewCopyOf(live);
  if (!copy) throw new Error("gym-a has no preview copy");
  await copy.fill();
  const draft = copy.environment<Env>();
  await asD1(draft.DB)
    .prepare("UPDATE core_meta SET value = 'copy' WHERE key = 'preview-test'")
    .run();
  staffOfA = (await makePreviewViewers(createCrmDb(draft.DB))).staff;
});

describe("a client's preview hostname", () => {
  it("is refused without a ticket, whatever the path", async () => {
    for (const path of ["/", "/people", "/api/v1/op/person.list", PREVIEW_ENTER_PATH]) {
      const response = await fetchAt(PREVIEW_HOSTNAMES.a, path);
      expect(response.status, path).toBe(401);
    }
    expect(reached).toEqual([]);
  });

  it("signs a frame in with the client's ticket, then serves the app on its copy as the viewer", async () => {
    const ticket = await ticketFor(a.id, "staff", staffOfA);
    const entered = await fetchAt(
      PREVIEW_HOSTNAMES.a,
      `${PREVIEW_ENTER_PATH}?ticket=${encodeURIComponent(ticket)}&to=/people`,
    );
    expect(entered.status).toBe(302);
    expect(entered.headers.get("location")).toBe("/people");
    const cookie = entered.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^__Host-cos-preview=/);
    expect(cookie).toMatch(/HttpOnly/);
    // Only the client's staff address may frame it.
    expect(entered.headers.get("content-security-policy")).toBe(
      `frame-ancestors https://${a.hostname}`,
    );

    const page = await fetchAt(PREVIEW_HOSTNAMES.a, "/people", {
      headers: { cookie: `${previewCookieName({ COS_CLIENT_ID: a.id })}=${ticket}` },
    });
    expect(page.status).toBe(200);
    // The copy's row, never live's: the request ran in gym-a's draft scope.
    expect(await page.text()).toBe("copy");
    expect(reached.at(-1)).toEqual({ client: a.id, draft: true, signedIn: staffOfA });
    // The staff hostname is still live.
    const live = await liveEnvOf(a.id);
    expect(
      await asD1(live.DB)
        .prepare("SELECT value FROM core_meta WHERE key = 'preview-test'")
        .first("value"),
    ).toBe("live");
  });

  it("refuses a ticket of one client at the other's preview hostname", async () => {
    const ticket = await ticketFor(a.id, "owner", staffOfA);
    const cookie = { cookie: `__Host-cos-preview=${ticket}` };
    expect((await fetchAt(PREVIEW_HOSTNAMES.b, "/", { headers: cookie })).status).toBe(401);
    const entered = await fetchAt(
      PREVIEW_HOSTNAMES.b,
      `${PREVIEW_ENTER_PATH}?ticket=${encodeURIComponent(ticket)}`,
    );
    expect(entered.status).toBe(401);
    expect(entered.headers.get("set-cookie")).toBeNull();
    // And a live staff cookie is no ticket: nothing but the preview's own signs in here.
    expect((await fetchAt(PREVIEW_HOSTNAMES.b, "/", { headers: { cookie: "x=y" } })).status).toBe(
      401,
    );
  });

  it("shows the customer viewer the customer pages, of which there are none yet", async () => {
    const ticket = await ticketFor(a.id, "customer", "cus_sample");
    const page = await fetchAt(PREVIEW_HOSTNAMES.a, "/", {
      headers: { cookie: `__Host-cos-preview=${ticket}` },
    });
    expect(page.status).toBe(200);
    expect(await page.text()).toMatch(/Nothing your customers see yet/);
  });

  it("refuses a change sent from anywhere but the preview's own pages", async () => {
    const ticket = await ticketFor(a.id, "staff", staffOfA);
    const response = await fetchAt(PREVIEW_HOSTNAMES.a, "/people", {
      method: "POST",
      headers: { cookie: `__Host-cos-preview=${ticket}`, origin: `https://${a.hostname}` },
    });
    expect(response.status).toBe(403);
  });
});

describe("the other client", () => {
  it("has its own preview hostname, which knows nothing of gym-a's copy", async () => {
    const live = await liveEnvOf(b.id);
    expect(previewCopyOf(live)).not.toBeNull();
    expect(clientOf(previewCopyOf(live)?.environment() ?? {})).toBe(b.id);
  });
});
