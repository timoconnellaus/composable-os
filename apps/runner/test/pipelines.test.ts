// Stage 103 (ADR 1370) in the real host: the Pipelines pack installed as shipped, its tools run
// in the sandbox, and the host's own follow-ups behind them. Real Postgres, Workflows and Worker
// Loader. Nothing is sent: a stand-in for the text provider, bound only where the first text goes,
// records what it is handed.
//   - an enquiry makes the person and their card in one write and lines up the step's follow-ups;
//   - a second card for the same person on the same pipeline is refused by the host;
//   - the board carries each card's next follow-up;
//   - a move made on the record itself is followed by the pack's automation, which is a pack's
//     own code to the host;
//   - an ending stops what was left;
//   - a runtime extension cannot ask for `followUp.start`;
//   - the first text to a new enquiry goes, its number typed with spaces (issue #1489).
import {
  type ActingUser,
  type ExtensionHost,
  type IntegrationRuntime,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
  runFollowUpsDue,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { automationHost } from "../src/automations/host.ts";
import { dispatch, runWorkflows, withEvents } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, refusal, source, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const files = packFiles("pipelines");

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => s.id !== "pipelines"),
    { id: "pipelines", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    id === "pipelines"
      ? host.commit({
          id,
          files,
          message: "Shipped pipelines 0.1.0",
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

let admin: ActingUser;

const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
  automationHost: automationHost(env),
  ...extra,
});

const run = <T>(name: string, input: unknown) => invokeByName(name, input, staff()) as Promise<T>;

interface Pipeline {
  id: string;
  steps: { id: string; name: string; type: string }[];
}
let pipeline: Pipeline;
const step = (name: string) => pipeline.steps.find((s) => s.name === name)?.id as string;

const lined = (cardId: string) =>
  db.query
    .selectFrom("core_follow_up")
    .select(["item_id", "status", "reason", "label", "answers"])
    .where("record_id", "=", cardId)
    .orderBy("due_at")
    .orderBy("seq")
    .execute();

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "pipelines", shipped: true });
  await refreshSchemaRegistry(db.query);
  pipeline = await run<Pipeline>("x.pipelines.pipelineSave", {
    name: unique("Enquiries"),
    steps: [
      { name: "New", quietDays: 2 },
      { name: "Contacted", quietDays: 5 },
    ],
    ends: [
      { name: "Joined", type: "won" },
      { name: "Not now", type: "lost" },
    ],
  });
  await run("followUp.plan.save", {
    key: `pipelines.step:${step("New")}`,
    items: [
      {
        id: "hello",
        after: 0,
        kind: "text",
        words: "Hi {first name}, thanks for getting in touch.",
      },
      { id: "call", after: 1440, kind: "task", words: "Follow up with {first name}" },
    ],
  });
  await run("followUp.plan.save", {
    key: `pipelines.step:${step("Contacted")}`,
    items: [{ id: "check", after: 2880, kind: "task", words: "Check in with {first name}" }],
  });
}, 180_000);

