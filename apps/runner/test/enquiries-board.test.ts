// Stage 187 (ADR 2472): an enquiry puts itself on the board. The Forms and Pipelines packs in the
// real host, their automations run.
//   - answers to an enquiry form make one card on a pipeline whose first step waits for them, and
//     the same form sent again makes no second;
//   - a survey, and answers kept as spam, make none; answers a person says aren't spam do;
//   - a card's question (issue 1497) is their latest words, from the version they answered;
//   - someone who hasn't joined and writes in the app for the first time gets a card too.
import {
  type ActingUser,
  type AutomationQueueMessage,
  type ExtensionHost,
  invokeByName,
  memoryEventSink,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { automationHost } from "../src/automations/host.ts";
import { dispatch, runWorkflows, withEvents } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const PACKS = ["forms", "pipelines"] as const;
const FILES: Record<string, Record<string, string>> = Object.fromEntries(
  PACKS.map((id) => [id, packFiles(id)]),
);
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !(s.id in FILES)),
    ...PACKS.map((id) => ({ id, version: "0.1.0" })),
  ],
  commitShipped: (id) =>
    FILES[id]
      ? host.commit({
          id,
          files: FILES[id],
          message: `Shipped ${id} 0.1.0`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

let admin: ActingUser;
let pipelineId: string;

const run = async <T>(name: string, input: unknown): Promise<T> => {
  const { result, messages } = await withEvents<T>(admin, name, input, {
    extensionHost: shippedHost,
  });
  await heard(messages);
  return result;
};
const heard = (messages: AutomationQueueMessage[]) => runWorkflows(() => dispatch(messages));

const questions = {
  items: [
    { kind: "text", key: "name", label: "Name", map: { to: "person", field: "name" } },
    {
      kind: "email",
      key: "email",
      label: "Email",
      required: true,
      map: { to: "person", field: "email" },
    },
  ],
};
async function form(kind: string) {
  const { id } = await run<{ id: string }>("record.create", {
    object: "forms.form",
    values: { title: unique("Ask us"), kind, questions, answeredBy: "staff" },
  });
  await run("record.update", { object: "forms.form", id, values: { status: "open" } });
  await run("record.publish", { object: "forms.form", id });
  return id;
}
async function enter(formId: string, email: string) {
  await run("x.forms.enter", { formId, answers: { name: "Mia Reid", email } });
  const sent = await run<{ items: { id: string }[] }>("record.list", {
    object: "forms.submission",
    filter: { field: "form", op: "eq", value: formId },
    limit: 1,
  });
  return sent.items[0]?.id;
}
const cards = async () =>
  (
    await run<{ cards: { id: string; person: { id: string } }[] }>("x.pipelines.board", {
      pipelineId,
    })
  ).cards;

beforeAll(async () => {
  admin = await createAdmin();
  for (const id of PACKS) await run("extension.install", { id, shipped: true });
  await refreshSchemaRegistry(db.query);
  const move = await run<{ id: string }>("record.create", {
    object: "pipelines.move",
    values: {
      key: "getInTouch",
      name: "when they get in touch",
      signals: { items: ["forms.enquired", "chat.started"] },
      position: 1,
    },
  });
  const made = await run<{ id: string }>("x.pipelines.pipelineSave", {
    name: unique("Enquiries"),
    steps: [{ name: "New", movesOn: move.id }, { name: "Contacted" }],
    ends: [
      { name: "Joined", type: "won" },
      { name: "Not now", type: "lost" },
    ],
  });
  pipelineId = made.id;
}, 180_000);

describe("an enquiry puts itself on the board", () => {
  it("makes one card, however many times the form is sent", async () => {
    const enquiry = await form("enquiry");
    const email = `${unique("mia")}@example.com`.toLowerCase();
    await enter(enquiry, email);
    const first = await cards();
    expect(first).toHaveLength(1);
    await enter(enquiry, email);
    expect((await cards()).map((c) => c.id)).toEqual(first.map((c) => c.id));
  }, 60_000);

  it("a survey makes none; an enquiry kept as spam makes one once a person says it isn't", async () => {
    const before = (await cards()).length;
    await enter(await form("survey"), `${unique("survey")}@example.com`.toLowerCase());
    expect(await cards()).toHaveLength(before);

    const sent = await enter(await form("enquiry"), `${unique("spam")}@example.com`.toLowerCase());
    const [card] = (await cards()).slice(-1);
    expect(await cards()).toHaveLength(before + 1);
    await run("x.forms.markSpam", { submissionId: sent });
    await run("record.delete", { object: "pipelines.card", id: card?.id });
    expect(await cards()).toHaveLength(before);
    await run("x.forms.notSpam", { submissionId: sent });
    expect(await cards()).toHaveLength(before + 1);
  }, 60_000);

  it("says what each person last asked, from the version of the form they answered", async () => {
    const asks = {
      items: [
        ...questions.items,
        { kind: "text", key: "ask", label: "Anything to ask?", long: true },
      ],
    };
    const { id: formId } = await run<{ id: string }>("record.create", {
      object: "forms.form",
      values: { title: unique("Ask us"), kind: "enquiry", questions: asks, answeredBy: "staff" },
    });
    await run("record.update", { object: "forms.form", id: formId, values: { status: "open" } });
    await run("record.publish", { object: "forms.form", id: formId });
    const send = async (name: string, ask: string) => {
      const email = `${unique(name)}@example.com`.toLowerCase();
      const again = async (words: string) => {
        await run("x.forms.enter", { formId, answers: { name, email, ask: words } });
        const sent = await run<{ items: { id: string; values: { person: string } }[] }>(
          "record.list",
          {
            object: "forms.submission",
            filter: { field: "form", op: "eq", value: formId },
            sort: { field: "createdAt", direction: "desc" },
            limit: 1,
          },
        );
        return sent.items[0] as { id: string; values: { person: string } };
      };
      return { ...(await again(ask)), again };
    };
    const ella = await send("Ella", "Do you have a beginners class?");
    const latest = await ella.again("Is there parking?");
    const sam = await send("Sam", "Can I bring my dog?");
    // The form asks something else now: what they answered is still read from its own version.
    await run("record.update", { object: "forms.form", id: formId, values: { questions } });
    await run("record.publish", { object: "forms.form", id: formId });
    const personIds = [ella.values.person, sam.values.person];
    const read = async () =>
      (
        await run<{ items: { personId: string; words: string }[] }>("x.forms.lastAsked", {
          personIds,
        })
      ).items;
    const words = async () =>
      Object.fromEntries((await read()).map((one) => [one.personId, one.words]));
    expect(await words()).toEqual({
      [ella.values.person]: "Is there parking?",
      [sam.values.person]: "Can I bring my dog?",
    });
    // Kept as spam, the words are said no more: the ones before them are.
    await run("x.forms.markSpam", { submissionId: latest.id });
    await run("x.forms.markSpam", { submissionId: sam.id });
    expect(await words()).toEqual({
      [ella.values.person]: "Do you have a beginners class?",
    });
  }, 90_000);

  it("a first message in the app from someone who hasn't joined makes one", async () => {
    const before = (await cards()).length;
    const person = await run<{ id: string }>("person.create", { displayName: "Kit Bell" });
    const customerId = `cus_${unique("k")}`;
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, TRUE, ?, ?)",
      customerId,
      person.id,
      `${customerId}@example.com`.toLowerCase(),
      now,
      now,
    );
    const say = async (key: string) => {
      const sink = memoryEventSink();
      await invokeByName("chat.send", { to: "business", key, words: "Do you run early classes?" }, {
        principal: { kind: "customer", customerId, personId: person.id },
        db,
        extensionHost: shippedHost,
        automationHost: automationHost(env),
        events: sink,
      } as OutsideInvocationContext);
      // What was heard says who, and nothing of what they wrote.
      expect(JSON.stringify(sink.messages)).not.toContain("early classes");
      await heard(sink.messages);
      return sink.messages.length;
    };
    expect(await say("first-message")).toBeGreaterThan(0);
    const after = await cards();
    expect(after).toHaveLength(before + 1);
    expect(after.some((c) => c.person.id === person.id)).toBe(true);
    expect(await say("second-message")).toBe(0);
  }, 60_000);
});
