// Stage 103 (ADR 1370 as amended 2026-12-22): one Pipelines pack, set up differently by each
// product. A product that is not the gym, with a pack of its own that says when a quote is
// accepted, sets up its own board, sources, a pipeline to start from and what moves a card, all
// as setup entries: ordinary records. Nothing in the Pipelines pack is edited for it, and the pack
// installed here is the one shipped. Real Postgres, Workflows and Worker Loader; nothing is sent.
//   - setup makes the product's board, sources, move and template, and nothing of a gym's;
//   - a quote accepted, which only the other pack knows of, moves the person's card;
//   - what setup made is the business's: it changes a step and what moves a card, and running
//     setup again puts nothing back.
import {
  type ActingUser,
  beginProductSetup,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
  runProductSetup,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import type { SetupEntry } from "../../../products/src/index.ts";
import { automationHost } from "../src/automations/host.ts";
import { dispatch, runWorkflows, withEvents } from "./automation-fixture.ts";
import { createAdmin, db, host, source, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

/** Another product's pack: quotes, and the one thing it says happens to a person. */
const QUOTES = source(
  "quotes",
  `label: "Quotes (fixture)",
  objects: {
    quote: {
      label: "Quote", plural: "Quotes", titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        person: { type: "relation", label: "Person", to: "person", required: true },
        state: { type: "select", label: "State", options: [
          { value: "draft", label: "Draft" },
          { value: "sent", label: "Sent" },
          { value: "accepted", label: "Accepted" },
        ] },
      },
      states: { field: "state", initial: "draft", moves: [
        { from: "draft", to: "sent", by: ["staff"] },
        { from: "sent", to: "accepted", by: ["staff"], final: true },
      ] },
    },
  },
  journeySignals: {
    accepted: {
      label: "Quote accepted",
      description: "The customer accepts a quote.",
      object: "quote",
      person: "person",
      enters: ["accepted"],
    },
  },
  permissions: { write: ["quotes.quote"], modules: ["ops"] },`,
);

const SHIPPED: Record<string, Record<string, string>> = {
  pipelines: packFiles("pipelines"),
  quotes: QUOTES,
};

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !(s.id in SHIPPED)),
    { id: "pipelines", version: "0.1.0" },
    { id: "quotes", version: "1.0.0" },
  ],
  commitShipped: (id) =>
    SHIPPED[id]
      ? host.commit({
          id,
          files: SHIPPED[id],
          message: `Shipped ${id}`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

/** A trade's product: its words are its own, and so is everything its boards start from. */
const product = {
  id: "trades-proof",
  words: {
    "pipelines.title": "Jobs board",
    "pipelines.newCard": "New lead",
    "pipelines.offersQuestion": "Want our seasonal offers by text?",
  },
  setup: [
    {
      key: "pipelines:move:quoteAccepted",
      record: {
        object: "pipelines.move",
        values: {
          key: "quoteAccepted",
          name: "when they accept a quote",
          signals: { items: ["quotes.accepted"] },
          position: 1,
        },
      },
    },
    {
      key: "pipelines:source:siteVisit",
      record: { object: "pipelines.source", values: { name: "Site visit" } },
    },
    {
      key: "pipelines:source:wordOfMouth",
      record: { object: "pipelines.source", values: { name: "Word of mouth" } },
    },
    {
      key: "pipelines:board:leads",
      record: { object: "pipelines.pipeline", values: { name: "Leads", position: 1 } },
    },
    {
      key: "pipelines:board:leads:new",
      record: {
        object: "pipelines.step",
        values: {
          name: "New lead",
          pipeline: { $ref: "pipelines:board:leads" },
          position: 1,
          type: "open",
          quietDays: 3,
        },
      },
    },
    {
      key: "pipelines:board:leads:quoted",
      record: {
        object: "pipelines.step",
        values: {
          name: "Quoted",
          pipeline: { $ref: "pipelines:board:leads" },
          position: 2,
          type: "open",
        },
      },
    },
    {
      key: "pipelines:board:leads:won",
      record: {
        object: "pipelines.step",
        values: {
          name: "Job booked",
          pipeline: { $ref: "pipelines:board:leads" },
          position: 3,
          type: "won",
          movesOn: { $ref: "pipelines:move:quoteAccepted" },
        },
      },
    },
    {
      key: "pipelines:board:leads:lost",
      record: {
        object: "pipelines.step",
        values: {
          name: "No go",
          pipeline: { $ref: "pipelines:board:leads" },
          position: 4,
          type: "lost",
        },
      },
    },
    {
      key: "pipelines:template:repairs",
      record: {
        object: "pipelines.template",
        values: {
          name: "Repairs",
          position: 1,
          outline: {
            steps: [
              {
                name: "Asked",
                quietDays: 2,
                ownMatter: true,
                followUps: [
                  { after: 2880, kind: "text", words: "Hi {first name}, did you get our quote?" },
                ],
              },
            ],
            ends: [
              { name: "Booked", type: "won", move: "quoteAccepted" },
              { name: "No go", type: "lost" },
            ],
          },
        },
      },
    },
  ] satisfies SetupEntry[],
};

let admin: ActingUser;

const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
  automationHost: automationHost(env),
});

