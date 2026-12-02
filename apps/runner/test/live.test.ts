// Live topics from cos-runner (stage 83 step 1, ADRs 1030 and 1031), through a real tool run in a
// Dynamic Worker: what a shipped pack's write tool commits here comes back with its answer, and the
// calling Worker announces it with its own call; what a live read tool watches comes back too and
// is checked against the object's declared live fields. All names are fixture names.
import {
  type ActingUser,
  type CommitEvent,
  type ExtensionHost,
  invokeByName,
  liveRead,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { liveQueueHook } from "../src/live.ts";
import { createAdmin, db, host, source } from "./helpers.ts";

const PACK = "livefx";

const files = source(
  PACK,
  `permissions: { read: ["person"], write: [], operations: ["record.create", "record.update"], modules: ["ops"] },
  objects: {
    visit: {
      label: "Visit",
      plural: "Visits",
      role: "setup",
      titleField: "title",
      fields: {
        title: { type: "text", label: "Title" },
        person: { type: "relation", label: "Person", to: "person" },
      },
      live: ["person"],
    },
  },
  tools: {
    book: defineTool({
      description: "Fixture: books a visit for a person, in the runner.",
      input: z.object({ person: z.string() }),
      output: z.object({ id: z.string() }),
      handler: async (input, ctx) =>
        ctx.ops.call("record.create", { object: "${PACK}.visit", values: { title: "Visit", person: input.person } }),
    }),
    visits: defineTool({
      description: "Fixture: a person's visits, read live.",
      input: z.object({ person: z.string() }),
      output: z.object({ ok: z.boolean() }),
      risk: "read",
      live: true,
      handler: async (input, ctx) => {
        ctx.live.watch("${PACK}.visit", "person", input.person);
        return { ok: true };
      },
    }),
    stray: defineTool({
      description: "Fixture: watches a field its object does not declare live.",
      input: z.object({ person: z.string() }),
      output: z.object({ ok: z.boolean() }),
      risk: "read",
      live: true,
      handler: async (input, ctx) => {
        ctx.live.watch("${PACK}.visit", "title", input.person);
        return { ok: true };
      },
    }),
  },`,
);

/** A deployment whose release ships the fixture pack. */
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [...(await host.shipped()), { id: PACK, version: "1.0.0" }],
  commitShipped: (id) =>
    id === PACK
      ? host.commit({
          id,
          files,
          message: "Shipped fixture",
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

let admin: ActingUser;
let person: string;

const staff = (extra: Record<string, unknown> = {}) => ({
  actor: "human" as const,
  user: admin,
  origin: { surface: "ui" as const },
  db,
  extensionHost: shippedHost,
  ...extra,
});

beforeAll(async () => {
  admin = await createAdmin();
  await invokeByName("extension.install", { id: PACK, shipped: true }, staff());
  await refreshSchemaRegistry(db.query);
  person = ((await invokeByName("person.create", { givenName: "Ada" }, staff())) as { id: string })
    .id;
});

describe("live topics from a tool's run (ADR 1031)", () => {
  it("what the run committed comes back and is announced with the call that ran it", async () => {
    const events: CommitEvent[] = [];
    await invokeByName(
      `x.${PACK}.book`,
      { person },
      staff({ onCommitted: (event: CommitEvent) => events.push(event) }),
    );
    const announced = events.find((e) => e.operation === `x.${PACK}.book`);
    expect(announced?.topics).toEqual([`${PACK}.visit.person=${person}`]);
  });

  it("what a live read watched comes back, checked against the object's live fields", async () => {
    const live = liveRead();
    await invokeByName(`x.${PACK}.visits`, { person }, staff({ live }));
    expect([...live.topics]).toEqual([`${PACK}.visit.person=${person}`]);
    expect(live.caller).toEqual({ kind: "staff", id: admin.id });

    await expect(
      invokeByName(`x.${PACK}.stray`, { person }, staff({ live: liveRead() })),
    ).rejects.toThrow(`${PACK}.visit does not declare title live`);
  });
});

describe("live topics from any other commit in the runner (ADR 1031)", () => {
  it("go to cos-app on cos-routine-delivery, one message a commit, none when nothing changed", async () => {
    const sent: unknown[] = [];
    const queue = { send: async (message: unknown) => void sent.push(message) };
    const { onCommitted } = liveQueueHook({ ROUTINE_DELIVERY: queue as never });
    const event = { operation: "record.update", changes: [], embeddingsQueued: false };
    onCommitted?.({ ...event, topics: [] });
    onCommitted?.({ ...event, topics: [`${PACK}.visit.person=${person}`] });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(sent).toEqual([{ v: 1, kind: "live", topics: [`${PACK}.visit.person=${person}`] }]);
    expect(liveQueueHook({})).toEqual({});
  });
});
