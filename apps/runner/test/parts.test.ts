// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the fixtures are extension source text.
// Declared parts (stage 78 step 5, ADR 1130): a pack's part that needs another pack installs off
// without it and turns on when that pack is installed (its fields, tool, view and permission go
// live); disabling that pack hides the part and keeps its data, enabling it shows them again; a
// pack installed after the one it needs has the part at once; a switchable part is on only while
// the product turns it on. Real Postgres and Worker Loader, through extension.install, extension.disable
// and extension.enable.
import type { ActingUser, ExtensionHost } from "@composable-os/core";
import { invokeByName } from "@composable-os/core";
import { jsonColumn, tableColumns } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import { db, rawSql } from "./database.ts";
import { call, context, createAdmin, extensionRow, host, install, refusal } from "./helpers.ts";

/** The pack the part needs (as Programs is for Courses' session lessons). */
const baseFiles = (id: string): Record<string, string> => ({
  "index.ts": `import { defineExtension } from "@composable-os/sdk";

export default defineExtension({
  id: "${id}",
  version: "1.0.0",
  contractVersion: 1,
  label: "Visits",
  objects: {
    visit: {
      label: "Visit",
      plural: "Visits",
      titleField: "name",
      fields: { name: { type: "text", label: "Name" } },
    },
  },
});
`,
});

/** A pack with a part that needs `base`: fields on its own object and on base's, a tool, a view. */
const userFiles = (id: string, base: string): Record<string, string> => ({
  "index.ts": `import { defineExtension, defineTool, z } from "@composable-os/sdk";

export default defineExtension({
  id: "${id}",
  version: "1.0.0",
  contractVersion: 1,
  label: "Notes",
  permissions: { read: [], write: [], operations: ["record.list"], modules: ["ops"] },
  objects: {
    note: {
      label: "Note",
      plural: "Notes",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        at: { type: "text", label: "Where" },
      },
    },
  },
  parts: {
    visits: {
      label: "Notes about visits",
      description: "A note names the visit it is about.",
      needs: ["${base}"],
      fields: {
        note: { mood: { type: "text", label: "Mood" } },
        "${base}.visit": { thanked: { type: "boolean", label: "Thanked" } },
      },
      permissions: { read: ["${base}.visit"] },
      views: { moods: { label: "Moods", object: "${id}.note", columns: ["name", "mood"] } },
      tools: {
        countVisits: defineTool({
          description: "Counts the visits there are, for a note about one.",
          input: z.object({}),
          output: z.object({ count: z.number() }),
          risk: "read",
          async handler(_input, ctx) {
            const list = (await ctx.ops.call("record.list", { object: "${base}.visit" })) as {
              items: unknown[];
            };
            return { count: list.items.length };
          },
        }),
      },
    },
  },
});
`,
});

let admin: ActingUser;

beforeAll(async () => {
  admin = await createAdmin();
});

async function live(id: string) {
  const row = await extensionRow(id);
  const manifest = jsonColumn(row.manifest) as {
    tools: Record<string, unknown>;
    views: Record<string, unknown>;
    objects: Record<string, { fields: Record<string, unknown> }>;
    permissions: { read: string[] };
  };
  return { row, manifest, partsOn: jsonColumn(row.parts_on) as string[] };
}

async function noteValues(object: string, id: string): Promise<Record<string, unknown>> {
  return (await call<{ values: Record<string, unknown> }>(admin, "record.get", { object, id }))
    .values;
}

async function column(table: string, id: string, name: string): Promise<unknown> {
  const columns = await tableColumns(db, table);
  const found = columns.find((c) => c === name || c.endsWith(name));
  if (!found) return undefined;
  const row = await rawSql.first<{ v: unknown }>(
    `SELECT "${found}" AS v FROM ${table} WHERE id = ?`,
    id,
  );
  return row?.v;
}