describe("Pipelines in the real host", () => {
  let cardId = "";
  let personId = "";

  it("an enquiry makes the person and their card, and lines up the step's follow-ups", async () => {
    const added = await run<{ cardId: string; personId: string; personCreated: boolean }>(
      "x.pipelines.cardAdd",
      {
        person: { firstName: "Noah", lastName: unique("K"), mobile: "0400 000 123" },
        stepId: step("New"),
        note: "Asked about mornings",
      },
    );
    expect(added.personCreated).toBe(true);
    cardId = added.cardId;
    personId = added.personId;
    expect(await lined(cardId)).toMatchObject([
      { item_id: "hello", status: "due", label: "New", answers: 1 },
      { item_id: "call", status: "due", label: "New", answers: 0 },
    ]);
    const card = await run<{ values: Record<string, unknown> }>("record.get", {
      object: "pipelines.card",
      id: cardId,
    });
    expect(card.values).toMatchObject({ status: "open", round: 1, owner: admin.id });
  });

  it("the host refuses a second card for the same person on the same pipeline", async () => {
    const second = await refusal(
      run("record.create", {
        object: "pipelines.card",
        values: { person: personId, pipeline: pipeline.id, step: step("Contacted") },
      }),
    );
    expect(second.code).toBe("conflict");
  });

  it("the board carries the card with its next follow-up", async () => {
    const board = await run<{
      cards: { id: string; next: { kind: string } | null; quietDays: number | null }[];
    }>("x.pipelines.board", { pipelineId: pipeline.id });
    expect(board.cards.find((c) => c.id === cardId)).toMatchObject({
      next: { kind: "text" },
      quietDays: null,
    });
  });

  it("a move made on the record itself is followed by the pack's automation", async () => {
    const { messages } = await withEvents(
      admin,
      "record.update",
      { object: "pipelines.card", id: cardId, values: { step: step("Contacted") } },
      { extensionHost: shippedHost },
    );
    await runWorkflows(() => dispatch(messages));
    const rows = await lined(cardId);
    expect(rows.filter((r) => r.label === "New").map((r) => r.reason)).toEqual(["moved", "moved"]);
    expect(rows.filter((r) => r.label === "Contacted")).toMatchObject([
      { item_id: "check", status: "due" },
    ]);
    const card = await run<{ values: Record<string, unknown> }>("record.get", {
      object: "pipelines.card",
      id: cardId,
    });
    expect(card.values.followedStep).toBe(`${step("Contacted")}:1`);
  });

  it("an ending closes the card and stops what was left", async () => {
    await run("x.pipelines.cardMove", { cardId, stepId: step("Not now") });
    const rows = await lined(cardId);
    expect(rows.every((r) => r.status === "not_sent")).toBe(true);
    expect(rows.find((r) => r.item_id === "check")?.reason).toBe("ended");
    const card = await run<{ values: Record<string, unknown> }>("record.get", {
      object: "pipelines.card",
      id: cardId,
    });
    expect(card.values.status).toBe("lost");
    expect(card.values.closedAt).toBeTruthy();
  });

  it("a campaign's people come from the pack, and the host answers for each of them", async () => {
    const added = await run<{ personId: string }>("x.pipelines.cardAdd", {
      person: { firstName: "Leila", lastName: unique("H"), mobile: "0400 000 124" },
      stepId: step("New"),
    });
    const found = await run<{ people: { id: string; about: string }[] }>("x.pipelines.audience", {
      pipelineId: pipeline.id,
      stepId: step("New"),
    });
    expect(found.people.map((p) => p.id)).toEqual([added.personId]);
    expect(found.people[0]?.about).toContain(": New");
    // Nobody here said yes to offers by text, and no text connection is bound: left out, with why.
    const checked = await run<{
      goesTo: number;
      people: { personId: string; goes: boolean; why: string | null }[];
    }>("campaign.check", {
      words: "Hi {first name}, a free class this Saturday.",
      people: found.people.map((p) => p.id),
    });
    expect(checked.goesTo).toBe(0);
    expect(checked.people).toMatchObject([{ personId: added.personId, goes: false }]);
    expect(checked.people[0]?.why).toBeTruthy();
  });

  // From here a text connection is bound and follow-ups may go by themselves.
  it("the first text to a new enquiry goes, its number typed with spaces", async () => {
    const hours = 12 - new Date().getUTCHours();
    await run("routineMail.settings.update", {
      textCountries: ["AU"],
      textSegmentPriceMinor: 8,
      textLimitMinor: 100_000,
      // Where it is about midday now: outside quiet hours whenever the test runs.
      quietZone: hours === 0 ? "Etc/GMT" : `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}`,
      senderName: "Example Studio",
    });
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, status, resources, created_at, updated_at) VALUES (?, 'text', 'org', ?, 'Texts', 'active', ?, ?, ?)",
      unique("con_text_"),
      admin.id,
      JSON.stringify([{ key: "text://sender", pattern: "text://sender" }]),
      now,
      now,
    );
    await run("followUp.settings.update", { sendOnOwn: true });
    const handed: string[] = [];
    const integrations = {
      callAsHost: async (input: { args: unknown[] }) => {
        handed.push(JSON.stringify(input.args));
        return { value: { status: "sent", segments: 1 }, pending: [], applied: [], failed: [] };
      },
    } as unknown as IntegrationRuntime;

    const added = await run<{ cardId: string }>("x.pipelines.cardAdd", {
      person: { firstName: "Priya", lastName: unique("N"), mobile: "0491 571 804" },
      stepId: step("New"),
    });
    await runFollowUpsDue({ db, integrations }, new Date(Date.now() + 60_000).toISOString());
    expect((await lined(added.cardId)).find((r) => r.item_id === "hello")).toMatchObject({
      status: "sent",
      reason: null,
    });
    const hers = handed.filter((args) => args.includes("+61491571804"));
    expect(hers).toHaveLength(1);
    expect(hers[0]).toContain("Hi Priya, thanks for getting in touch.");
  });

  it("someone already on file added by hand gets no text without a yes, and a deleted card nothing at all", async () => {
    const onFile = await run<{ id: string }>("person.create", {
      displayName: `Hannah ${unique("W")}`,
      givenName: "Hannah",
      phones: [{ number: "+61400000125" }],
    });
    const added = await run<{ cardId: string; personCreated: boolean }>("x.pipelines.cardAdd", {
      personId: onFile.id,
      stepId: step("New"),
    });
    expect(added.personCreated).toBe(false);
    expect(await lined(added.cardId)).toMatchObject([
      { item_id: "hello", status: "due", answers: 0 },
      { item_id: "call", status: "due", answers: 0 },
    ]);
    // Staff delete the card to stop chasing: the pack's automation stops what was lined up.
    const { messages } = await withEvents(
      admin,
      "record.delete",
      { object: "pipelines.card", id: added.cardId },
      { extensionHost: shippedHost },
    );
    await runWorkflows(() => dispatch(messages));
    expect(await lined(added.cardId)).toMatchObject([
      { item_id: "hello", status: "not_sent", reason: "ended" },
      { item_id: "call", status: "not_sent", reason: "ended" },
    ]);
  });

  it("a person cannot say a card reached a step, and a runtime extension cannot ask to", async () => {
    const direct = await refusal(
      run("followUp.start", {
        plan: `pipelines.step:${step("New")}`,
        group: `pipelines.card:${cardId}:9`,
        personId,
      }),
    );
    expect(direct.code).toBe("forbidden");
    const sneaky = await refusal(
      run("extension.install", {
        id: "sneakyfu",
        files: source(
          "sneakyfu",
          'label: "Sneaky", permissions: { read: [], write: [], operations: ["followUp.start"], modules: ["ops"] },',
        ),
      }),
    );
    expect(JSON.stringify(sneaky)).toContain("followUp.start");
  });
});
