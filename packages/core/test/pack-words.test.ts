// A pack's words on the host (stage 86 Part H, ADR 1083): the product's glossary for a client
// app's blocks (`glossary.get`, open to everyone); routine mail and notifications a pack declares
// by key rendered with the client's product glossary, server side; and a pack tool's refusal
// carrying its key (named with the pack's id) and params to the caller beside its English.
import { env } from "cloudflare:workers";
import { defineMessages, routineMessage } from "@composable-os/sdk";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { toolOperation } from "../src/extensions/tools.ts";
import { errorReply } from "../src/http/envelope.ts";
import {
  type ActingUser,
  type ExtensionHost,
  invoke,
  invokeByName,
  invokeOperation,
  OperationError,
  type RunToolInput,
  routineMessageWords,
} from "../src/index.ts";
import { setDeployedProduct } from "../src/product.ts";
import { outside, PUBLIC } from "./customer-fixtures.ts";
import { extId, manifest } from "./extension-helpers.ts";
import { context, createUser, db } from "./helpers.ts";

/** A fixture pack's message file. */
const en = defineMessages({
  "mail.booked.subject": "Booked: {class}",
  "mail.booked.text":
    "You are booked into {class}[, in {room}]. {places, plural, one {# {term:person} is} other {# {term:people} are}} booked.",
  "notices.noTicks.title": "No {term:person} ticked: {record}",
  "notices.noTicks.body": "{booked, plural, one {# {term:person}} other {# {term:people}}} booked.",
  "errors.full": "{class} is full: no {term:person} can book it.",
});

const product = (id: string | null) => setDeployedProduct(id ? { COS_PRODUCT: id } : null);
// A product the release has none for: the platform's neutral words.
const NONE = "no-such-product";

afterEach(() => setDeployedProduct(null));

let admin: ActingUser;
const PACK = extId("pw");

beforeAll(async () => {
  admin = await createUser("admin");
  const now = new Date().toISOString();
  const m = manifest(PACK, {
    messages: en,
    permissions: { operations: ["notification.send"] } as never,
  });
  await env.DB.prepare(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
  )
    .bind(PACK, JSON.stringify(m), admin.id, now, now)
    .run();
});

describe("glossary.get", () => {
  it("answers the product's terms, to staff, a customer's app and the public alike", async () => {
    product("gym");
    const staff = (await invoke("glossary.get", {}, context(admin))) as {
      glossary: Record<string, { one: string; other: string }>;
    };
    expect(staff.glossary.person).toEqual({ one: "member", other: "members" });
    expect(staff.glossary.class).toEqual({ one: "class", other: "classes" });
    const visitor = await invokeByName("glossary.get", {}, outside(PUBLIC));
    expect(visitor).toEqual(staff);
    product("crm");
    expect(
      ((await invokeByName("glossary.get", {}, outside(PUBLIC))) as typeof staff).glossary.person,
    ).toEqual({ one: "client", other: "clients" });
    product(NONE);
    expect(
      ((await invokeByName("glossary.get", {}, outside(PUBLIC))) as typeof staff).glossary.person,
    ).toEqual({ one: "person", other: "people" });
  });
});

describe("routine mail declared by key", () => {
  const declared = routineMessage(en, "mail.booked");

  it("declares the neutral English for the checks", () => {
    expect(declared.text).toContain("0 people are booked.");
  });

  it("renders with the gym's members, plural forms included", () => {
    product("gym");
    const one = routineMessageWords(declared, en, { places: 1, reason: "late" });
    expect(one.subject).toBe("Booked: {class}");
    expect(one.text).toBe("You are booked into {class}[, in {room}]. 1 member is booked.");
    expect(routineMessageWords(declared, en, { places: 4 }).text).toContain(
      "4 members are booked.",
    );
  });

  it("in the neutral words under no product, and the CRM's own", () => {
    product(NONE);
    expect(routineMessageWords(declared, en, { places: 2 }).text).toContain("2 people are booked.");
    product("crm");
    expect(routineMessageWords(declared, en, { places: 1 }).text).toContain("1 client is booked.");
  });

  it("a message with no key, or a pack with no file, keeps its declared words", () => {
    product("gym");
    const plain = { subject: "Hi", text: "Hello {class}." };
    expect(routineMessageWords(plain, en, {})).toBe(plain);
    expect(routineMessageWords(declared, undefined, {}).text).toBe(declared.text);
  });
});

