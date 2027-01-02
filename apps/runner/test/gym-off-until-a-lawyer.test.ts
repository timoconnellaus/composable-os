// What a new gym never starts with (stage 191, issue #1200): each thing the gym's build waits on a
// lawyer for is off, whichever way the gym starts, and the setting that turns it on says to ask one.
// A release that turns one on for a new gym, or drops its warning, fails here.
import {
  type ActingUser,
  beginProductSetup,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  PRODUCT_VAR,
  refreshSchemaRegistry,
  runProductSetup,
  setDeployedProduct,
} from "@composable-os/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setup } from "../../../products/gym/setup.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, host } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const PACKS = ["bookings", "memberships", "programs", "community"] as const;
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

let admin: ActingUser;
const run = <T>(name: string, input: unknown = {}) =>
  invokeByName(name, input, {
    actor: "human",
    user: admin,
    origin: { surface: "ui" },
    db,
    extensionHost: gymHost,
  } satisfies InvocationContext) as Promise<T>;

interface PackSettings {
  settings: Record<string, { label: string; description?: string; default?: unknown }>;
  values: Record<string, unknown>;
}
/** What a pack's setting is for this gym, and what its own line says. */
async function packSetting(extension: string, key: string) {
  const list = await run<{ items: (PackSettings & { extension: string })[] }>(
    "extensionSettings.list",
    { extension },
  );
  const item = list.items.find((i) => i.extension === extension);
  const setting = item?.settings[key];
  if (!item || !setting) throw new Error(`${extension} has no setting "${key}"`);
  return { value: item.values[key] ?? setting.default ?? null, says: setting.description ?? "" };
}

beforeAll(async () => {
  admin = await createAdmin();
  await setDeployedProduct({ [PRODUCT_VAR]: "gym" });
  for (const id of PACKS) await run("extension.install", { id, shipped: true });
  await refreshSchemaRegistry(db.query);
  // The gym's own setup, but for the packs this test leaves out, which are skipped.
  expect(await beginProductSetup(db, "gym", { as: "new" })).toBe("new");
  const first = await runProductSetup({
    db,
    product: { id: "gym", setup },
    extensionHost: gymHost,
  });
  expect(first.results.filter((r) => r.outcome === "failed")).toEqual([]);
  await run("settings.update", { orgName: "Kestrel Lane Gym", timezone: "Australia/Sydney" });
}, 300_000);
afterAll(() => setDeployedProduct(null));

describe.each(["classes", "openGym"])("a new gym that starts with %s", (start) => {
  beforeAll(async () => {
    await rawSql.run("UPDATE core_setup SET status = 'pending', data = '{}' WHERE id = 1");
    await run("setup.finish", { outcome: "completed", start });
  });

  it.each([
    ["memberships", "leavingOn", false, "leaving fees, contract lengths and notice"],
    ["bookings", "lateFee", null, "late cancel fees"],
    ["bookings", "noShowFee", null, "no-show fees"],
    ["programs", "bodyScans", false, "body scans"],
    ["community", "on", false, "posts, under 16s among them"],
    ["community", "chats", false, "chats, under 16s among them"],
    ["community", "childrenPhotos", false, "photos in children's chats"],
  ])("%s %s is off and its line says to ask a lawyer", async (pack, key, off, _what) => {
    const { value, says } = await packSetting(pack, key);
    expect(value).toBe(off);
    expect(says).toMatch(/lawyer/);
  });

  it("nobody signs for a child, and no location has words of its own to sign", async () => {
    expect(await run("ages.settings")).toMatchObject({ parentSigns: false });
    expect(await run("care.settings")).toMatchObject({ places: false });
  });

  it("no health answer holds anybody", async () => {
    expect(await run("health.settings.get")).toMatchObject({ on: false });
  });

  it("there are no set fees for a broken rule, and payments stop while someone is suspended", async () => {
    expect(await run("warning.settings.get")).toMatchObject({ fees: [], payments: "stop" });
  });

  it("no fee is added to a payment that failed", async () => {
    expect(await run("owing.settings.get")).toMatchObject({ failedFee: null });
  });

  it("children's accounts share no photos", async () => {
    const settings = await run<{ childrenMayShare: boolean; warning: string }>(
      "photo.settings.get",
    );
    expect(settings.childrenMayShare).toBe(false);
    expect(settings.warning).toMatch(/lawyer/);
  });

  it("nobody who has joined has their price raised", async () => {
    expect(await run("notice.settings.get")).toMatchObject({ riseOn: false });
  });
});
