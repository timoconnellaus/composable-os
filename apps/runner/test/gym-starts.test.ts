// The two ways a gym can start (stage 191, ADR 2513), in the real host with the real Bookings pack:
//   - each sets what its line on the setup screen says, over what every new gym starts with;
//   - what it sets is the gym's to change, and setting up again neither sets it back nor makes
//     the class type twice;
//   - a gym already running is given nothing.
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  PRODUCT_VAR,
  refreshSchemaRegistry,
  setDeployedProduct,
} from "@composable-os/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { rawSql } from "./database.ts";
import { createAdmin, db, host } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const FILES = packFiles("bookings");
const gymHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => s.id !== "bookings"),
    { id: "bookings", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    id === "bookings"
      ? host.commit({
          id,
          files: FILES,
          message: "Shipped bookings 0.1.0",
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

let admin: ActingUser;
const run = <T>(name: string, input: unknown) =>
  invokeByName(name, input, {
    actor: "human",
    user: admin,
    origin: { surface: "ui" },
    db,
    extensionHost: gymHost,
  } satisfies InvocationContext) as Promise<T>;

const open = (status: "pending" | "in_progress") =>
  rawSql.run("UPDATE core_setup SET status = ?, data = '{}' WHERE id = 1", status);
const finish = (start: string) => run("setup.finish", { outcome: "completed", start });
const settings = async () =>
  (
    await run<{ items: { extension: string; values: Record<string, unknown> }[] }>(
      "extensionSettings.list",
      { extension: "bookings" },
    )
  ).items[0]?.values ?? {};
const openGyms = async () =>
  (
    await run<{ items: { id: string }[] }>("record.list", {
      object: "bookings.classtype",
      filter: { field: "name", op: "eq", value: "Open gym" },
    })
  ).items;

beforeAll(async () => {
  admin = await createAdmin();
  await setDeployedProduct({ [PRODUCT_VAR]: "gym" });
  await run("extension.install", { id: "bookings", shipped: true });
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { orgName: "Kestrel Lane Gym", timezone: "Australia/Sydney" });
}, 300_000);
afterAll(() => setDeployedProduct(null));

describe("the way a gym starts", () => {
  it("Classes: booking 7 days before, ten waiting, free to cancel until 4 hours before", async () => {
    await open("pending");
    await finish("classes");
    expect(await settings()).toMatchObject({ opensDays: 7, waitlistMost: 10, lateMinutes: 240 });
    expect(await openGyms()).toEqual([]);
  });

  it("Open gym: free to cancel until an hour before, and a class type to put on the timetable", async () => {
    await open("pending");
    await finish("openGym");
    expect(await settings()).toMatchObject({ opensDays: 7, waitlistMost: 10, lateMinutes: 60 });
    expect(await openGyms()).toHaveLength(1);
    // A first setup that failed after this and is finished again makes no second one.
    await open("pending");
    await finish("openGym");
    expect(await openGyms()).toHaveLength(1);
  });

  it("a gym that changed a value and opens setup again keeps its own", async () => {
    await run("extensionSettings.update", { extension: "bookings", values: { lateMinutes: 90 } });
    await open("in_progress");
    await finish("classes");
    expect(await settings()).toMatchObject({ lateMinutes: 90 });
  });
});