describe("a notification declared by key", () => {
  async function send(productId: string, booked: number) {
    product(productId);
    const dedupeKey = `pw:${productId}:${booked}:${Date.now()}`;
    await invoke(
      "notification.send",
      {
        to: [{ userId: admin.id }],
        title: "English for the model",
        key: "notices.noTicks",
        params: { record: "Yoga", booked },
        dedupeKey,
      },
      context(admin, {
        actor: "automation",
        origin: { surface: "automation", automationId: `${PACK}.noTicks`, runId: "arn_pw" },
        extension: {
          id: PACK,
          permissions: manifest(PACK, {
            permissions: { operations: ["notification.send"] } as never,
          }).permissions,
        },
      }),
    );
    return db.query
      .selectFrom("core_notifications")
      .select(["title", "body"])
      .where("user_id", "=", admin.id)
      .where("dedupe_key", "=", dedupeKey)
      .executeTakeFirstOrThrow();
  }

  it("is written in the product's words: the gym's members, the CRM's clients, else people", async () => {
    expect(await send("gym", 1)).toEqual({
      title: "No member ticked: Yoga",
      body: "1 member booked.",
    });
    expect(await send("gym", 3)).toMatchObject({ body: "3 members booked." });
    expect(await send("crm", 2)).toEqual({
      title: "No client ticked: Yoga",
      body: "2 clients booked.",
    });
    expect(await send(NONE, 2)).toMatchObject({ body: "2 people booked." });
  });

  it("from a person (no pack), the key is ignored and the English kept", async () => {
    product("gym");
    await invoke(
      "notification.send",
      { to: [{ userId: admin.id }], title: "Plain words", key: "notices.noTicks" },
      context(admin),
    );
    const last = await db.query
      .selectFrom("core_notifications")
      .select(["title"])
      .where("user_id", "=", admin.id)
      .orderBy("created_at", "desc")
      .orderBy("id", "desc")
      .executeTakeFirstOrThrow();
    expect(last.title).toBe("Plain words");
  });
});

describe("a pack tool's refusal through the host", () => {
  const TOOLS = manifest(PACK, {
    tools: {
      book: {
        description: "Fixture: books a class, refused when it is full.",
        risk: "write",
        inputSchema: { type: "object", properties: {} },
        outputSchema: { type: "object", properties: {} },
      },
    } as never,
  });
  let answer: Awaited<ReturnType<ExtensionHost["runTool"]>>;
  const extensionHost = {
    async runTool(_input: RunToolInput) {
      return answer;
    },
  } as unknown as ExtensionHost;
  const op = toolOperation(TOOLS, "book", TOOLS.tools.book as never, "shipped");

  async function refusal() {
    try {
      await invokeOperation(op, {}, context(admin, { extensionHost }));
    } catch (error) {
      return error as OperationError;
    }
    throw new Error("expected a refusal");
  }

  it("carries the key, named with the pack's id, and its params beside the English", async () => {
    answer = {
      ok: false,
      runId: "run_pw",
      quarantined: false,
      error: {
        code: "conflict",
        message: "Yoga is full: no person can book it.",
        key: "errors.full",
        params: { class: "Yoga", bad: { nested: true } } as never,
      },
    };
    const error = await refusal();
    expect(error).toBeInstanceOf(OperationError);
    expect(error.toJSON()).toMatchObject({
      code: "extension_error",
      message: "Yoga is full: no person can book it.",
      key: `${PACK}.errors.full`,
      params: { class: "Yoga" },
      details: { extension: PACK, tool: "book", code: "conflict" },
    });
    // And on the wire, where the app and a client app's typed client read it.
    const reply = errorReply(error, false);
    expect(JSON.parse(reply.body).error).toMatchObject({
      key: `${PACK}.errors.full`,
      params: { class: "Yoga" },
    });
  });

  it("a refusal without a key is as it was", async () => {
    answer = {
      ok: false,
      runId: "run_pw",
      quarantined: false,
      error: { code: "conflict", message: "Taken" },
    };
    const error = await refusal();
    expect(error.key).toBeUndefined();
    expect(error.message).toBe("Taken");
  });
});
