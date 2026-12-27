// Stage 103 (ADR 1370 as amended 2026-12-22): what a gym's Pipelines start from is the gym
// product's setup, not the pack. The gym's own entries (`products/gym/setup.ts`) run in the real
// host beside Bookings and Memberships:
//   - they make the gym's eight moves, five pipelines to start from and six sources;
//   - every signal a move names is one an installed pack declares, so none waits for nothing;
//   - a pipeline made from the Enquiries outline waits for a trial booking where the gym's did.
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
import { setup } from "../../../products/gym/setup.ts";
import { automationHost } from "../src/automations/host.ts";
import { createAdmin, db, host } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const PACKS = ["bookings", "memberships", "forms", "pipelines"] as const;
const FILES: Record<string, Record<string, string>> = Object.fromEntries(
  PACKS.map((id) => [id, packFiles(id)]),
);

const gymHost: ExtensionHost = {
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

/** The gym's Pipelines entries, as the gym product ships them. */
const product = {
  id: "gym-pipelines-proof",
  setup: setup.filter((e) => e.key.startsWith("pipelines:")),
};

let admin: ActingUser;
const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  extensionHost: gymHost,
  automationHost: automationHost(env),
});
const run = <T>(name: string, input: unknown) => invokeByName(name, input, staff()) as Promise<T>;

beforeAll(async () => {
  admin = await createAdmin();
  for (const id of PACKS) await run("extension.install", { id, shipped: true });
  await refreshSchemaRegistry(db.query);
}, 300_000);

describe("the gym's Pipelines start from the gym product's setup", () => {
  it("makes the gym's moves, pipelines to start from and sources", async () => {
    expect(await beginProductSetup(db, product.id, { as: "new" })).toBe("new");
    const first = await runProductSetup({ db, product, extensionHost: gymHost });
    expect(first.results.filter((r) => r.outcome !== "applied")).toEqual([]);

    const moves = await run<{ items: { name: string; signals: string[] }[] }>(
      "x.pipelines.moves",
      {},
    );
    expect(moves.items.map((m) => m.name)).toEqual([
      "when they book a free trial class",
      "when they come to their trial class",
      "when they book any class",
      "when they book an appointment",
      "when they start a membership or buy a pass",
      "when their membership ends",
      "when they send an enquiry or a first message",
      "when they start a membership",
    ]);
    // Every signal a move waits for is declared by a pack the gym has.
    const declared = new Set(
      (await run<{ items: { id: string }[] }>("journey.signals", {})).items.map((s) => s.id),
    );
    for (const move of moves.items) {
      expect(move.signals.length).toBeGreaterThan(0);
      for (const signal of move.signals) expect(declared.has(signal), signal).toBe(true);
    }
    const templates = await run<{
      items: { name: string; steps: { name: string; move?: string }[] }[];
    }>("x.pipelines.templates", {});
    expect(templates.items.map((t) => t.name)).toEqual([
      "Enquiries",
      "Online coaching",
      "Win back",
      "Member check-in",
      "First weeks",
    ]);
    expect(templates.items[0]?.steps.map((s) => [s.name, s.move ?? null])).toEqual([
      ["New", "getInTouch"],
      ["Contacted", null],
      ["Trial booked", "trialBooked"],
      ["Came to trial", "trialAttended"],
    ]);
    const sources = await run<{ items: { name: string }[] }>("x.pipelines.sources", {});
    expect(sources.items.map((s) => s.name)).toEqual([
      "Website form",
      "Free trial booking",
      "Walk-in",
      "Phone call",
      "Instagram message",
      "Referral",
    ]);
  });

  it("a gym that changed them keeps its changes when setup runs again", async () => {
    const sources = await run<{ items: { id: string; name: string }[] }>("x.pipelines.sources", {});
    const walkIn = sources.items.find((s) => s.name === "Walk-in");
    await run("record.update", {
      object: "pipelines.source",
      id: walkIn?.id,
      values: { name: "Front desk" },
    });
    const again = await runProductSetup({ db, product, extensionHost: gymHost });
    expect(again.results.some((r) => r.outcome === "applied")).toBe(false);
    const after = await run<{ items: { name: string }[] }>("x.pipelines.sources", {});
    expect(after.items.map((s) => s.name)).toContain("Front desk");
    expect(after.items.map((s) => s.name)).not.toContain("Walk-in");
  });
});
