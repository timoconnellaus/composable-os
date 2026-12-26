// Two customers of one product, side by side under the product's domain (stage 133, ADR 1820):
// `gym-a.<domain>` and `gym-b.<domain>`, with their desks beside them. To a browser the two are one
// site, so this suite tries to cross over: whatever is issued to gym-a (cookies, tokens, tickets,
// codes, links) is presented at gym-b's address by a request that gym-b's own passes, and refused;
// a page on gym-a's address writes nothing at gym-b's; and every address a customer is sent is its
// own. The registry's rows are written as the operator writes them.
import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import {
  createIdentityProvider,
  getCustomerIdentity,
  getPractitionerIdentity,
} from "@composable-os/auth";
import {
  type ActingUser,
  CUSTOMER_EMAIL_CONNECTION_SETTING,
  inviteCustomer,
  invoke,
  issueDeviceSession,
  issueNativeHandoff,
  liveTicketKey,
  newId,
  pkceChallenge,
  signLiveTicket,
  stopLink,
  verifyLiveTicket,
} from "@composable-os/core";
import { clientOf, environmentFor } from "@composable-os/db/client-environment";
import { setProductDomain } from "@composable-os/db/registry-writes";
import { setUpTwoClients, TWO_CLIENTS } from "@composable-os/db/testing/two-clients";
import { asD1, twoClientRegistryDb } from "@composable-os/db/testing/two-clients-db";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { type AppParts, hostFetch } from "../src/server/entry.ts";
import { hostMailFor } from "../src/server/host-mail.ts";
import { DEVICE_COOKIE, PAIRING_COOKIE } from "../src/server/http/desk.ts";
import { createAppHandler } from "../src/server/mcp/handler.ts";
import { requestEnv } from "../src/server/request-env.ts";
import { writeOriginResponse } from "../src/server/same-origin-writes.ts";
import { cookiesOf, signInsAt, supportToken } from "./sign-ins.ts";

const host = env as unknown as Env;
const JSON_TYPE = { "content-type": "application/json" };

/** The pages below the entry say which client they were rendered for. */
const start = async (request: Request) => {
  if (new URL(request.url).pathname.startsWith("/api/auth/")) {
    const provider = createIdentityProvider(requestEnv() as never);
    return (await provider.handle?.(request)) ?? new Response("Not found", { status: 404 });
  }
  return new Response(`page of ${clientOf(requestEnv())}`);
};
const parts: AppParts = { app: createAppHandler({ fetch: start }), start };

