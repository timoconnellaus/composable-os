// A mailbox's name and URL, and a received message as the host's ingest reads it (stage 73 step 6).
import { describe, expect, it } from "vitest";
import { localPartOf, mailboxFromUrl, mailboxUrl, validateEmailName } from "../src/mailbox";
import { parseReceived } from "../src/parse";

const BASE = "https://crm.example.com/gatekeeper/email";

describe("a mailbox", () => {
  it("is a plain local part, lower case, under the gatekeeper's base", () => {
    expect(validateEmailName(" Hello.Desk ")).toEqual({ ok: true, emailName: "hello.desk" });
    for (const bad of ["", ".a", "a.", "a..b", "a b", "a@b", "x".repeat(65)]) {
      expect(validateEmailName(bad).ok, bad).toBe(false);
    }
    expect(mailboxUrl(BASE, "Desk")).toBe(`${BASE}/mailbox/desk`);
    expect(mailboxFromUrl(BASE, `${BASE}/mailbox/desk`)).toBe("desk");
    expect(() =>
      mailboxFromUrl(BASE, "https://elsewhere.example/gatekeeper/email/mailbox/x"),
    ).toThrow(/Not a mailbox/);
    expect(() => mailboxFromUrl(BASE, `${BASE}/mailbox/a..b`)).toThrow(/consecutive dots/);
  });

  it("is found by a recipient's local part", () => {
    expect(localPartOf("Desk@Gym.Example")).toBe("desk");
    expect(localPartOf("not-an-address")).toBeNull();
    expect(localPartOf("a..b@gym.example")).toBeNull();
  });
});

describe("a received message", () => {
  it("is read for its Message-ID, people, subject, date and text", async () => {
    const raw = [
      "From: Ana Member <Ana@Customer.Test>",
      "To: desk@gym.example",
      "Cc: Boss <boss@gym.example>",
      "Subject: Can I change my booking?",
      "Date: Tue, 15 Dec 2026 09:30:00 +1100",
      "Message-ID: <ABC-123@Customer.Test>",
      "In-Reply-To: <earlier@gym.example>",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "Hi, could I move Tuesday's class to Thursday?",
      "",
    ].join("\r\n");
    expect(await parseReceived(raw)).toEqual({
      messageId: "abc-123@customer.test",
      from: { name: "Ana Member", address: "ana@customer.test" },
      to: [{ name: "", address: "desk@gym.example" }],
      cc: [{ name: "Boss", address: "boss@gym.example" }],
      subject: "Can I change my booking?",
      date: "2026-12-14T22:30:00.000Z",
      text: "Hi, could I move Tuesday's class to Thursday?\n",
      html: null,
      inReplyTo: "earlier@gym.example",
    });
  });
});
