// The sender's address and the sender configurator: plain code, tested on Node.
import { describe, expect, it } from "vitest";
import senderConfigurator from "../src/configurator/sender-configurator-ui";
import { assertSenderAllowed, senderFromUrl, senderUrl } from "../src/sender";

describe("sender addresses", () => {
  it("round-trips through the resource URL, lower-casing the domain", () => {
    expect(senderUrl("crm@example.com")).toBe("email-send://sender/crm%40example.com");
    expect(senderFromUrl("email-send://sender/CRM%40Example.COM")).toBe("CRM@example.com");
  });

  it("refuses everything when no sender domain is configured", () => {
    expect(() => assertSenderAllowed("crm@example.com", "")).toThrow(/ALLOWED_SENDER_DOMAINS/);
    expect(() => assertSenderAllowed("crm@example.com", " , ")).toThrow(/ALLOWED_SENDER_DOMAINS/);
    expect(() => assertSenderAllowed("crm@example.com", "example.com")).not.toThrow();
    expect(() => assertSenderAllowed("crm@sub.example.com", "example.com")).toThrow();
  });
});

describe("sender configurator spec", () => {
  const ui = { allowedDomains: async () => ["example.com"] };

  it("is ready only for a plain address", () => {
    expect(senderConfigurator.isReady({ values: { address: "crm@example.com" } })).toBe(true);
    expect(senderConfigurator.isReady({ values: { address: "crm" } })).toBe(false);
  });

  it("builds the resource URL for an allowed domain", async () => {
    expect(
      await senderConfigurator.resourceUrl({ values: { address: " crm@example.com " }, ui }),
    ).toBe("email-send://sender/crm%40example.com");
    await expect(
      senderConfigurator.resourceUrl({ values: { address: "crm@other.test" }, ui }),
    ).rejects.toThrow(/example.com/);
  });

  it("reads its values back from a resource URL", () => {
    expect(
      senderConfigurator.initialValuesFromResourceUrl({
        resourceUrl: "email-send://sender/crm%40example.com",
        resourceUrlPattern: "email-send://sender/:address",
        ui,
      }),
    ).toEqual({ address: "crm@example.com" });
  });
});
