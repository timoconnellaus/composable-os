import { afterEach, expect, test } from "vitest";
import { fakePushLedger } from "../src/fake";
import { parseMessage } from "../src/message";
import { type ProviderModule, PUSH_PROVIDERS, providerFor, providerModule } from "../src/provider";

afterEach(() => fakePushLedger().clear());

const phone = { id: "pud_1", platform: "ios" as const, token: "cd".repeat(32) };
const message = {
  phones: [phone],
  title: "Yoga Flow is cancelled",
  body: "Mon 9 Mar, 18:00.",
  open: { screen: "timetable", object: "bookings.booking", id: "rec_1" },
  idempotencyKey: "routine:rtm_1",
};

test("the setting picks the provider, and another provider is one more module", async () => {
  expect(providerModule({})).toHaveProperty("problem");
  expect(providerModule({ PUSH_PROVIDER: "nope" })).toHaveProperty("problem");
  const sent: string[] = [];
  const second: ProviderModule = {
    title: "Second",
    unavailable: () => undefined,
    open: () => ({
      name: "second",
      send: async (alert) => {
        sent.push(alert.title);
        return { outcome: "sent" };
      },
    }),
  };
  const provider = providerFor({ PUSH_PROVIDER: "second" }, { ...PUSH_PROVIDERS, second });
  await provider.send({ ...phone, title: "t", body: "", open: null, expiresAt: null });
  expect(sent).toEqual(["t"]);
});

test("the fake runs on this machine, or with its own secret", () => {
  expect(providerModule({ PUSH_PROVIDER: "fake" })).toHaveProperty("module");
  const away = { PUSH_PROVIDER: "fake", BASE_URL: "https://staging.example.com/gatekeeper/push" };
  expect(providerModule(away)).toHaveProperty("problem");
  expect(providerModule({ ...away, PUSH_FAKE_SECRET: "x" })).toHaveProperty("module");
});

test("an alert's shape is checked, and an error never repeats what it held", () => {
  expect(parseMessage(message)).toMatchObject({ title: message.title, expiresAt: null });
  const wrong = [
    { ...message, phones: [] },
    { ...message, phones: [phone, phone] },
    { ...message, phones: [{ ...phone, token: "../secret-token" }] },
    { ...message, title: "secret".repeat(20) },
    { ...message, body: "secret".repeat(40) },
    { ...message, open: { screen: "https://secret.example" } },
    { ...message, idempotencyKey: "secret words" },
    { ...message, expiresAt: "secret" },
  ];
  for (const input of wrong) {
    let said = "";
    try {
      parseMessage(input);
    } catch (error) {
      said = String(error);
    }
    expect(said).toContain("Invalid alert");
    expect(said).not.toContain("secret");
  }
});
