// The host's built-in mail on a host of many clients (ADR 0991), through the connections process
// and its email-send module (stage 73 step 6). A client the operator verified a sender domain for
// sends its sign-in codes from `no-reply@<domain>` at once, with no admin connecting, binding,
// choosing or switching anything; its invites wait for review as any ordinary send; no other caller
// can use it; an admin can turn its sign-in kind off, or choose a connection of their own and back;
// unverifying the domain stops it; and each client's is its own. Each client's environment is built
// as the directory builds it, with its verified sender domains (`COS_SENDER_DOMAINS`); its schema
// is this file's own, so the clients here share one (the two-client suite keeps schemas apart).
import {
  type ActingUser,
  customerCodeEmail,
  customerCodeTarget,
  HOST_MAIL_CONNECTION_ID,
  HOST_MAIL_NOT_SET_UP,
  hostMailCall,
  type InvocationContext,
  invokeByName,
  loadHostMailSender,
  newId,
  STAFF_MAIL_ORIGIN,
  sendCustomerCode,
  sendEmail,
  signInMailCall,
  signInMailState,
  staffInviteEmail,
} from "@composable-os/core";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import type { ClientRecord } from "@composable-os/db/registry";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
// The directory builds a client's environment; only it may, so a test reaches the builder itself.
import { buildClientEnvironment } from "../../../packages/db/src/client-environment-build.ts";
import { connectionsProcess, inProcessConnections } from "../src/connections/gatekeepers.ts";
import { newConnectionsKey } from "../src/connections/seal.ts";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { extensionHost } from "../src/runner.ts";
import { rawSql } from "./database.ts";
import { outbox } from "./fake-ses.ts";

const host = env as unknown as Env;

interface OutboxMessage {
  from: string;
  to: string[];
  subject: string;
  text?: string;
  replyTo?: string;
}

const h = { id: "gym-h", hostname: "staff.gym-h.test", domain: "mail.gym-h.test" };
const NO_REPLY = `no-reply@${h.domain}`;

/** Each client scope's environment, as the directory resolves it for the connections process. */
const scopes = new Map<string, Env>();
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

/** A client's environment with these verified sender domains (the registry's, sorted). */
function clientEnv(id: string, senderDomains: string[]): Env {
  const built = buildClientEnvironment(fleet, {
    client: record(id),
    settings: {},
    database: host.DB,
    senderDomains,
  });
  scopes.set(jobScopeOf(built), built);
  return built;
}

/** An admin of the client (its schema is this file's, so `_in` only names whose). */
async function adminIn(_in: Env): Promise<ActingUser> {
  const id = newId("user");
  const email = `admin-${id}@staff.test`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, 'Admin', ?, TRUE, ?, ?, 'admin')",
    id,
    email,
    now,
    now,
  );
  return { id, email, name: "Admin", role: "admin" };
}

function client(clientEnvironment: Env, admin: ActingUser) {
  const integrations = integrationRuntime(clientEnvironment);
  const ctx = (): InvocationContext => ({
    actor: "human",
    user: admin,
    origin: { surface: "ui" },
    db: clientEnvironment.DB,
    integrations,
    extensionHost: extensionHost(clientEnvironment),
  });
  return {
    env: clientEnvironment,
    integrations,
    db: clientEnvironment.DB.query,
    op: <T>(name: string, input: unknown) => invokeByName(name, input, ctx()) as Promise<T>,
  };
}
type Client = ReturnType<typeof client>;

let clientH: Client;
let unique = 0;
const someone = (where: string) => `person-${++unique}-${crypto.randomUUID().slice(0, 8)}@${where}`;
const outboxTo = async (to: string) =>
  ((await outbox.list()) as OutboxMessage[]).filter((m) => m.to.includes(to));

/** A customer's sign-in code through the host's mail as cos-app sends it (host-mail.ts). */
async function sendCode(c: Client, to: string, code: string): Promise<void> {
  const target = await customerCodeTarget(c.db, await loadHostMailSender(c.integrations));
  if ("problem" in target) throw new Error(target.problem);
  await sendCustomerCode(signInMailCall(c.integrations, "system.customer-mail"), target.target, {
    to,
    code,
  });
}

interface Settings {
  emailConnectionId: string | null;
  hostMail: { address: string | null; problem: string | null; inUse: boolean } | null;
  signInMail: { ready: boolean; byHost: boolean; autoApproved: boolean; problem: string | null };
}

