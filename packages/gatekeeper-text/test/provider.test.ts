// The text provider interface and the words' rules (stage 30 step 3, ADR 0672), on Node: the
// fake needs its own secret off localhost and no provider is no text; a second provider module
// behind the same interface gives the host the same events (criterion 8). The module that uses
// them is tested in apps/runner (text-module.test.ts).
import { describe, expect, it } from "vitest";
import { fakeTextLedger, signFakeWebhook } from "../src/fake";
import { providerFor, providerModule, TEXT_PROVIDERS } from "../src/provider";
import { isRoutineShaped, keywordOf, parseText, segmentsOf } from "../src/text";
import { SECOND_MODULE, secondSent } from "./second-fake";

const SITE = "https://gym.example";
let numberSeq = 100_000;
const number = () => `+614${String(++numberSeq).padStart(8, "0")}`;
const words = (body = "Reminder: Strength at 6:00am Mon.") =>
  `Example Gym: ${body} Reply STOP to stop`;

describe("the provider", () => {
  it("the fake needs its own secret off localhost; none set up sends nothing", () => {
    const base = { TEXT_SENDER_NUMBER: "+61400000999" };
    expect(
      providerModule({
        ...base,
        TEXT_PROVIDER: "fake",
        BASE_URL: "https://staging.example/gatekeeper/text",
      }),
    ).toMatchObject({ problem: expect.stringMatching(/FAKE_WEBHOOK_SECRET/) });
    expect(
      providerModule({
        ...base,
        TEXT_PROVIDER: "fake",
        BASE_URL: "http://localhost:5173/gatekeeper/text",
      }),
    ).toMatchObject({ name: "fake" });
    expect(providerModule({ ...base, TEXT_PROVIDER: "" })).toMatchObject({
      problem: expect.stringMatching(/No text provider/),
    });
    expect(providerModule({ ...base, TEXT_PROVIDER: "nope" })).toMatchObject({
      problem: expect.stringMatching(/no text provider nope/),
    });
    expect(
      providerModule({ TEXT_PROVIDER: "fake", FAKE_WEBHOOK_SECRET: "s", TEXT_SENDER_NUMBER: "" }),
    ).toMatchObject({ problem: expect.stringMatching(/sender number/) });
  });

  it("two providers behind one interface: one setting picks the module, the host sees the same", async () => {
    const modules = { ...TEXT_PROVIDERS, second: SECOND_MODULE };
    const results: unknown[] = [];
    for (const name of ["fake", "second"]) {
      const provider = providerFor(
        {
          TEXT_PROVIDER: name,
          TEXT_SENDER_NUMBER: "+61400000999",
          BASE_URL: "https://crm.example.com/gatekeeper/text",
          FAKE_WEBHOOK_SECRET: "fake-text-test-secret",
        },
        modules,
      );
      const to = number();
      const { providerRef } = await provider.send({ from: "+61400000999", to, text: words() });
      await provider.startCheck({ from: "+61400000999", to });
      const code = name === "fake" ? ((await fakeTextLedger().codeFor(to)) as string) : "424242";
      const checked = await provider.check({ to, code });
      const body =
        name === "fake"
          ? JSON.stringify({
              id: "e1",
              events: [{ type: "receipt", ref: providerRef, status: "delivered" }],
            })
          : new URLSearchParams({
              MessageId: "e1",
              Kind: "status",
              Ref: providerRef,
              Status: "DELIVRD",
            }).toString();
      const headers: Record<string, string> =
        name === "fake"
          ? { "x-fake-signature": await signFakeWebhook("fake-text-test-secret", body) }
          : { "x-second-token": "second-secret" };
      const verified = await provider.verifyWebhook(
        headers,
        new TextEncoder().encode(body),
        Math.floor(Date.now() / 1000),
      );
      results.push({
        checked,
        verified: verified.ok
          ? verified.events.map((e) =>
              e.type === "receipt" ? { ...e, providerRef: "-", at: "-" } : e,
            )
          : verified,
      });
    }
    expect(results[0]).toEqual(results[1]);
    expect(results[0]).toEqual({
      checked: true,
      verified: [{ type: "receipt", providerRef: "-", status: "delivered", at: "-" }],
    });
    expect(secondSent).toHaveLength(1);
  });
});

describe("words", () => {
  it("counts segments as the host does, reads keywords, and knows routine shape", () => {
    expect(segmentsOf("a".repeat(160))).toBe(1);
    expect(segmentsOf("a".repeat(161))).toBe(2);
    expect(segmentsOf(`€${"a".repeat(159)}`)).toBe(2);
    expect(segmentsOf(`ä${"a".repeat(69)}`)).toBe(1);
    expect(segmentsOf(`✓${"a".repeat(70)}`)).toBe(2);
    expect(["STOP", "stop.", "Unsubscribe", "START", "help", "hello"].map(keywordOf)).toEqual([
      "stop",
      "stop",
      "stop",
      "start",
      "help",
      null,
    ]);
    const t = parseText({
      to: "+61400000001",
      text: words(`at ${SITE}/b`),
      business: "Example Gym",
    });
    expect(isRoutineShaped(t, SITE)).toBe(true);
    expect(isRoutineShaped(t, null)).toBe(false);
  });
});