describe("a part that needs another pack (stage 78 step 5)", () => {
  const BASE = "ptbase";
  const USER = "ptuser";
  let note = "";

  it("installs off without the pack it needs: no field, tool, view or permission of it", async () => {
    await install(admin, USER, userFiles(USER, BASE));
    const { row, manifest, partsOn } = await live(USER);
    expect(partsOn).toEqual([]);
    expect(jsonColumn(row.declared ?? "{}").parts.visits.needs).toEqual([BASE]);
    expect(manifest.tools).toEqual({});
    expect(manifest.views).toEqual({});
    expect(manifest.permissions.read).toEqual([]);
    expect(manifest.objects.note?.fields).not.toHaveProperty("mood");
    const { code } = await refusal(call(admin, `x.${USER}.countVisits`, {}));
    expect(code).toBe("unknown_operation");
    const created = await call<{ id: string }>(admin, "record.create", {
      object: `${USER}.note`,
      values: { name: "First" },
    });
    note = created.id;
    expect(
      (
        await refusal(
          call(admin, "record.update", { object: `${USER}.note`, id: note, values: { mood: "x" } }),
        )
      ).message,
    ).toContain('Unknown field "mood"');
  });

  it("turns on when that pack is installed: re-checked and reconciled with it", async () => {
    const result = await install(admin, BASE, baseFiles(BASE));
    expect(result.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "create_object", object: `${BASE}.visit` }),
      ]),
    );
    const { manifest, partsOn } = await live(USER);
    expect(partsOn).toEqual(["visits"]);
    expect(Object.keys(manifest.tools)).toEqual(["countVisits"]);
    // A form shows them in the order the pack wrote them, which the part turning on keeps.
    expect(Object.keys(manifest.objects.note?.fields ?? {})).toEqual(["name", "at", "mood"]);
    expect(Object.keys(manifest.views)).toEqual(["moods"]);
    expect(manifest.permissions.read).toEqual([`${BASE}.visit`]);
    await call(admin, "record.update", {
      object: `${USER}.note`,
      id: note,
      values: { mood: "glad" },
    });
    expect((await noteValues(`${USER}.note`, note)).mood).toBe("glad");
    // The part's field on the other pack's object, and its permission to read it.
    const visit = await call<{ id: string }>(admin, "record.create", {
      object: `${BASE}.visit`,
      values: { name: "Morning", [`${USER}.thanked`]: true },
    });
    expect((await noteValues(`${BASE}.visit`, visit.id))[`${USER}.thanked`]).toBe(true);
    expect(await call(admin, `x.${USER}.countVisits`, {})).toEqual({ count: 1 });
  });

  it("is hidden while the pack it needs is disabled, its data kept, and shown again when enabled", async () => {
    await call(admin, "extension.disable", { id: BASE });
    const off = await live(USER);
    expect(off.partsOn).toEqual([]);
    expect(off.manifest.tools).toEqual({});
    expect(off.manifest.views).toEqual({});
    expect(await noteValues(`${USER}.note`, note)).not.toHaveProperty("mood");
    expect((await refusal(call(admin, `x.${USER}.countVisits`, {}))).code).toBe(
      "unknown_operation",
    );
    // The data is still there.
    expect(await column(`x_${USER}_note`, note, "mood")).toBe("glad");
    const summary = await call<{ hidden: { object: string; field: string | null }[] }>(
      admin,
      "extension.get",
      { id: USER },
    );
    expect(summary.hidden).toEqual(
      expect.arrayContaining([expect.objectContaining({ object: `${USER}.note`, field: "mood" })]),
    );
    // A part's field is never dropped as a removed one is.
    const dropped = await call<{ changes: unknown[] }>(admin, "extension.dropHidden", {
      id: USER,
    });
    expect(dropped.changes).toEqual([]);

    await call(admin, "extension.enable", { id: BASE });
    const on = await live(USER);
    expect(on.partsOn).toEqual(["visits"]);
    expect((await noteValues(`${USER}.note`, note)).mood).toBe("glad");
    expect(await call(admin, `x.${USER}.countVisits`, {})).toEqual({ count: 1 });
    const parts = await call<{ parts: unknown[] }>(admin, "extension.get", { id: USER });
    expect(parts.parts).toEqual([
      { name: "visits", label: "Notes about visits", needs: [BASE], switchable: false, on: true },
    ]);
  });

  it("refuses installing the pack it needs when the part it turns on fails its check", async () => {
    const files = userFiles("ptuserbad", "ptbasebad");
    const bad = {
      "index.ts": (files["index.ts"] as string).replace(
        '"ptbasebad.visit": { thanked',
        '"ptbasebad.vist": { thanked',
      ),
    };
    await install(admin, "ptuserbad", bad);
    const refused = await refusal(install(admin, "ptbasebad", baseFiles("ptbasebad")));
    expect(refused.message).toContain("ptuserbad's part visits turns on with ptbasebad");
    expect(refused.message).toContain("ptbasebad.vist");
    // Nothing of the refused install was made.
    expect(await rawSql.first("SELECT id FROM core_extensions WHERE id = 'ptbasebad'")).toBeNull();
    expect((await live("ptuserbad")).partsOn).toEqual([]);
  });

  it("is on at once when installed after the pack it needs", async () => {
    await install(admin, "ptbasetwo", baseFiles("ptbasetwo"));
    await install(admin, "ptusertwo", userFiles("ptusertwo", "ptbasetwo"));
    const { manifest, partsOn } = await live("ptusertwo");
    expect(partsOn).toEqual(["visits"]);
    expect(Object.keys(manifest.tools)).toEqual(["countVisits"]);
  });
});

