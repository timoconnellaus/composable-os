// COS-62, examples 9 and 10: an installed extension whose manifest has no `label` (it is optional)
// shows as "Unnamed extension", never its id, everywhere a person reads its name: the extensions
// list, its settings, Settings → Your business, a pack permission's label and the routine mail
// kinds. One with a label shows its label, unchanged.
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName, routineKinds } from "../src/index.ts";
import type { MyPlaces } from "../src/operations/places.ts";
import { context, createUser, db } from "./helpers.ts";

const UNLABELLED = "cos62nolabel";
const LABELLED = "cos62label";

let admin: ActingUser;

/** A manifest that reaches all five places: settings, a grantable permission, routine mail. */
function manifestOf(id: string, label?: string) {
  return {
    id,
    version: "1.0.0",
    ...(label ? { label } : {}),
    settings: { window: { type: "number", label: "Booking window" } },
    grantable: [`${id}:texts`],
    grantableLabels: { [`${id}:texts`]: "send texts" },
    tools: {},
    permissions: { read: [], write: [], operations: [], modules: [] },
    routineMail: {
      reminder: {
        label: "Reminder",
        description: "A reminder",
        about: "Reminds",
        slots: {},
        messages: {},
      },
    },
  };
}

async function install(id: string, label?: string) {
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
  )
    .bind(id, JSON.stringify(manifestOf(id, label)), admin.id, now, now)
    .run();
}

/** What each of the five places calls `id`. */
async function labels(id: string): Promise<Record<string, string | undefined>> {
  const list = (await invokeByName("extension.list", {}, context(admin))) as {
    items: { id: string; label: string }[];
  };
  const settings = (await invokeByName(
    "extensionSettings.list",
    { extension: id },
    context(admin),
  )) as { items: { extension: string; label: string }[] };
  const places = (await invokeByName("places.mine", {}, context(admin))) as MyPlaces;
  const grants = (
    (await invokeByName("user.grantablePermissions", {}, context(admin))) as {
      items: { from: string; label: string }[];
    }
  ).items;
  const kinds = await routineKinds(db.query);
  return {
    list: list.items.find((e) => e.id === id)?.label,
    settings: settings.items.find((e) => e.extension === id)?.label,
    places: places.settings.flatMap((p) => p.entries).find((e) => e.ref === id)?.label,
    permission: grants.find((g) => g.from === id)?.label,
    routineMail: kinds.find((k) => k.extensionId === id)?.extensionLabel,
  };
}

beforeAll(async () => {
  admin = await createUser("admin");
  await install(UNLABELLED);
  await install(LABELLED, "Texts");
});

describe("an extension's name as people read it (COS-62)", () => {
  it("is 'Unnamed extension' in all five places when the manifest has no label", async () => {
    expect(await labels(UNLABELLED)).toEqual({
      list: "Unnamed extension",
      settings: "Unnamed extension",
      places: "Unnamed extension",
      permission: "Unnamed extension: send texts",
      routineMail: "Unnamed extension",
    });
  });

  it("is its label in all five places when it has one", async () => {
    expect(await labels(LABELLED)).toEqual({
      list: "Texts",
      settings: "Texts",
      places: "Texts",
      permission: "Texts: send texts",
      routineMail: "Texts",
    });
  });
});