beforeAll(async () => {
  const process = await connectionsProcess(host, newConnectionsKey(), async (scope) => {
    return scopes.get(scope) ?? null;
  });
  fleet = {
    ...host,
    CONNECTIONS: inProcessConnections(process),
    COS_PROPS_KEY: "host-mail-clients-test-props-key-0123456789",
    COS_HOST_ENVIRONMENT: "live",
    COS_BINDING_KEY: "host-mail-clients-test-binding-key-0123456789",
  } as unknown as Env;
  const hEnv = clientEnv(h.id, [h.domain]);
  clientH = client(hEnv, await adminIn(hEnv));
}, 60_000);

describe("a client whose sender domain the operator verified", () => {
  it("has its host's mail ready, from no-reply@ its domain, with nothing set up in the app", async () => {
    expect(await clientH.integrations.hostMail?.()).toEqual({
      address: NO_REPLY,
      resource: expect.any(String),
      problem: null,
    });
    const settings = await clientH.op<Settings>("customer.settings.get", {});
    expect(settings.emailConnectionId).toBeNull();
    expect(settings.hostMail).toEqual({ address: NO_REPLY, problem: null, inUse: true });
    expect(settings.signInMail).toMatchObject({ ready: true, byHost: true, problem: null });
    // Not a connection anyone made: no row, so no operation, tool or extension can name it.
    const row = await rawSql.first<{ n: number }>(
      "SELECT COUNT(*) AS n FROM core_integration_connection WHERE id = ?",
      HOST_MAIL_CONNECTION_ID,
    );
    expect(row?.n).toBe(0);
    await expect(
      clientH.op("integration.call", {
        connectionId: HOST_MAIL_CONNECTION_ID,
        resource: "x",
        method: "send",
      }),
    ).rejects.toThrow();
  });

  it("sends a customer's sign-in code at once from no-reply@ its domain, with no reply address", async () => {
    const to = someone("customer.test");
    await sendCode(clientH, to, "613370");
    const [mail, ...rest] = await outboxTo(to);
    expect(rest).toEqual([]);
    expect(mail?.from).toBe(NO_REPLY);
    expect(mail?.text).toBe(customerCodeEmail("613370").text);
    expect(mail?.replyTo).toBeUndefined();
  });

  it("gives the default to the host's sign-in queue only: the same words sent otherwise wait", async () => {
    const target = await customerCodeTarget(
      clientH.db,
      await loadHostMailSender(clientH.integrations),
    );
    if ("problem" in target) throw new Error(target.problem);
    const to = someone("customer.test");
    const outcome = await sendEmail(
      hostMailCall(clientH.integrations, "The same words over the ordinary call"),
      target.target,
      { to, ...customerCodeEmail("111111") },
    );
    expect(outcome.status).toBe("pending");
    expect(await outboxTo(to)).toEqual([]);
    // A person rejects it: nothing is sent.
    const waiting = await rawSql.first<{ id: string }>(
      "SELECT id FROM core_pending_action WHERE connection_id = ? AND status = 'pending'",
      HOST_MAIL_CONNECTION_ID,
    );
    await clientH.op("approval.reject", { actionIds: [waiting?.id] });
    expect(await outboxTo(to)).toEqual([]);
  });

  it("refuses any caller but the host and a person", async () => {
    const target = await customerCodeTarget(
      clientH.db,
      await loadHostMailSender(clientH.integrations),
    );
    if ("problem" in target) throw new Error(target.problem);
    const someoneHere = await adminIn(clientH.env);
    // A person too: their outbound actions apply at once, and nobody set this address up.
    for (const actor of ["human", "assistant", "mcp", "automation"] as const) {
      await expect(
        clientH.integrations.call({
          connectionId: HOST_MAIL_CONNECTION_ID,
          resource: target.target.resource,
          method: "send",
          args: [{ to: [someone("x.test")], subject: "Hi", text: "Hi." }],
          caller: {
            actor,
            userId: someoneHere.id,
            userName: someoneHere.name,
            role: "admin",
            origin: { surface: "ui" },
          },
        }),
        actor,
      ).rejects.toThrow(/sends only the host's own mail/);
    }
  });

  it("sends a staff invite from no-reply@ its domain once a person approves it", async () => {
    const target = await customerCodeTarget(
      clientH.db,
      await loadHostMailSender(clientH.integrations),
    );
    if ("problem" in target) throw new Error(target.problem);
    const to = someone("new-staff.test");
    const outcome = await sendEmail(
      hostMailCall(clientH.integrations, "Admin invited a staff member", STAFF_MAIL_ORIGIN),
      target.target,
      { to, ...staffInviteEmail("The CRM", "Admin", `https://${h.hostname}/sign-in`) },
    );
    expect(outcome.status).toBe("pending");
    const pending = await rawSql.first<{ id: string }>(
      "SELECT id FROM core_pending_action WHERE connection_id = ? AND status = 'pending' ORDER BY created_at DESC",
      HOST_MAIL_CONNECTION_ID,
    );
    await clientH.op("approval.approve", { actionIds: [pending?.id] });
    const [mail] = await outboxTo(to);
    expect(mail?.from).toBe(NO_REPLY);
  });

  it("sends a declined erase request as the host's ordinary mail: it waits for approval, and asks for no reply", async () => {
    const email = someone("leaving.test");
    const person = await clientH.op<{ id: string }>("person.create", {
      givenName: "Leaving",
      emails: [{ email }],
    });
    const id = `erq_${crypto.randomUUID().replaceAll("-", "").slice(0, 26)}`;
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_erase_request (id, person_id, requested_at, due_at, status) VALUES (?, ?, ?, ?, 'open')",
      id,
      person.id,
      now,
      now,
    );
    const reason = "Invoices must be kept for seven years.";
    const done = await clientH.op<{ email: string }>("eraseRequest.decline", { id, reason });
    // Not at once, although a person declined it: the host sends it, and it waits.
    expect(done.email).toBe("pending");
    expect(await outboxTo(email)).toEqual([]);
    const pending = await rawSql.first<{ id: string; user_id: string }>(
      "SELECT id, user_id FROM core_pending_action WHERE connection_id = ? AND status = 'pending' ORDER BY created_at DESC",
      HOST_MAIL_CONNECTION_ID,
    );
    expect(pending?.user_id).toBe("system");
    await clientH.op("approval.approve", { actionIds: [pending?.id] });
    const [mail] = await outboxTo(email);
    expect(mail?.from).toBe(NO_REPLY);
    expect(mail?.text).toContain(reason);
    expect(mail?.text).toContain("replies to this email are not read");
    expect(mail?.text).not.toContain("Reply to this email");
  });

  it("uses a connection an admin chooses instead, and comes back to the built-in mail with none", async () => {
    await clientH.op("integration.setVendor", { vendor: "email-send", enabled: true });
    const created = await clientH.op<{ connection: { id: string } }>("connection.create", {
      vendor: "email-send",
      scope: "org",
    });
    const own = created.connection.id;
    await clientH.op("connection.bindResource", {
      id: own,
      url: `email-send://sender/${encodeURIComponent(`desk@${h.domain}`)}`,
    });
    await clientH.op("customer.settings.update", { emailConnectionId: own });
    const chosen = await clientH.op<Settings>("customer.settings.get", {});
    expect(chosen.hostMail).toMatchObject({ address: NO_REPLY, inUse: false });
    // The operator's domain vouches for the built-in mail only: an admin's own connection needs
    // the admin's switch, as on any deployment (ADR 0456).
    expect(chosen.signInMail).toMatchObject({ ready: false, byHost: false });
    // And the gate agrees: a code through it waits (never the host's default), so none is sent.
    const to = someone("customer.test");
    await expect(sendCode(clientH, to, "707070")).rejects.toThrow(/queued for review/);
    expect(await outboxTo(to)).toEqual([]);
    await clientH.op("customer.settings.update", { emailConnectionId: null });
    const back = await clientH.op<Settings>("customer.settings.get", {});
    expect(back.hostMail).toMatchObject({ address: NO_REPLY, inUse: true });
    expect(back.signInMail).toMatchObject({ ready: true, byHost: true });
  });

  it("stops sending codes when a human admin turns its sign-in kind off", async () => {
    await clientH.op("outbound.setAutoApprove", { tag: "email.signin", enabled: false });
    const settings = await clientH.op<Settings>("customer.settings.get", {});
    expect(settings.signInMail).toMatchObject({ ready: false, byHost: false, autoApproved: false });
    const to = someone("customer.test");
    await expect(sendCode(clientH, to, "222222")).rejects.toThrow(/queued for review/);
    expect(await outboxTo(to)).toEqual([]);
    await clientH.op("outbound.setAutoApprove", { tag: "email.signin", enabled: true });
    const again = await clientH.op<Settings>("customer.settings.get", {});
    expect(again.signInMail).toMatchObject({ ready: true, byHost: false });
  });
});