async function fetchAt(hostname: string, path: string, init: RequestInit = {}): Promise<Response> {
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

const signIns = signInsAt(fetchAt);
const { connectMcp } = signIns;
const signUpStaff = async (hostname: string) => (await signIns.signUpStaff(hostname)).cookie;

const post = (
  hostname: string,
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  fetchAt(hostname, path, {
    method: "POST",
    headers: { ...JSON_TYPE, ...headers },
    body: JSON.stringify(body),
  });

const op = (hostname: string, name: string, input: unknown, headers: Record<string, string> = {}) =>
  post(hostname, `/api/v1/op/${name}`, input, {
    "idempotency-key": crypto.randomUUID(),
    ...headers,
  });
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
/** From the page at `hostname` itself, by cookie. */
const cookieOp = (hostname: string, cookie: string, name: string) =>
  op(hostname, name, {}, { origin: `https://${hostname}`, ...(cookie ? { cookie } : {}) });

async function ok<T = Record<string, unknown>>(response: Response): Promise<T> {
  const text = await response.text();
  expect(response.status, text).toBe(200);
  const body = JSON.parse(text) as { data?: T };
  return (body.data ?? body) as T;
}

type ClientEnv = Env & {
  BETTER_AUTH_SECRET: string;
  DESK_SECRET: string;
  DESK_HOSTNAME: string;
};
async function clientEnv(id: string): Promise<ClientEnv> {
  const found = await environmentFor(host, id);
  if (!found.served) throw new Error(`no environment for ${id}`);
  return found.env as ClientEnv;
}

interface Customer {
  id: string;
  staff: string;
  desk: string;
  env: ClientEnv;
  /** The sign-in codes its host would have mailed, by address. */
  codes: Map<string, string>;
  admin: ActingUser;
  staffToken: string;
  memberToken: string;
  memberRefresh: string;
}

export function productDomainSuite({ product, domain }: { product: string; domain: string }) {
  const addressOf = (id: string) => `${id}.${domain}`;
  const deskOf = (id: string) => `${id}-desk.${domain}`;
  let A: Customer;
  let B: Customer;

  async function seed(id: string): Promise<Customer> {
    const own = await clientEnv(id);
    const staff = addressOf(id);
    // Built before any request, these are the identities the host's routes use for this customer,
    // and they hand the code to the test instead of mailing it.
    const codes = new Map<string, string>();
    const keep = async ({ to, code }: { to: string; code: string }) => {
      codes.set(to.toLowerCase(), code);
    };
    getCustomerIdentity(own as never, keep);
    getPractitionerIdentity(own as never, keep);
    const at = new Date().toISOString();
    const admin: ActingUser = {
      id: newId("user"),
      name: `${id} admin`,
      // The same addresses at both customers: a person may be known to each.
      email: "admin@same.test",
      role: "admin",
    };
    await own.DB.query
      .insertInto("core_user")
      .values({ ...admin, email_verified: 1, created_at: at, updated_at: at } as never)
      .execute();
    const phone = (audience: "staff" | "customer", subjectId: string) =>
      issueDeviceSession(own.DB, { audience, subjectId }, "phone", new Date());
    const { accessToken: staffToken } = await phone("staff", admin.id);
    const person = await ok<{ id: string }>(
      await op(staff, "person.create", { givenName: `Member of ${id}` }, bearer(staffToken)),
    );
    // The same customer id in both databases: only whose database it is tells them apart.
    await own.DB.query
      .insertInto("core_customer")
      .values({
        id: "cus_same",
        person_id: person.id,
        email: "member@same.test",
        email_verified: 1,
        created_at: at,
        updated_at: at,
      } as never)
      .execute();
    const member = await phone("customer", "cus_same");
    return {
      id,
      staff,
      desk: deskOf(id),
      env: own,
      codes,
      admin,
      staffToken,
      memberToken: member.accessToken,
      memberRefresh: member.refreshToken,
    };
  }

  /** An admin's call from the web admin (an operation that refuses a device's token). */
  const asAdmin = (c: Customer, name: string, input: unknown) =>
    invoke(name as never, input as never, {
      actor: "human",
      user: c.admin,
      origin: { surface: "ui" },
      db: c.env.DB,
      desk: { secret: c.env.DESK_SECRET, origin: `https://${c.desk}` },
    }) as Promise<Record<string, unknown>>;

  /**
   * What `present` gets with A's credential at A and B's at B (each a success), and with each at
   * the other's: exactly what no credential gets there, or a refusal.
   */
  async function crossover(
    issue: (c: Customer) => Promise<string>,
    present: (c: Customer, credential: string) => Promise<Response>,
    refused: number[],
    none = "",
  ) {
    for (const [mine, theirs] of [
      [A, B],
      [B, A],
    ] as const) {
      const credential = await issue(mine);
      expect(credential).toBeTruthy();
      const crossed = await present(theirs, credential);
      expect(refused, `${mine.id}'s at ${theirs.id}: ${crossed.status}`).toContain(crossed.status);
      const answer = await crossed.text();
      expect(answer).not.toContain(mine.id);
      // As a session it is nothing at all there: the answer a request with none gets.
      if (none) {
        const without = await present(theirs, none);
        expect({ status: crossed.status, answer }).toEqual({
          status: without.status,
          answer: await without.text(),
        });
      }
      // The same request at its own address: it was the address that refused, not the credential.
      const own = await present(mine, credential);
      expect(own.status, await own.clone().text()).toBe(200);
    }
  }

  beforeAll(async () => {
    await setUpTwoClients(env);
    const registry = twoClientRegistryDb(env);
    const ids = [TWO_CLIENTS.a.id, TWO_CLIENTS.b.id];
    await registry.batch(
      ids.flatMap((id) => [
        registry.prepare("DELETE FROM registry_hostnames WHERE client = ?").bind(id),
        registry
          .prepare("DELETE FROM registry_settings WHERE client = ? AND name = 'COS_PRESET'")
          .bind(id),
        registry
          .prepare(
            "INSERT INTO registry_settings (client, name, value) VALUES (?, 'COS_PRODUCT', ?)",
          )
          .bind(id, product),
        // Each lists the other's address as one of its own sites, which `cos` refuses: a row left
        // so in the database lets nothing in.
        registry
          .prepare(
            "INSERT INTO registry_settings (client, name, value) VALUES (?, 'API_ALLOWED_ORIGINS', ?) ON CONFLICT (client, name) DO UPDATE SET value = excluded.value",
          )
          .bind(id, ids.map((other) => `https://${addressOf(other)}`).join(",")),
      ]),
    );
    await setProductDomain(registry, product, domain);
    await registry.batch(
      ids.flatMap((id) =>
        [
          [addressOf(id), "staff"],
          [deskOf(id), "desk"],
        ].map(([hostname, surface]) =>
          registry
            .prepare(
              "INSERT INTO registry_hostnames (hostname, client, surface, verified, is_primary) VALUES (?, ?, ?, TRUE, TRUE)",
            )
            .bind(hostname, id, surface),
        ),
      ),
    );
    A = await seed(ids[0] as string);
    B = await seed(ids[1] as string);
  }, 120_000);

  describe(`two customers under ${domain}`, () => {
    it("are each found at their own address: pages, public pages, records and desk", async () => {
      for (const c of [A, B]) {
        for (const path of ["/", "/sign-in", "/buy", "/quote/x?token=y", "/order/x?token=y"]) {
          expect(await (await fetchAt(c.staff, path)).text(), path).toBe(`page of ${c.id}`);
        }
        const desk = await fetchAt(c.desk, "/desk", { headers: { accept: "text/html" } });
        expect(await desk.text()).toBe(`page of ${c.id}`);
        const people = await (await op(c.staff, "person.list", {}, bearer(c.staffToken))).text();
        expect(people).toContain(`Member of ${c.id}`);
        expect(people).not.toContain(`Member of ${c === A ? B.id : A.id}`);
        expect(
          JSON.stringify(await ok(await op(c.staff, "me.get", {}, bearer(c.memberToken)))),
        ).toContain(`Member of ${c.id}`);
      }
    });

    it("are decided by the whole address and nothing else in the request", async () => {
      const at = await fetchAt(B.staff, "/", {
        headers: { "x-forwarded-host": A.staff, forwarded: `host=${A.staff}` },
      });
      expect(await at.text()).toBe(`page of ${B.id}`);
      for (const hostname of [
        domain,
        `www.${domain}`,
        `gym-c.${domain}`,
        `x.${A.staff}`,
        `${A.id}-admin.${domain}`,
        `${A.id}-preview.${domain}`,
        `${A.id}.not${domain}`,
      ]) {
        expect((await fetchAt(hostname, "/")).status, hostname).toBe(404);
        const asked = await op(hostname, "person.list", {}, bearer(A.staffToken));
        expect(asked.status, hostname).toBe(404);
      }
    });
  });

  describe(`what one customer's people hold, at the other's address under ${domain}`, () => {
    it("staff: a browser session", async () => {
      await crossover(
        async (c) => {
          const cookie = await signUpStaff(c.staff);
          for (const part of cookie.split("; ")) expect(part).toMatch(/^__Host-/);
          return cookie;
        },
        (c, cookie) => cookieOp(c.staff, cookie, "person.list"),
        [401, 403, 404],
        "other=1",
      );
    });

    it("staff: both sessions in one browser stay two, each at its own address", async () => {
      // A person who works at both: the browser keeps a jar per address. Signing out of one, or
      // sending one's cookie with the other's, changes nothing at the other.
      const [atA, atB] = [await signUpStaff(A.staff), await signUpStaff(B.staff)];
      const crossed = await post(
        B.staff,
        "/api/auth/sign-out",
        {},
        {
          origin: `https://${B.staff}`,
          cookie: atA,
        },
      );
      expect(crossed.status).toBeLessThan(500);
      for (const [c, cookie] of [
        [A, atA],
        [B, atB],
      ] as const) {
        await ok(await cookieOp(c.staff, cookie, "person.list"));
      }
      // A cookie a page on the other address could set (no `__Host-`, on the shared domain).
      const planted = atA.replaceAll("__Host-", "");
      expect((await cookieOp(A.staff, planted, "person.list")).status).toBeGreaterThanOrEqual(400);
      await ok(await cookieOp(B.staff, `${planted}; ${atB}`, "person.list"));
    });

    it("customers: a browser session", async () => {
      await crossover(
        async (c) => {
          const email = `member-${crypto.randomUUID()}@member.test`;
          await inviteCustomer(c.env.DB, email, c.admin.id);
          const cookie = await signInByCode(c, "/api/customer-auth", email);
          expect(cookie).toMatch(/^__Host-cos-customer\./);
          return cookie;
        },
        (c, cookie) => cookieOp(c.staff, cookie, "me.get"),
        [401, 403, 404],
        "other=1",
      );
    });

    it("practitioners: a browser session", async () => {
      const email = `pat-${crypto.randomUUID()}@practice.test`;
      await asAdmin(A, "practitioner.invite", {
        email,
        name: "Pat Physio",
        discipline: "Physiotherapist",
      });
      const cookie = await signInByCode(A, "/api/practitioner-auth", email);
      await ok(await cookieOp(A.staff, cookie, "practitioner.me"));
      const crossed = await cookieOp(B.staff, cookie, "practitioner.me");
      const without = await cookieOp(B.staff, "other=1", "practitioner.me");
      expect(crossed.status).toBeGreaterThanOrEqual(400);
      expect(crossed.status).toBe(without.status);
      expect(await crossed.text()).toBe(await without.text());
    });

    it("the phone apps: device tokens of staff and customers", async () => {
      await crossover(
        async (c) => c.staffToken,
        (c, token) => op(c.staff, "person.list", {}, bearer(token)),
        [401],
      );
      await crossover(
        async (c) => c.memberToken,
        (c, token) => op(c.staff, "me.get", {}, bearer(token)),
        [401],
      );
    });

    it("the phone apps: a sign-in handed back from the browser", async () => {
      const codeVerifier = "v".repeat(43);
      const challenge = await pkceChallenge(codeVerifier);
      const redirectUri = "gym://staff-sign-in";
      const exchange = (c: Customer, code: string) =>
        post(c.staff, "/api/v1/auth/staff/exchange", {
          code,
          codeVerifier,
          redirectUri,
          deviceName: "phone",
        });
      await crossover(
        (c) =>
          issueNativeHandoff(c.env.DB, { userId: c.admin.id, challenge, redirectUri }, new Date()),
        exchange,
        [401],
      );
    });

    it("the phone apps: a refresh token", async () => {
      await crossover(
        async (c) => c.memberRefresh,
        (c, refreshToken) => post(c.staff, "/api/v1/auth/refresh", { refreshToken }),
        [401],
      );
    });

    it("an assistant connected over MCP: its access and refresh tokens", async () => {
      const connected = await Promise.all(
        [A, B].map(async (c) => ({
          c,
          ...(await connectMcp(c.staff, await signUpStaff(c.staff))),
        })),
      );
      const of = (c: Customer) => connected.find((x) => x.c === c) as (typeof connected)[number];
      await crossover(
        async (c) => of(c).access_token,
        (c, token) =>
          post(
            c.staff,
            "/mcp",
            {
              jsonrpc: "2.0",
              id: 1,
              method: "initialize",
              params: {
                protocolVersion: "2025-06-18",
                capabilities: {},
                clientInfo: { name: "t", version: "1" },
              },
            },
            { ...bearer(token), accept: "application/json, text/event-stream" },
          ),
        [401],
      );
      // The refresh token with the app that was registered with it, asked for either address.
      const refresh = (from: Customer, at: Customer, resource: Customer) =>
        fetchAt(at.staff, "/oauth/token", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "refresh_token",
            refresh_token: of(from).refresh_token,
            client_id: of(from).clientId,
            resource: `https://${resource.staff}/mcp`,
          }),
        });
      for (const resource of [A, B]) {
        expect((await refresh(A, B, resource)).status).toBeGreaterThanOrEqual(400);
        expect((await refresh(B, A, resource)).status).toBeGreaterThanOrEqual(400);
      }
      expect((await refresh(A, A, A)).status).toBe(200);
      expect((await refresh(B, B, B)).status).toBe(200);
    });

    it("a customer's calendar feed address", async () => {
      // The feed's path at the other's address, whole.
      const member = async (c: Customer) =>
        (
          await issueDeviceSession(
            c.env.DB,
            { audience: "customer", subjectId: "cus_same" },
            "phone",
            new Date(),
          )
        ).accessToken;
      await crossover(
        async (c) => {
          const data = await ok<{ url?: string; path?: string }>(
            await op(c.staff, "me.calendarFeed.rotate", {}, bearer(await member(c))),
          );
          if (data.url) expect(new URL(data.url).hostname).toBe(c.staff);
          return data.path ?? new URL(data.url ?? "").pathname;
        },
        (c, path) => fetchAt(c.staff, path),
        [404],
      );
    });

    it("a link to a quote, and the same quote's number and id at the other", async () => {
      const token = "ab".repeat(32);
      const quote = async (c: Customer) => {
        await asAdmin(c, "order.settings.update", { currency: "AUD" });
        await publishQuoteTerms(c);
        const person = (await asAdmin(c, "person.create", {
          givenName: "Pat",
          emails: [{ email: "pat@same.test" }],
        })) as { id: string };
        const draft = (await asAdmin(c, "quote.create", {
          billTo: { personId: person.id },
          title: `Work by ${c.id}`,
          lines: [{ description: "Labour", quantity: 1, unitPrice: 9000 }],
        })) as { id: string; version: number };
        await asAdmin(c, "quote.send", { id: draft.id, version: draft.version });
        return draft.id;
      };
      const [idA, idB] = [await quote(A), await quote(B)];
      // As the email's own link is kept: the token's hash, at A only.
      const at = new Date().toISOString();
      await A.env.DB.query
        .insertInto("core_record_link")
        .values({
          id: `rl_${crypto.randomUUID().replaceAll("-", "")}`,
          object: "quote",
          record_id: idA,
          token_hash: await sha256Hex(token),
          created_at: at,
          created_by: A.admin.id,
        } as never)
        .execute();
      const view = (c: Customer, quoteId: string) =>
        op(c.staff, "quote.view", { quoteId, token }, { origin: `https://${c.staff}` });
      const opened = await view(A, idA);
      expect(await opened.clone().text()).toContain(`Work by ${A.id}`);
      expect(opened.status).toBe(200);
      for (const id of [idA, idB]) expect((await view(B, id)).status).toBe(404);
    });

    it("the stop link in a routine email or text", async () => {
      for (const [mine, theirs] of [
        [A, B],
        [B, A],
      ] as const) {
        const person = await ok<{ id: string }>(
          await op(mine.staff, "person.create", { givenName: "Stop" }, bearer(mine.staffToken)),
        );
        const link = await stopLink(mine.env.DB.query, `https://${mine.staff}`, {
          person: person.id,
          channel: "email",
          scope: "news_and_offers",
        });
        const url = new URL(link as string);
        expect(url.hostname).toBe(mine.staff);
        const choices = async (c: Customer) =>
          (
            await asD1(c.env.DB)
              .prepare("SELECT person_id FROM core_contact_choice")
              .all<{ person_id: string }>()
          ).results.map((row) => row.person_id);
        const stop = (c: Customer) =>
          op(
            c.staff,
            "contact.stop",
            { token: url.searchParams.get("t") },
            { origin: `https://${c.staff}` },
          );
        const before = await choices(theirs);
        // The answer never says whether a token was good; what was written does.
        await ok(await stop(theirs));
        expect(await choices(theirs)).toEqual(before);
        expect(await choices(mine)).not.toContain(person.id);
        await ok(await stop(mine));
        expect(await choices(mine)).toContain(person.id);
      }
    });

    it("a paired TV, and a hand-paired code typed at the other", async () => {
      const call = (c: Customer, name: string, cookie = "") =>
        post(
          c.desk,
          `/api/desk/${name}`,
          {},
          {
            origin: `https://${c.desk}`,
            "user-agent": "Fixture TV browser",
            "cf-connecting-ip": "192.0.2.40",
            ...(cookie ? { cookie } : {}),
          },
        );
      const cookieNamed = (response: Response, name: string) =>
        cookiesOf(response)
          .split("; ")
          .find((part) => part.startsWith(`${name}=`)) as string;
      await crossover(
        async (c) => {
          const started = await call(c, "screen.pairStart");
          const pairing = cookieNamed(started, PAIRING_COOKIE);
          const { code } = await ok<{ code: string }>(started);
          const elsewhere = await asAdmin(c === A ? B : A, "screen.pair", {
            code,
            name: "Stolen",
          }).catch((error: { details?: { rule?: string } }) => error);
          expect((elsewhere as { details?: { rule?: string } }).details?.rule).toBe("screen_code");
          await asAdmin(c, "screen.pair", { code, name: `TV of ${c.id}` });
          // The pairing secret at the other's desk is no pairing there.
          const stolen = await call(c === A ? B : A, "screen.pairPoll", pairing);
          expect(await stolen.text()).not.toContain("paired");
          return cookieNamed(await call(c, "screen.pairPoll", pairing), DEVICE_COOKIE);
        },
        (c, cookie) => call(c, "screen.current", cookie),
        [401, 403, 409],
      );
    });

    it("a ticket for live updates, and a support visit", async () => {
      const now = Date.now();
      const keys = await Promise.all([A, B].map((c) => liveTicketKey(c.env.BETTER_AUTH_SECRET)));
      const [keyA, keyB] = keys as [CryptoKey, CryptoKey];
      const caller = { kind: "staff" as const, id: A.admin.id };
      const { ticket } = await signLiveTicket(keyA, { client: A.id, caller, topics: [], now });
      expect(await verifyLiveTicket(keyA, ticket, A.id, now)).not.toBeNull();
      expect(await verifyLiveTicket(keyB, ticket, B.id, now)).toBeNull();
      // Signed with A's key but naming B: B's key is what decides.
      const forged = await signLiveTicket(keyA, { client: B.id, caller, topics: [], now });
      expect(await verifyLiveTicket(keyB, forged.ticket, B.id, now)).toBeNull();

      const token = await supportToken(A.staff);
      const reasons: string[] = [];
      const warn = vi.spyOn(console, "warn").mockImplementation((line: string) => {
        reasons.push(line);
      });
      try {
        for (const c of [B, A]) {
          const path = `/support/enter?token=${encodeURIComponent(token)}`;
          expect((await fetchAt(c.staff, path)).status).toBe(403);
        }
      } finally {
        warn.mockRestore();
      }
      // At A its audience holds, and it is refused only for want of the grant.
      expect(reasons).toEqual([
        "support access refused: wrong audience",
        "support access refused: unknown grant",
      ]);
    });

    it("no secret of theirs is the other's", () => {
      const secrets = (c: Customer) =>
        Object.entries(c.env as unknown as Record<string, unknown>).filter(
          ([name, value]) => /SECRET/.test(name) && typeof value === "string",
        );
      expect(secrets(A).length).toBeGreaterThan(1);
      const theirs = new Set(secrets(B).map(([, value]) => value));
      for (const [name, value] of secrets(A)) expect(theirs.has(value), name).toBe(false);
    });
  });

  describe(`a page on one customer's address, writing to the other's under ${domain}`, () => {
    const WRITES: [string, unknown][] = [
      ["/api/v1/op/person.create", { givenName: "X" }],
      ["/api/auth/sign-in/email", { email: "x@y.test", password: "p" }],
      ["/api/auth/sign-out", {}],
      [
        "/api/customer-auth/email-otp/send-verification-otp",
        { email: "x@y.test", type: "sign-in" },
      ],
      [
        "/api/practitioner-auth/email-otp/send-verification-otp",
        { email: "x@y.test", type: "sign-in" },
      ],
      ["/api/v1/auth/refresh", { refreshToken: "x" }],
      ["/api/v1/media", {}],
      ["/oauth/consent", {}],
      ["/mcp", {}],
      ["/_serverFn/anything", {}],
      ["/api/assistant/threads", {}],
    ];

    it("is refused before any route, even listed among its allowed origins", async () => {
      const refused = await writeOriginResponse().text();
      const cookie = await signUpStaff(B.staff);
      for (const from of [A.staff, A.desk, B.desk, domain, `www.${domain}`]) {
        for (const [path, body] of WRITES) {
          for (const headers of <Record<string, string>[]>[
            { origin: `https://${from}`, cookie },
            { origin: `https://${from}` },
            { "sec-fetch-site": "same-site", cookie },
          ]) {
            const response = await post(B.staff, path, body, headers);
            expect(response.status, `${from} ${path}`).toBe(403);
            expect(await response.text(), `${from} ${path}`).toBe(refused);
          }
        }
        // Nor at the desk, from anywhere but the desk itself.
        const desk = await post(B.desk, "/api/desk/desk.status", {}, { origin: `https://${from}` });
        if (from !== B.desk) expect(desk.status, from).toBe(403);
      }
      // The same write from its own address goes through.
      await ok(
        await op(
          B.staff,
          "person.create",
          { givenName: "Own" },
          { origin: `https://${B.staff}`, cookie },
        ),
      );
    });

    it("is given no permission to read the answers, with a cookie or a token", async () => {
      const pdf = "/api/v1/agreements/acceptances/aga_none.pdf";
      for (const path of ["/api/v1/op/me.get", "/api/v1/op/person.list", pdf]) {
        const preflight = await fetchAt(B.staff, path, {
          method: "OPTIONS",
          headers: {
            origin: `https://${A.staff}`,
            "access-control-request-method": path === pdf ? "GET" : "POST",
            "access-control-request-headers": "authorization",
          },
        });
        expect(preflight.status, path).toBe(403);
        expect(preflight.headers.get("access-control-allow-origin")).toBeNull();
      }
      const read = await op(
        B.staff,
        "person.list",
        {},
        {
          ...bearer(B.staffToken),
          origin: `https://${A.staff}`,
        },
      );
      expect(read.headers.get("access-control-allow-origin")).toBeNull();
      expect(await read.text()).not.toContain(`Member of ${B.id}`);
    });
  });

  // Last: choosing a mail connection makes sign-in codes wait for an admin's review.
  describe(`what each customer under ${domain} is sent`, () => {
    it("have their own addresses in everything the host sends or links", async () => {
      for (const c of [A, B]) {
        const other = c === A ? B : A;
        const vars = c.env as unknown as Record<string, string>;
        expect(vars.APP_ORIGIN).toBe(`https://${c.staff}`);
        expect(vars.BETTER_AUTH_URL).toBe(`https://${c.staff}`);
        expect(vars.CUSTOMER_AUTH_URL).toBe(`https://${c.staff}`);
        expect(vars.DESK_HOSTNAME).toBe(c.desk);
        expect(vars.API_ALLOWED_ORIGINS ?? "").not.toContain(domain);
        // The mail itself, asked for by a request that came in at the other's address.
        await chooseMail(c);
        const before = (await recorded()).length;
        const mail = hostMailFor(c.env, `https://${other.staff}`);
        await mail.sendStaffInvite({ to: "new@outside.test", invitedBy: "Admin" });
        await mail.sendPractitionerInvite?.({
          to: "physio@outside.test",
          invitedBy: "Admin",
          discipline: "Physiotherapy",
        });
        const calls = (await recorded()).slice(before);
        // Nobody but this customer was asked to send its mail.
        expect(new Set(calls.map((call) => call.client))).toEqual(new Set([c.id]));
        const sent = calls.filter(
          (call) => call.method === "integration" && call.args[0] !== "hostMail",
        );
        expect(sent).toHaveLength(2);
        for (const call of sent) {
          expect(JSON.stringify(call.args)).toContain(`https://${c.staff}`);
          expect(JSON.stringify(call.args)).not.toContain(other.id);
        }
      }
    });
  });

  /** The terms a quote needs before it is sent. */
  async function publishQuoteTerms(c: Customer) {
    const { id } = (await asAdmin(c, "agreement.create", {
      title: "Quote terms",
      kind: "terms",
    })) as { id: string };
    const draft = await asAdmin(c, "agreement.draft.save", {
      id,
      body: { blocks: [{ type: "paragraph", content: [{ type: "text", text: "Fixture." }] }] },
      tickLabel: "I have read this fixture",
    });
    await asAdmin(c, "agreement.publish", {
      documentId: id,
      draftHash: draft.hash,
      draftRev: draft.rev,
      number: 1,
      change: "small",
    });
    await asAdmin(c, "agreement.attach", { documentId: id, points: ["quote"] });
  }

  /** An email-send connection of the customer's own, chosen for the host's mail. */
  async function chooseMail(c: Customer) {
    const db = asD1(c.env.DB);
    const at = new Date().toISOString();
    const connection = `con_${crypto.randomUUID().replaceAll("-", "")}`;
    const sender = `hello@${c.staff}`;
    const resources = JSON.stringify([
      {
        key: "sender1",
        url: `email-send://sender/${encodeURIComponent(sender)}`,
        pattern: "email-send://sender/:address",
        title: `Email from ${sender}`,
        tsType: "EmailSendSession",
        bindingName: "EMAIL_SEND",
      },
    ]);
    await db.batch([
      db
        .prepare(
          "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, status, resources, created_at, updated_at) VALUES (?, 'email-send', 'org', ?, 'Mail', 'active', ?, ?, ?)",
        )
        .bind(connection, c.admin.id, resources, at, at),
      db
        .prepare(
          "INSERT INTO core_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        )
        .bind(CUSTOMER_EMAIL_CONNECTION_SETTING, JSON.stringify(connection), at),
    ]);
  }
}

const recorded = () =>
  (
    host.RUNNER as unknown as {
      recorded(): Promise<{ client: string; method: string; args: unknown[] }[]>;
    }
  ).recorded();

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** A customer's or practitioner's sign-in by emailed code, at the customer's own address. */
async function signInByCode(c: Customer, base: string, email: string): Promise<string> {
  const step = (route: string, body: unknown) =>
    post(c.staff, `${base}${route}`, body, { origin: `https://${c.staff}` });
  await ok(await step("/email-otp/send-verification-otp", { email, type: "sign-in" }));
  const signedIn = await step("/sign-in/email-otp", { email, otp: c.codes.get(email) });
  expect(signedIn.status, await signedIn.clone().text()).toBe(200);
  return cookiesOf(signedIn);
}
