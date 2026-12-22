// The email-send module's vendor and account (stage 73 step 6): what the Worker's
// GatekeeperVendor and account answered, now the connections process's gatekeeper interface.
import { describe, expect, it } from "vitest";
import type { AccountContext } from "../src/connections/gatekeeper.ts";
import { emailSendGatekeeper as vendor } from "../src/connections/modules/email-send.ts";

const account: AccountContext = {
  connectionId: "con_email",
  vendor: "email-send",
  account: {
    get: async () => null,
    put: async () => {},
    delete: async () => {},
    list: async () => [],
  },
  secrets: { get: async () => null, put: async () => {}, delete: async () => {} },
  baseUrl: "https://crm.example.com/gatekeeper/email-send",
  vars: { ALLOWED_SENDER_DOMAINS: "example.com, Example.org" },
};

describe("vendor", () => {
  it("describes itself as auto-provisioned", () => {
    const description = vendor.describe();
    expect(description.displayName).toBe("Email sending");
    expect(description.autoProvisionsAccount).toBe(true);
  });

  it("offers one grantable resource: a sender address", async () => {
    expect(await vendor.supportedResources(account)).toEqual([
      expect.objectContaining({
        urlPattern: "email-send://sender/:address",
        title: "Sender address",
        grantable: true,
      }),
    ]);
  });

  it("serves self-contained session types", () => {
    const types = vendor.types();
    expect(types).toContain("export interface EmailSendSession");
    expect(types).not.toMatch(/^import /m);
  });

  it("has no connect flow", () => {
    expect(vendor.beginConnect).toBeUndefined();
  });
});

describe("account", () => {
  it("binds an allowed sender", async () => {
    expect(await vendor.bind(account, "email-send://sender/crm%40example.com")).toMatchObject({
      url: "email-send://sender/crm%40example.com",
      pattern: "email-send://sender/:address",
      title: "Email from crm@example.com",
      bindingName: "EMAIL_SEND",
      tsType: "EmailSendSession",
    });
  });

  it("refuses a sender outside ALLOWED_SENDER_DOMAINS", async () => {
    await expect(vendor.bind(account, "email-send://sender/crm%40evil.test")).rejects.toThrow(
      /can't be sent from evil.test/,
    );
  });

  it("refuses malformed resource URLs", async () => {
    await expect(vendor.bind(account, "https://example.com/")).rejects.toThrow(
      /sender address URL/,
    );
    await expect(vendor.bind(account, "email-send://sender/not-an-address")).rejects.toThrow(
      /plain email address/,
    );
    await expect(vendor.bind(account, "email-send://sender/%E0%A4%A")).rejects.toThrow(/encoded/);
  });

  it("answers the configurator's allowed domains", async () => {
    expect(
      await vendor.configure?.(account, "email-send://sender/:address", "allowedDomains", []),
    ).toEqual(["example.com", "example.org"]);
    await expect(
      vendor.configure?.(account, "email-send://other/:x", "allowedDomains", []) ??
        Promise.resolve(),
    ).rejects.toThrow(/Unsupported/);
  });

  it("is labelled, and has nothing to revoke", async () => {
    expect(await vendor.describeAccount(account)).toEqual({ label: "Email sending" });
    await vendor.revoke(account);
  });
});