describe("each client's built-in mail", () => {
  it("is its own: gym-a's goes from gym-a's domain, gym-b's from gym-b's", async () => {
    const aEnv = clientEnv("gym-a", ["mail.gym-a.test"]);
    const bEnv = clientEnv("gym-b", ["mail.gym-b.test"]);
    const a = await integrationRuntime(aEnv).hostMail?.();
    const b = await integrationRuntime(bEnv).hostMail?.();
    expect(a?.address).toBe("no-reply@mail.gym-a.test");
    // gym-b's unverified news.gym-b.test is never used.
    expect(b?.address).toBe("no-reply@mail.gym-b.test");
    const to = someone("customer.test");
    const aClient = client(aEnv, await adminIn(aEnv));
    const target = await customerCodeTarget(aClient.db, a ?? null);
    if ("problem" in target) throw new Error(target.problem);
    await sendCustomerCode(
      signInMailCall(aClient.integrations, "system.customer-mail"),
      target.target,
      {
        to,
        code: "404404",
      },
    );
    const [mail] = await outboxTo(to);
    expect(mail?.from).toBe("no-reply@mail.gym-a.test");
    expect(JSON.stringify(mail)).not.toMatch(/gym-b|gym-h/);
  });

  it("is none on a single-client deployment", async () => {
    expect(await integrationRuntime(host).hostMail?.()).toBeNull();
  });
});

