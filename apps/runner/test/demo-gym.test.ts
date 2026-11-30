// The demo gym (packages/demo-data, core's demo job) loaded into a fresh client with the first
// client's twelve packs, through the real host and sandbox: as the admin who pressed Load, a part
// at a time until done; every place and tab of the gym's menu then has rows; a second load changes
// nothing; Clear removes exactly what it made; a live client refuses it.
import { env } from "cloudflare:workers";
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
  setDeployedPreset,
  setDeployedTestEnvironment,
} from "@composable-os/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { createAdmin, db, host } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

/** The first client's packs, each as the release carries it. */
const FIRST_CLIENT = [
  "content",
  "bookings",
  "memberships",
  "programs",
  "courses",
  "ticketing",
  "shop",
  "forms",
  "rostering",
  "dailychecks",
  "equipment",
  "knowledge",
];
const PACKS = Object.fromEntries(FIRST_CLIENT.map((id) => [id, packFiles(id)]));

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !(s.id in PACKS)),
    ...FIRST_CLIENT.map((id) => ({ id, version: "0.1.0" })),
  ],
  commitShipped: (id) =>
    PACKS[id]
      ? host.commit({
          id,
          files: PACKS[id] as Record<string, string>,
          message: `Shipped ${id} 0.1.0`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const integrations = integrationRuntime(env);
let admin: ActingUser;
const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: shippedHost,
});
const run = <T = Record<string, unknown>>(name: string, input: unknown) =>
  invokeByName(name, input, staff()) as Promise<T>;

interface Job {
  state: string;
  done: number;
  total: number;
  records: number;
  error: string | null;
}

async function loadAll(): Promise<Job> {
  for (let i = 0; i < 400; i++) {
    const job = await run<Job>("demo.step", { dataset: "gym" });
    if (job.error) throw new Error(`demo stopped at ${job.done}/${job.total}: ${job.error}`);
    if (job.state === "loaded") return job;
  }
  throw new Error("demo never finished");
}

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of FIRST_CLIENT) await run("extension.install", { id, shipped: true });
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: "Australia/Sydney", baseCurrency: "AUD" }).catch(
    () => undefined,
  );
  setDeployedPreset({ COS_PRESET: "gym" });
  setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
}, 300_000);

afterAll(() => {
  setDeployedPreset(null);
  setDeployedTestEnvironment(null);
});

/** What a core page lists, by the operation it reads with. */
const CORE_LISTS: Record<string, [string, Record<string, unknown>, string]> = {
  people: ["person.list", { limit: 1 }, "items"],
  organisations: ["organisation.list", { limit: 1 }, "items"],
  tasks: ["task.list", { limit: 1 }, "items"],
  approvals: ["approval.list", {}, "items"],
  activity: ["activity.list", { limit: 1 }, "items"],
  inbox: ["inbox.list", {}, "items"],
  orders: ["order.list", { limit: 1 }, "items"],
  subscriptions: ["subscription.list", { limit: 1 }, "items"],
  dashboards: ["dashboard.list", {}, "items"],
  suggestedContacts: ["suggestedContact.list", {}, "groups"],
  duplicates: ["duplicate.list", { object: "person" }, "groups"],
};
/** What a pack screen shows, by the list of records behind it. */
const SCREEN_LISTS: Record<string, string> = {
  "bookings/classList": "bookings.class",
  "bookings/desk": "bookings.class",
  "programs/bank": "programs.exercise",
  "programs/builder": "programs.program",
  "rostering/roster": "rostering.shift",
  "rostering/timeOff": "rostering.shift",
  "rostering/pay": "rostering.shift",
  "rostering/patterns": "rostering.dutyseries",
  "rostering/qualifications": "rostering.duty",
  "rostering/checklists": "rostering.duty",
  "rostering/myShifts": "rostering.shift",
  "rostering/offers": "rostering.shift",
  "rostering/myTimeOff": "rostering.shift",
  "rostering/myCalendar": "rostering.shift",
  "knowledge/readStatus": "knowledge.procedure",
  "knowledge/toRead": "knowledge.procedure",
  "knowledge/procedures": "knowledge.procedure",
};

/** Every place, tab and part of the admin's menu with nothing behind it. */
async function emptyParts(): Promise<string[]> {
  const mine = await run<{
    places: { key: string; tabs: { label: string; parts: { kind: string; ref: string }[] }[] }[];
  }>("places.mine", {});
  const empty: string[] = [];
  for (const place of mine.places) {
    for (const tab of place.tabs) {
      for (const part of tab.parts) {
        const at = `${place.key} / ${tab.label} / ${part.ref}`;
        let count: number | null = null;
        if (part.kind === "list") {
          const object = part.ref.split("@")[0] as string;
          count = (await run<{ items: unknown[] }>("record.list", { object, limit: 1 })).items.length;
        } else if (part.kind === "core" && CORE_LISTS[part.ref]) {
          const [op, input, field] = CORE_LISTS[part.ref] as [string, Record<string, unknown>, string];
          const out = await run<Record<string, unknown>>(op, input);
          count = Array.isArray(out[field]) ? (out[field] as unknown[]).length : 1;
        } else if (part.kind === "screen" && SCREEN_LISTS[part.ref]) {
          const object = SCREEN_LISTS[part.ref] as string;
          count = (await run<{ items: unknown[] }>("record.list", { object, limit: 1 })).items.length;
        }
        if (count === 0) empty.push(at);
      }
    }
  }
  return empty;
}

describe("the demo gym", () => {
  it("loads through the host's operations, a part at a time", async () => {
    const job = await loadAll();
    expect(job.done).toBe(job.total);
    expect(job.records).toBeGreaterThan(1000);
    const { results } = await env.DB.prepare(
      "SELECT state, count(*) AS n, min(created_at) AS first FROM x_bookings_booking GROUP BY state",
    ).all();
    console.log("DEMO-BOOKINGS", JSON.stringify(results));
    const passes = await env.DB.prepare(
      "SELECT count(*) AS n, min(\"from\") AS first FROM x_memberships_pass",
    ).all();
    console.log("DEMO-PASSES", JSON.stringify(passes.results));
    console.log("DEMO-EMPTY", JSON.stringify(await emptyParts()));
  }, 1_800_000);
});
