// The module on a host of many clients (stage 66; ADR 0616, "Email sending per client"): a sender
// is allowed only on the client's own verified sender domains, read from its environment
// (`COS_SENDER_DOMAINS`) at bind, at send and at apply; the deployment's ALLOWED_SENDER_DOMAINS is
// never read; no domains or another domain refuses, and nothing is sent.
import { beforeEach, describe, expect, it } from "vitest";
import {
  assertSenderOfClient,
  NO_CLIENT_SENDER_DOMAINS,
} from "../../../packages/gatekeeper-email-send/src/sender.ts";
import type { EmailSendReceipt } from "../../../packages/gatekeeper-email-send/src/types.ts";
import { env, resetFakes, sentEmails, submissions } from "./email-send-module.ts";

// A sender at a domain the deployment's list allows (example.com), which on a host of many
// clients is no client's unless its environment says so.
const SENDER_URL = "email-send://sender/crm%40example.com";
const external = { to: ["buyer@customer.test"], subject: "Your quote", text: "Hi." };

async function host(domains: string[], url = SENDER_URL) {
  const h = env.TEST_HOST.getByName("per-client");
  await h.open(url, { perClient: { domains } });
  return h;
}
const send = async (h: Awaited<ReturnType<typeof host>>) =>
  (await h.call("send", [external])) as EmailSendReceipt;

beforeEach(resetFakes);

describe("the client's sender domains", () => {
  it("allow exactly a domain, never one under or over it", () => {
    expect(() => assertSenderOfClient("crm@gym-a.example", null)).toThrow(NO_CLIENT_SENDER_DOMAINS);
    expect(() => assertSenderOfClient("crm@gym-a.example", [])).toThrow(NO_CLIENT_SENDER_DOMAINS);
    expect(() => assertSenderOfClient("crm@mail.gym-a.example", ["gym-a.example"])).toThrow(
      /not one of this business's verified sender domains \(gym-a.example\)/,
    );
    expect(() => assertSenderOfClient("crm@gym-a.example", ["mail.gym-a.example"])).toThrow();
    assertSenderOfClient("crm@GYM-A.example", ["gym-a.example"]);
  });
});

describe("binding a sender", () => {
  it("allows a sender on one of the client's domains only", async () => {
    await expect(
      host(["gym-a.example"], "email-send://sender/crm%40gym-a.example"),
    ).resolves.toBeDefined();
    // Another client's domain, or the deployment's list (example.com).
    for (const url of [
      "email-send://sender/crm%40gym-b.example",
      "email-send://sender/crm%40example.com",
    ]) {
      await expect(host(["gym-a.example"], url)).rejects.toThrow(
        /not one of this business's verified sender domains/,
      );
    }
  });

  it("refuses with no domains, whatever the deployment's list says", async () => {
    await expect(host([])).rejects.toThrow(/no verified sender domain/);
  });

  it("offers only the client's domains in the configurator", async () => {
    const h = await host(["example.com"]);
    expect(await h.configure("allowedDomains")).toEqual(["example.com"]);
  });
});

describe("sending", () => {
  it("queues a send from one of the client's domains", async () => {
    const h = await host(["example.com"]);
    expect(await send(h)).toEqual({ status: "pending", id: 1 });
    expect(submissions).toHaveLength(1);
  });

  it("refuses a send when the client has lost the domain since it was bound", async () => {
    for (const domains of [[], ["gym-b.example"]]) {
      const h = await host(["example.com"]);
      await h.clientDomainsNow(domains);
      await expect(send(h), JSON.stringify(domains)).rejects.toThrow(/Refused/);
    }
    expect(submissions).toEqual([]);
    expect(sentEmails).toEqual([]);
  });

  it("is never colleagues' mail: a host of many clients has no internal domains", async () => {
    const h = await host(["example.com"]);
    await h.call("send", [{ to: ["boss@example.com"], subject: "Hi", text: "Hi." }]);
    expect(submissions[0]?.[1]).toMatchObject({ autoApprovable: false });
  });
});

describe("applying", () => {
  it("sends with the client's domains as they are at apply, through the process's SES keys", async () => {
    const h = await host(["example.com"]);
    const { id } = await send(h);
    await h.apply(id);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.from).toBe("crm@example.com");
  });

  it("refuses at apply a domain the client lost since it was queued, and never sends it", async () => {
    for (const domains of [[], ["gym-b.example"]]) {
      await resetFakes();
      const h = await host(["example.com"]);
      const { id } = await send(h);
      await h.clientDomainsNow(domains);
      await expect(h.apply(id), JSON.stringify(domains)).rejects.toThrow(/Refused/);
      expect(sentEmails).toEqual([]);
      // Refused before anything was sent, so it is settled as failed: applying again with the
      // domain back sends nothing either.
      await h.clientDomainsNow(["example.com"]);
      await h.apply(id).catch(() => undefined);
      expect(sentEmails).toEqual([]);
    }
  });
});