describe("once the operator unverifies the client's only sender domain", () => {
  it("has no sender, says so in words the client can act on, and sends nothing", async () => {
    const before = await customerCodeTarget(
      clientH.db,
      await loadHostMailSender(clientH.integrations),
    );
    if ("problem" in before) throw new Error(before.problem);
    // What earlier tests left waiting (a code the admin's off held) is rejected: actions on one
    // sender apply in order.
    const left = await rawSql.all<{ id: string }>(
      "SELECT id FROM core_pending_action WHERE connection_id = ? AND status = 'pending'",
      HOST_MAIL_CONNECTION_ID,
    );
    if (left.length) await clientH.op("approval.reject", { actionIds: left.map((r) => r.id) });
    // An invite waiting for approval when the domain is unverified.
    const invited = someone("new-staff.test");
    const queued = await sendEmail(
      hostMailCall(clientH.integrations, "Admin invited a staff member", STAFF_MAIL_ORIGIN),
      before.target,
      { to: invited, ...staffInviteEmail("The CRM", "Admin", `https://${h.hostname}/sign-in`) },
    );
    expect(queued.status).toBe("pending");
    const waiting = await rawSql.first<{ id: string }>(
      "SELECT id FROM core_pending_action WHERE connection_id = ? AND status = 'pending' ORDER BY created_at DESC",
      HOST_MAIL_CONNECTION_ID,
    );
    // The operator unverifies it: the client's environment as the directory builds it next.
    const later = client(clientEnv(h.id, []), await adminIn(clientH.env));
    try {
      expect(await later.integrations.hostMail?.()).toEqual({
        address: null,
        resource: null,
        problem: HOST_MAIL_NOT_SET_UP,
      });
      const settings = await later.op<Settings>("customer.settings.get", {});
      expect(settings.hostMail).toEqual({
        address: null,
        problem: HOST_MAIL_NOT_SET_UP,
        inUse: false,
      });
      expect(settings.signInMail).toMatchObject({ ready: false, problem: HOST_MAIL_NOT_SET_UP });
      expect(
        await signInMailState(later.db, {}, await loadHostMailSender(later.integrations)),
      ).toMatchObject({ ready: false });
      // The sender bound before is gone, and a send through it is refused: nothing goes out.
      const to = someone("customer.test");
      await expect(
        sendCustomerCode(
          signInMailCall(later.integrations, "system.customer-mail"),
          before.target,
          {
            to,
            code: "999999",
          },
        ),
      ).rejects.toThrow();
      expect(await outboxTo(to)).toEqual([]);
      // The invite waiting since is refused when approved, by the gatekeeper's own check, and
      // nothing goes out.
      const decided = await later
        .op("approval.approve", { actionIds: [waiting?.id] })
        .catch((error: unknown) => error);
      const said = decided instanceof Error ? decided.message : JSON.stringify(decided);
      expect(said).toMatch(/no verified sender domain/);
      expect(said).not.toMatch(/No resource/);
      expect(await outboxTo(invited)).toEqual([]);
      // Verified again: the host's mail is back, with nothing for an admin to do.
    } finally {
      clientEnv(h.id, [h.domain]);
    }
    const again = client(clientEnv(h.id, [h.domain]), await adminIn(clientH.env));
    expect((await again.integrations.hostMail?.())?.address).toBe(NO_REPLY);
    const back = someone("customer.test");
    await sendCode(again, back, "123321");
    expect((await outboxTo(back))[0]?.from).toBe(NO_REPLY);
  }, 60_000);
});

