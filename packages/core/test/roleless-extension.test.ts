// An extension installed before roles (ADR 1080, spec 86 acceptance 1): its stored manifest names
// no object's role. The host still loads it, and draws its objects as set-up lists (role `setup`,
// in settings); a fresh install of the same manifest is refused until each object says what it is.
import { env } from "cloudflare:workers";
import { type ExtensionManifest, manifestSchema } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke, refreshSchemaRegistry } from "../src/index.ts";
import { check, extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db } from "./helpers.ts";

const id = extId("old");

/** As it was written before roles: no `role` on its object. */
const ROLELESS: ExtensionManifest = manifestSchema.parse({
  id,
  version: "1.0.0",
  contractVersion: 1,
  objects: {
    kit: {
      label: "Kit",
      plural: "Kits",
      titleField: "name",
      fields: { name: { type: "text", label: "Name", required: true } },
    },
  },
});

let admin: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
});

describe("an extension stored without roles", () => {
  it("is refused as a fresh install: each object must say what it is", async () => {
    const { issues } = await check(ROLELESS);
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: expect.stringContaining("objects.kit.role") }),
      ]),
    );
  });

  it("loads once installed, and its objects are drawn as set-up lists", async () => {
    expect(ROLELESS.objects.kit?.role).toBeUndefined();
    // Installed as it was before roles: its tables, and its manifest stored with no role.
    const kit = ROLELESS.objects.kit;
    if (!kit) throw new Error("no kit");
    await reconcile({ ...ROLELESS, objects: { kit: { ...kit, role: "setup" } } });
    const now = new Date().toISOString();
    await env.DB.prepare("DELETE FROM core_extensions WHERE id = ?").bind(id).run();
    await env.DB.prepare(
      `INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at)
       VALUES (?, 'runtime', 'active', '1.0.0', 'test', ?, ?, ?, ?)`,
    )
      .bind(id, JSON.stringify(ROLELESS), admin.id, now, now)
      .run();
    await refreshSchemaRegistry(db.query);

    const info = await invoke("schema.objects", { object: `${id}.kit` }, context(admin));
    expect(info.objects[0]).toMatchObject({
      name: `${id}.kit`,
      role: "setup",
      navigation: "settings",
    });
    // Its records are read and written as before.
    const made = await invoke(
      "record.create",
      { object: `${id}.kit`, values: { name: "Kettlebells" } },
      context(admin),
    );
    const page = await invoke("record.list", { object: `${id}.kit`, limit: 10 }, context(admin));
    expect(page.items.map((r) => r.id)).toContain(made.id);
  });
});