const run = <T>(name: string, input: unknown) => invokeByName(name, input, staff()) as Promise<T>;

interface Step {
  id: string;
  name: string;
  type: string;
  movesOn: string | null;
}
interface Pipeline {
  id: string;
  name: string;
  steps: Step[];
}

const board = async (): Promise<Pipeline> => {
  const all = await run<{ items: Pipeline[] }>("x.pipelines.pipelines", {});
  return all.items.find((p) => p.name === "Leads") as Pipeline;
};

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "quotes", shipped: true });
  await run("extension.install", { id: "pipelines", shipped: true });
  await refreshSchemaRegistry(db.query);
}, 180_000);

describe("a second product sets up Pipelines its own way", () => {
  it("the pack as shipped names no product's packs, boards, sources or steps", () => {
    // The one place other packs are named: what the board's card also shows where they are
    // installed (`usesIfInstalled`, ADR 1385). What moves a card, and every other line, names none.
    const reads = 'usesIfInstalled: ["bookings", "forms"],';
    const parts = Object.values(packFiles("pipelines")).join("\n").split(reads);
    expect(parts).toHaveLength(2);
    const text = parts.join("");
    for (const word of ["bookings", "memberships", "quotes.", "Free trial", "gym"]) {
      expect(text.toLowerCase()).not.toContain(word.toLowerCase());
    }
  });

  it("setup makes the product's board, sources, move and template, and nothing else", async () => {
    expect(await beginProductSetup(db, product.id, { as: "new" })).toBe("new");
    const first = await runProductSetup({ db, product, extensionHost: shippedHost });
    expect(first.results.map((r) => r.outcome)).toEqual(product.setup.map(() => "applied"));

    const made = await board();
    expect(made.steps.map((s) => [s.name, s.type])).toEqual([
      ["New lead", "open"],
      ["Quoted", "open"],
      ["Job booked", "won"],
      ["No go", "lost"],
    ]);
    const moves = await run<{ items: { id: string; name: string; signals: string[] }[] }>(
      "x.pipelines.moves",
      {},
    );
    expect(moves.items.map((m) => [m.name, m.signals])).toEqual([
      ["when they accept a quote", ["quotes.accepted"]],
    ]);
    expect(made.steps.find((s) => s.name === "Job booked")?.movesOn).toBe(moves.items[0]?.id);
    const sources = await run<{ items: { values: { name: string } }[] }>("record.list", {
      object: "pipelines.source",
    });
    expect(sources.items.map((s) => s.values.name).sort()).toEqual(["Site visit", "Word of mouth"]);
    const templates = await run<{ items: { name: string }[] }>("x.pipelines.templates", {});
    expect(templates.items.map((t) => t.name)).toEqual(["Repairs"]);
    // What can move a card is whatever the installed packs say happens: here, the quote.
    const signals = await run<{ items: { id: string; label: string }[] }>("journey.signals", {});
    expect(signals.items).toContainEqual(
      expect.objectContaining({ id: "quotes.accepted", label: "Quote accepted" }),
    );
  });

  it("a quote accepted, which only the other pack knows of, moves the person's card", async () => {
    const leads = await board();
    const added = await run<{ cardId: string; personId: string }>("x.pipelines.cardAdd", {
      person: { firstName: "Priya", lastName: unique("S"), mobile: "0400 000 456" },
      stepId: leads.steps[0]?.id,
    });
    const quote = await run<{ id: string }>("record.create", {
      object: "quotes.quote",
      values: { name: "Deck repair", person: added.personId },
    });
    // Sending the quote is not what the step waits for: the card stays.
    const sent = await withEvents(
      admin,
      "record.update",
      { object: "quotes.quote", id: quote.id, values: { state: "sent" } },
      { extensionHost: shippedHost },
    );
    await runWorkflows(() => dispatch(sent.messages));
    const still = await run<{ values: Record<string, unknown> }>("record.get", {
      object: "pipelines.card",
      id: added.cardId,
    });
    expect(still.values.step).toBe(leads.steps[0]?.id);

    const accepted = await withEvents(
      admin,
      "record.update",
      { object: "quotes.quote", id: quote.id, values: { state: "accepted" } },
      { extensionHost: shippedHost },
    );
    await runWorkflows(() => dispatch(accepted.messages));
    const card = await run<{ values: Record<string, unknown> }>("record.get", {
      object: "pipelines.card",
      id: added.cardId,
    });
    expect(card.values).toMatchObject({
      step: leads.steps.find((s) => s.name === "Job booked")?.id,
      status: "won",
      movedBy: "itself",
      movedWhy: "Quote accepted",
    });
  });

  it("what setup made is the business's to change, and setup puts nothing back", async () => {
    const leads = await board();
    const moves = await run<{ items: { id: string }[] }>("x.pipelines.moves", {});
    // The business takes the quote off the ending, renames a step, adds one and takes it out
    // again, and drops the move. A person's own removal is not held for approval.
    const extra = await run<Pipeline>("x.pipelines.pipelineSave", {
      id: leads.id,
      name: "Leads",
      steps: [
        ...leads.steps.filter((s) => s.type === "open").map((s) => ({ id: s.id, name: s.name })),
        { name: "On hold" },
      ],
      ends: leads.steps
        .filter((s) => s.type !== "open")
        .map((s) => ({ id: s.id, name: s.name, type: s.type, movesOn: s.movesOn })),
    });
    await run("x.pipelines.stepRemove", {
      stepId: extra.steps.find((s) => s.name === "On hold")?.id,
    });
    await run("x.pipelines.pipelineSave", {
      id: leads.id,
      name: "Leads",
      steps: leads.steps
        .filter((s) => s.type === "open")
        .map((s) => ({ id: s.id, name: s.name === "Quoted" ? "Quote sent" : s.name })),
      ends: leads.steps
        .filter((s) => s.type !== "open")
        .map((s) => ({ id: s.id, name: s.name, type: s.type, movesOn: null })),
    });
    await run("x.pipelines.moveRemove", { id: moves.items[0]?.id });

    const again = await runProductSetup({ db, product, extensionHost: shippedHost });
    expect(again.results.every((r) => r.outcome !== "applied")).toBe(true);
    const after = await board();
    expect(after.steps.map((s) => s.name)).toEqual([
      "New lead",
      "Quote sent",
      "Job booked",
      "No go",
    ]);
    expect(after.steps.every((s) => s.movesOn === null)).toBe(true);
    expect((await run<{ items: unknown[] }>("x.pipelines.moves", {})).items).toEqual([]);
  });
});
