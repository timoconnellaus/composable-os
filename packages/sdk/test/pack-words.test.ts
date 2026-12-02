// A pack's words outside its screens (stage 86 Part H, ADR 1083): a tool's refusal carries the key
// of its words in the pack's message file beside the English the model reads, across the isolate
// boundary; a routine message and a notification may name a key, whose words go with the manifest
// and are rendered by the host in the product's glossary.
import { describe, expect, it } from "vitest";
import {
  buildAutomationContext,
  defineExtension,
  defineMessages,
  defineTool,
  notificationInput,
  OpsCallError,
  refusal,
  routineMessage,
  routineWords,
  runExtension,
  toManifest,
  validateManifest,
  z,
} from "../src/index.ts";

const en = defineMessages({
  "errors.full": "{class} is full: no {term:person} can book it.",
  "errors.plain": "Not now.",
  "mail.booked.subject": "Booked: {class}",
  "mail.booked.text":
    "A {term:person} is booked into {class}[, in {room}].\n{places, plural, one {# place is} other {# places are}} left.",
  "mail.booked.push.title": "{Term:person} booked",
  "mail.booked.push.body": "{class}.",
  "mail.short.subject": "Booked: {class}",
  "mail.short.text": "A {term:person} is booked into {class}.",
  "notices.noTicks.title": "No ticks: {record}",
  "notices.noTicks.body": "{booked, plural, one {# {term:person}} other {# {term:people}}} booked.",
});

const GYM = { person: { one: "member", other: "members" } };

describe("a tool's refusal", () => {
  it("refusal() gives the English in neutral words, with the key and params", () => {
    const error = refusal(en, "errors.full", { class: "Yoga" });
    expect(error).toBeInstanceOf(OpsCallError);
    expect(error.code).toBe("conflict");
    expect(error.message).toBe("Yoga is full: no person can book it.");
    expect(error.key).toBe("errors.full");
    expect(error.params).toEqual({ class: "Yoga" });
    expect(refusal(en, "errors.plain", undefined, "invalid_input").code).toBe("invalid_input");
  });

  it("crosses back to the host with its key and params; an error without one is as it was", async () => {
    const book = defineTool({
      description: "Fixture: refuses a full class.",
      input: z.object({ full: z.boolean() }),
      output: z.object({ ok: z.boolean() }),
      risk: "write",
      handler: ({ full }) => {
        if (full) throw refusal(en, "errors.full", { class: "Yoga" });
        throw new OpsCallError("conflict", "Taken");
      },
    });
    const extension = defineExtension({
      id: "fixture",
      version: "1.0.0",
      contractVersion: 1,
      messages: en,
      tools: { book },
    });
    const refused = await runExtension(
      extension,
      { kind: "tool", tool: "book", input: { full: true } },
      {},
    );
    expect(refused).toEqual({
      ok: false,
      error: {
        code: "conflict",
        message: "Yoga is full: no person can book it.",
        key: "errors.full",
        params: { class: "Yoga" },
      },
    });
    const plain = await runExtension(
      extension,
      { kind: "tool", tool: "book", input: { full: false } },
      {},
    );
    expect(plain).toEqual({ ok: false, error: { code: "conflict", message: "Taken" } });
  });

  it("a host error's key reaches the tool's code on OpsCallError", async () => {
    const ctx = buildContext();
    await expect(ctx.ops.call("record.get" as never, {} as never)).rejects.toMatchObject({
      code: "not_found",
      key: "errors.notFound",
    });
  });
});

function buildContext() {
  return buildAutomationContext(
    { id: "fixture", version: "1.0.0" },
    {
      ops: {
        call: async () => ({
          ok: false,
          error: { code: "not_found", message: "No person", key: "errors.notFound" },
        }),
      },
    },
    {
      automation: "fixture.a",
      runId: "run_1",
      trigger: "record.created",
    } as never,
  );
}