/** A pack with a part the product switches: a tool and a field. */
const SWITCHED = "ptswitch";
const switchedFiles: Record<string, string> = {
  "index.ts": `import { defineExtension, defineTool, z } from "@composable-os/sdk";

export default defineExtension({
  id: "${SWITCHED}",
  version: "1.0.0",
  contractVersion: 1,
  label: "Lists",
  objects: {
    item: {
      label: "Item",
      plural: "Items",
      titleField: "name",
      fields: { name: { type: "text", label: "Name" } },
    },
  },
  parts: {
    waitlist: {
      label: "Waiting lists",
      description: "An item may have people waiting for it.",
      switchable: true,
      fields: { item: { waiting: { type: "number", label: "Waiting" } } },
      tools: {
        joinWaitlist: defineTool({
          description: "Adds one to the people waiting for an item.",
          input: z.object({}),
          output: z.object({ ok: z.boolean() }),
          risk: "read",
          async handler() {
            return { ok: true };
          },
        }),
      },
    },
  },
});
`,
};

describe("a switchable part (stage 78 step 5)", () => {
  /** The host as a deployment whose product lists `features` for the pack. */
  function productHost(features: readonly string[]): ExtensionHost {
    return new Proxy(host, {
      get(target, key, receiver) {
        if (key === "shipped") {
          return async () => [{ id: SWITCHED, version: "1.0.0", features }];
        }
        if (key === "commitShipped") {
          return async (id: string) =>
            target.commit({
              id,
              files: switchedFiles,
              message: `Shipped ${id}`,
              author: { name: "Release", email: "release@example.com" },
            });
        }
        const value = Reflect.get(target, key, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  }
  const installAs = (features: readonly string[]) =>
    invokeByName(
      "extension.install",
      { id: SWITCHED, shipped: true },
      context(admin, { extensionHost: productHost(features) }),
    );

  it("is off unless the product turns it on, and keeps its data while off", async () => {
    await installAs([]);
    expect((await live(SWITCHED)).partsOn).toEqual([]);
    expect((await live(SWITCHED)).manifest.tools).toEqual({});

    await installAs(["waitlist"]);
    const on = await live(SWITCHED);
    expect(on.partsOn).toEqual(["waitlist"]);
    expect(jsonColumn(on.row.features)).toEqual(["waitlist"]);
    expect(await call(admin, `x.${SWITCHED}.joinWaitlist`, {})).toEqual({ ok: true });
    const item = await call<{ id: string }>(admin, "record.create", {
      object: `${SWITCHED}.item`,
      values: { name: "Class", waiting: 3 },
    });

    await installAs([]);
    expect((await live(SWITCHED)).partsOn).toEqual([]);
    expect(await noteValues(`${SWITCHED}.item`, item.id)).not.toHaveProperty("waiting");
    expect((await refusal(call(admin, `x.${SWITCHED}.joinWaitlist`, {}))).code).toBe(
      "unknown_operation",
    );

    await installAs(["waitlist"]);
    expect((await noteValues(`${SWITCHED}.item`, item.id)).waiting).toBe(3);
  });
});
