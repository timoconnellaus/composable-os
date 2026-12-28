// What a plan can be limited to (stage 151): the plan editor's own request for the class types and
// the one-to-one services, run on the shipped Bookings pack, so a field one of them doesn't have
// fails here and not as a choice left out of the editor.
import { toManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import {
  PLAN_CHOICE_NAME,
  type PlanChoiceOf,
  planChoicesRequest,
} from "../../../packs/memberships/client/plan-choices.ts";
import { type ActingUser, invoke } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";
import { releasePackExtensions } from "./release-packs.ts";

let admin: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
  const bookings = releasePackExtensions.map((e) => toManifest(e)).find((m) => m.id === "bookings");
  if (!bookings) throw new Error("no bookings pack");
  await reconcile(bookings);
  const now = new Date().toISOString();
  await rawSql.run("DELETE FROM core_extensions WHERE id = ?", bookings.id);
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', ?, 'test', ?, ?, ?, ?)",
    bookings.id,
    bookings.version,
    JSON.stringify(bookings),
    admin.id,
    now,
    now,
  );
});

describe("what a plan can be limited to", () => {
  it.each<[PlanChoiceOf, string, Record<string, unknown>]>([
    ["bookings.classtype", "name", {}],
    ["bookings.service", "title", { length: 60 }],
  ])("lists %s by its %s, in order", async (object, field, values) => {
    for (const name of ["Zebra", "Alpha"]) {
      await invoke(
        "record.create",
        { object, values: { ...values, [field]: name } },
        context(admin),
      );
    }
    const { items } = await invoke("record.list", planChoicesRequest(object), context(admin));
    const names = items.map((r: { values: Record<string, unknown> }) => {
      return r.values[PLAN_CHOICE_NAME[object]];
    });
    expect(names).toEqual(["Alpha", "Zebra"]);
  });
});