describe("the manifest carries the pack's words", () => {
  const mailer = (messages?: Record<string, string>, key = "mail.short") =>
    defineExtension({
      id: "gym",
      version: "1.0.0",
      contractVersion: 1,
      ...(messages ? { messages } : {}),
      permissions: { modules: ["ops", "routine-mail"] },
      objects: {
        booking: {
          label: "Booking",
          plural: "Bookings",
          role: "setup",
          titleField: "title",
          fields: {
            title: { type: "text", label: "Title" },
            person: { type: "relation", label: "Person", to: "person" },
          },
        },
      },
      routineMail: {
        booked: {
          label: "Booked",
          description: "When a booking is made.",
          about: "booking",
          slots: {
            class: { field: "title" },
            room: { field: "title", optional: true },
            places: { count: { max: 100 } },
          },
          messages: { booked: { ...routineMessage(en, "mail.short"), key } },
        },
      },
    } as Parameters<typeof defineExtension>[0]);

  it("routineMessage() writes the neutral English and keeps the key; the manifest has the file", () => {
    const message = routineMessage(en, "mail.booked");
    expect(message.key).toBe("mail.booked");
    expect(message.subject).toBe("Booked: {class}");
    expect(message.text).toBe("A person is booked into {class}[, in {room}].\n0 places are left.");
    expect(message.push).toEqual({ title: "Person booked", body: "{class}." });
    const manifest = toManifest(mailer(en));
    expect(manifest.messages?.["mail.booked.subject"]).toBe("Booked: {class}");
    expect(validateManifest(manifest).issues).toEqual([]);
  });

  it("a key the file lacks is a contract issue", () => {
    const { issues } = validateManifest(toManifest(mailer(en, "mail.gone")));
    expect(issues.map((i) => i.path)).toContain("routineMail.booked.messages.booked.key");
    const none = validateManifest(toManifest(mailer(undefined)));
    expect(none.issues.map((i) => i.path)).toContain("routineMail.booked.messages.booked.key");
  });

  it("routineWords() renders the file's words in a glossary, plurals by the counts passed", () => {
    const declared = routineMessage(en, "mail.booked");
    const gym = routineWords(declared, en, { glossary: GYM, params: { places: 1 } });
    expect(gym.text).toBe("A member is booked into {class}[, in {room}].\n1 place is left.");
    expect(gym.push).toEqual({ title: "Member booked", body: "{class}." });
    const neutral = routineWords(declared, en, { params: { places: 3 } });
    expect(neutral.text).toBe("A person is booked into {class}[, in {room}].\n3 places are left.");
    // No key, or no file: the declared words.
    expect(routineWords({ subject: "S", text: "T" }, en, { glossary: GYM })).toEqual({
      subject: "S",
      text: "T",
    });
    expect(routineWords(declared, undefined, { glossary: GYM })).toBe(declared);
  });
});

describe("a notification by key", () => {
  const event = {
    automation: "gym.noTicks",
    runId: "run_9",
    trigger: "record.updated",
    record: { object: "gym.class", id: "cls_1", title: "Yoga" },
  } as never;

  it("names the key and params, with the file's English (record filled) for the model", () => {
    const input = notificationInput(
      event,
      "admins",
      { key: "notices.noTicks", params: { booked: 2 } },
      "step:1",
      en,
    );
    expect(input).toMatchObject({
      title: "No ticks: Yoga",
      body: "2 people booked.",
      key: "notices.noTicks",
      params: { record: "Yoga", booked: 2 },
    });
  });

  it("refuses a key the file lacks a title for, unless a title is given", () => {
    expect(() => notificationInput(event, "admins", { key: "notices.gone" }, "s:1", en)).toThrow(
      /notices\.gone\.title/,
    );
    const titled = notificationInput(
      event,
      "admins",
      { key: "notices.gone", title: "Hello {record}" },
      "s:1",
      en,
    );
    expect(titled.title).toBe("Hello Yoga");
    expect(titled.key).toBe("notices.gone");
  });

  it("one by English words is as it was", () => {
    const input = notificationInput(event, "admins", { title: "Hi {record}" }, "s:1");
    expect(input.title).toBe("Hi Yoga");
    expect("key" in input).toBe(false);
  });
});