describe("an admin's own email-send connection", () => {
  const senderUrl = (address: string) => `email-send://sender/${encodeURIComponent(address)}`;
  async function emailConnection(c: Client): Promise<string> {
    await c.op("integration.setVendor", { vendor: "email-send", enabled: true });
    const created = await c.op<{ connection: { id: string } }>("connection.create", {
      vendor: "email-send",
      scope: "org",
    });
    return created.connection.id;
  }

  it("is offered to a client with a verified sender domain, and not to one with none", async () => {
    expect(await clientH.integrations.availableVendors()).toContain("email-send");
    const none = client(clientEnv("gym-n", []), await adminIn(clientH.env));
    expect(await none.integrations.availableVendors()).not.toContain("email-send");
  });

  it("binds an address at the client's own domain only, and answers its domains in the configurator", async () => {
    const id = await emailConnection(clientH);
    const bound = await clientH.op("connection.bindResource", {
      id,
      url: senderUrl(`hello@${h.domain}`),
    });
    expect(JSON.stringify(bound)).toContain(encodeURIComponent(`hello@${h.domain}`));
    expect(
      await clientH.integrations.configure({
        connectionId: id,
        pattern: "email-send://sender/:address",
        method: "allowedDomains",
        args: [],
      }),
    ).toEqual([h.domain]);
    // Another client's domain, the deployment's list, a domain under its own.
    for (const address of ["hello@mail.gym-b.test", "hello@example.com", `hello@sub.${h.domain}`]) {
      await expect(
        clientH.op("connection.bindResource", { id, url: senderUrl(address) }),
        address,
      ).rejects.toThrow(/not one of this business's verified sender domains \(mail\.gym-h\.test\)/);
    }
  });

  it("binds, sends and applies nothing once the client's domain is unverified", async () => {
    const id = await emailConnection(clientH);
    const bound = await clientH.op<{ resource: { key: string } }>("connection.bindResource", {
      id,
      url: senderUrl(`desk@${h.domain}`),
    });
    const resource = bound.resource.key;
    const to = someone("later.test");
    const queued = await sendEmail(
      hostMailCall(clientH.integrations, "Admin invited a staff member", STAFF_MAIL_ORIGIN),
      { connectionId: id, resource },
      { to, subject: "Hello", text: "Hello." },
    );
    expect(queued.status).toBe("pending");
    const pending = await rawSql.first<{ id: string }>(
      "SELECT id FROM core_pending_action WHERE connection_id = ? AND status = 'pending' ORDER BY created_at DESC",
      id,
    );
    const later = client(clientEnv(h.id, []), await adminIn(clientH.env));
    await expect(
      later.op("connection.bindResource", { id, url: senderUrl(`other@${h.domain}`) }),
    ).rejects.toThrow(/no verified sender domain/);
    await expect(
      sendEmail(
        hostMailCall(later.integrations, "Admin invited a staff member", STAFF_MAIL_ORIGIN),
        { connectionId: id, resource },
        { to: someone("later.test"), subject: "Hello", text: "Hello." },
      ),
    ).rejects.toThrow(/no verified sender domain/);
    const decided = await later
      .op("approval.approve", { actionIds: [pending?.id] })
      .catch((error: unknown) => error);
    const said = decided instanceof Error ? decided.message : JSON.stringify(decided);
    expect(said).toMatch(/no verified sender domain/);
    expect(await outboxTo(to)).toEqual([]);
    // Verified again, for what runs after.
    clientEnv(h.id, [h.domain]);
  });
});
