// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the fixtures are extension source text.
// Stage 87 step 3 (ADR 1090 Parts A, B, F, G and H): extensions through the builder. The builder
// writes a business's own extension in its working copy (records, fields, relations to core
// records and another extension's, views, record panels, dashboards, tools and automations, with
// their tests), checks it, and records ONE `extension` change with build.extension, installed on
// the preview copy at once and on live only at Publish, with extension.apply never queued (the
// same call from the Assistant or MCP still waits for a person). A standard pack's id is refused
// and the builder has no eject. A check that fails is recorded as needing a fix, with its issues,
// and Publish stays disabled until a later commit passes. A field removed in a later change is
// hidden on publish, never dropped, and going back reinstalls the earlier commit with its data.
import { env } from "cloudflare:workers";
import {
  type ActingUser,
  type BuildPreview,
  builderCall,
  coreRegistry,
  invokeByName,
  PERMISSIONS,
  PendingApprovalError,
  previewTicketKey,
  signPreviewTicket,
} from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { previewCopyOf } from "@composable-os/db/client-draft";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { extensionHost } from "../src/index.ts";
import { context, createAdmin, db, install, refusal, source, unique } from "./helpers.ts";

const copy = previewCopyOf(env);
if (!copy) throw new Error("the runner's tests bind DRAFT_DB");
const draftEnv = copy.environment<Env>();
const copyDb = draftEnv.DB;

const port: BuildPreview = {
  origin: null,
  async fill() {
    const filled = await copy.fill();
    return { filledAt: filled.filledAt, bookmark: null, heldMs: 0, method: filled.method };
  },
  discard: () => copy.discard(),
  restore: async () => false,
  database: () => copyDb,
  invoke: (operation, input, as) =>
    invokeByName(operation, input, {
      ...context(as.user),
      actor: as.actor,
      origin: as.origin,
      db: createCrmDb(copyDb),
      extensionHost: extensionHost(draftEnv),
    }),
  async ticket(viewer, subject) {
    return signPreviewTicket(await previewTicketKey("a-secret-for-the-tests"), {
      client: "",
      viewer,
      subject,
      now: Date.now(),
    });
  },
};

let owner: ActingUser;
let clients: string;

const person = (user = owner) => context(user, { buildPreview: port });
const builder = (user = owner) =>
  context(user, {
    actor: "assistant",
    origin: { surface: "build", sessionId: "build" },
    buildPreview: port,
  });
const asBuilder = <T = Record<string, unknown>>(name: string, input: unknown) =>
  invokeByName(name, input, builder()) as Promise<T>;
const asPerson = <T = Record<string, unknown>>(name: string, input: unknown) =>
  invokeByName(name, input, person()) as Promise<T>;

interface Built {
  status: string;
  change: { id: string; words: string; state: string; label: string; live: string[] };
  issues?: { stage: string; path: string; message: string }[];
  checks: { state: string; issues: { message: string }[] };
  commit: string;
}

/** A business's Projects: everything an extension may hold, with tests naming its tool and automation. */
function projects(id: string, other: string, opts: { budget?: boolean; version?: string } = {}) {
  const budget = opts.budget ?? true;
  return {
    "index.ts": `import { defineAutomation, defineExtension, defineTool, z } from "@composable-os/sdk";

export default defineExtension({
  id: "${id}",
  version: "${opts.version ?? "1.0.0"}",
  contractVersion: 1,
  label: "Projects",
  permissions: { read: ["organisation"], write: ["task"], modules: ["ops"] },
  objects: {
    project: {
      label: "Project",
      plural: "Projects",
      role: "setup",
      icon: "folder-kanban",
      titleField: "name",
      description: "Work the business does for a client.",
      fields: {
        name: { type: "text", label: "Name", required: true },
        organisation: { type: "relation", label: "Client", to: "organisation" },
        account: { type: "relation", label: "Account", to: "${other}.client" },
        status: { type: "select", label: "Status", options: ["planned", "active", "done"], board: true },
        ${budget ? 'budget: { type: "currency", label: "Budget" },' : ""}
        lead: { type: "user", label: "Lead" },
      },
    },
  },
  fields: { organisation: { accountCode: { type: "text", label: "Account code" } } },
  views: {
    board: { label: "Projects by status", object: "${id}.project", type: "board", groupBy: "status" },
  },
  recordPanels: {
    openProjects: {
      label: "Open projects",
      on: "organisation",
      view: { type: "table", object: "${id}.project", relation: "organisation", columns: ["name", "status"] },
    },
  },
  dashboards: {
    overview: {
      title: "Projects",
      filters: [],
      widgets: [
        {
          id: "open",
          type: "kpi",
          title: "Open projects",
          sql: "SELECT count(*) AS value FROM rec_x_${id}_project p WHERE p.status != 'done'",
          mapping: { value: "value" },
          layout: { w: 3, h: 1 },
        },
      ],
    },
  },
  tools: {
    countOpen: defineTool({
      description: "Count a client's open projects. Reads projects.",
      input: z.object({ organisationId: z.string() }),
      output: z.object({ open: z.number() }),
      risk: "read",
      async handler({ organisationId }, ctx) {
        const page = await ctx.ops.call<{ records: unknown[] }>("record.list", {
          object: "${id}.project",
          filter: { field: "organisation", op: "eq", value: organisationId },
        });
        return { open: page.records.length };
      },
    }),
  },
  automations: {
    kickOff: defineAutomation({
      label: "New project → kick-off task",
      description: "Makes a kick-off task when a project is created.",
      trigger: { type: "record", object: "${id}.project", on: ["created"] },
      steps: [{ name: "task", writes: [{ object: "task", count: 1, titles: ["Kick-off"] }] }],
      async run(event, step, ctx) {
        await step.do("task", () =>
          ctx.ops.call("task.create", { title: \`Kick-off: \${String(event.record?.data?.name)}\` }),
        );
      },
    }),
  },
});
`,
    "index.test.ts": `import { describe, expect, it } from "vitest";
import { createTestHost } from "@composable-os/sdk/testing";
import extension from "./index.ts";

describe("projects", () => {
  it("counts open projects (tool "countOpen")", async () => {
    const host = createTestHost(extension, {});
    expect(host).toBeDefined();
  });
  it("makes a kick-off task (automation "kickOff")", () => {
    expect(extension.automations?.kickOff).toBeDefined();
  });
});
`,
  };
}

const tableOn = async (d1: D1Database, table: string) =>
  (await d1
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .bind(table)
    .first()) !== null;
const columnsOf = async (d1: D1Database, table: string) =>
  (
    await d1.prepare(`SELECT name FROM pragma_table_info('${table}')`).all<{ name: string }>()
  ).results.map((r) => r.name);
const draft = () =>
  asPerson<{
    changes: { id: string; seq: number; kind: string; state: string; words: string }[];
    canPublish: boolean;
    draft: { checks: { state: string; issues: { message: string }[] } | null } | null;
  }>("build.draft", {});
const publish = async () => {
  const seen = await draft();
  return asPerson<{ version: number | null; failed: unknown; published: number }>("build.publish", {
    through: seen.changes.at(-1)?.seq ?? 0,
  });
};

beforeAll(async () => {
  owner = await createAdmin();
  // Another extension the business already has, whose records a new one relates to.
  clients = unique("cli").slice(0, 16);
  await install(
    owner,
    clients,
    source(
      clients,
      `label: "Clients", objects: { client: { label: "Client", plural: "Clients", role: "setup", titleField: "name", fields: { name: { type: "text", label: "Name" } } } },`,
    ),
  );
});

beforeEach(async () => {
  await asPerson("build.discard", {});
});

describe("the builder's extension tools (criteria 1, 3)", () => {
  it("are read, write, check and build.extension; eject, propose and approve are never its", () => {
    for (const name of [
      "extension.read",
      "extension.write",
      "extension.check",
      "build.extension",
    ]) {
      const op = coreRegistry.get(name);
      expect(op && builderCall(op), name).toBe("author");
    }
    for (const name of [
      "extension.eject",
      "extension.propose",
      "extension.approve",
      "extension.apply",
    ]) {
      const op = coreRegistry.get(name);
      expect(op && builderCall(op), name).toBeNull();
    }
  });

  it("refuses a standard pack's id, to write or to build, and has no eject", async () => {
    const shipped = (await extensionHost(env).shipped())[0]?.id;
    if (!shipped) throw new Error("the runner bundles shipped packs");
    const written = await refusal(
      asBuilder("extension.write", { id: shipped, files: { "index.ts": "export default {}" } }),
    );
    expect(written.code).toBe("forbidden");
    expect(written.message).toContain("standard pack");
    expect((await refusal(asBuilder("build.extension", { id: shipped }))).code).toBe("forbidden");
    expect((await refusal(asBuilder("extension.eject", { id: shipped }))).code).toBe("forbidden");
  });
});

describe("an extension in the draft (criteria 1, 4)", () => {
  it("is written, checked, recorded as one change, installed on the copy, and published unqueued", async () => {
    await asPerson("build.preview", { viewer: "owner" }).catch(() => {});
    await asPerson("build.refresh", {});
    const id = unique("prj").slice(0, 16);
    await asBuilder("extension.write", { id, files: projects(id, clients) });
    const checked = await asBuilder<{ ok: boolean; issues: unknown[] }>("extension.check", { id });
    expect(checked.issues).toEqual([]);
    expect(checked.ok).toBe(true);

    const built = await asBuilder<Built>("build.extension", {
      id,
      words: "New record: Project, linked to Organisation",
    });
    expect(built.status).toBe("recorded");
    expect(built.change).toMatchObject({
      words: "New record: Project, linked to Organisation",
      label: "Record",
      state: "draft",
    });
    expect(built.change.live).toContain("Project: a new kind of record, empty");
    // On the copy, not on live.
    expect(await tableOn(copyDb, `x_${id}_project`)).toBe(true);
    expect(await tableOn(env.DB, `x_${id}_project`)).toBe(false);
    const seen = await draft();
    expect(seen.changes.map((c) => [c.kind, c.state])).toEqual([["extension", "draft"]]);
    expect(seen.canPublish).toBe(true);

    // A board over the new record, recorded after it, depends on it.
    const view = await asBuilder<{ change: { id: string } }>("build.change", {
      operation: "view.create",
      input: {
        name: "Projects by status",
        spec: { type: "board", object: `${id}.project`, groupBy: "status" },
        shared: true,
      },
      words: "New view: Active projects",
    });
    expect(view.change.id).toBeTruthy();

    const published = await publish();
    expect(published).toMatchObject({ failed: null, published: 2 });
    expect(await tableOn(env.DB, `x_${id}_project`)).toBe(true);
    const row = await db.query
      .selectFrom("core_extensions")
      .select(["commit_oid", "status", "source"])
      .where("id", "=", id)
      .executeTakeFirstOrThrow();
    expect(row).toEqual({ commit_oid: built.commit, status: "active", source: "runtime" });
    // Applied by the person publishing, on the builder's surface: never queued.
    const audit = await env.DB.prepare(
      "SELECT actor, outcome, pending_action_id FROM core_audit WHERE operation = 'extension.apply' AND user_id = ? AND input LIKE ? ORDER BY at DESC LIMIT 1",
    )
      .bind(owner.id, `%${built.commit}%`)
      .first();
    expect(audit).toEqual({ actor: "human", outcome: "ok", pending_action_id: null });
  });

  it("the same extension.apply from the Assistant or MCP still waits for a person", async () => {
    const id = unique("wait").slice(0, 16);
    await install(owner, id, source(id, `label: "Waits",`));
    const base = (
      await db.query
        .selectFrom("core_extensions")
        .select("commit_oid")
        .where("id", "=", id)
        .executeTakeFirstOrThrow()
    ).commit_oid;
    for (const actor of ["assistant", "mcp"] as const) {
      const outcome = await invokeByName(
        "extension.apply",
        { id, commit: base, version: "1.0.0", baseCommit: base },
        context(owner, {
          actor,
          origin:
            actor === "mcp"
              ? { surface: "mcp", clientId: "t", clientName: "Test", sessionId: unique("s") }
              : { surface: "assistant", sessionId: unique("thr") },
          grantedPermissions: PERMISSIONS,
          reason: "Trying to install without a person",
        }),
      ).catch((error: unknown) => error);
      expect(outcome, actor).toBeInstanceOf(PendingApprovalError);
    }
  });
});

describe("a check that fails (criterion 6)", () => {
  it("is recorded as needing a fix with its issues, and Publish waits until a later commit passes", async () => {
    const id = unique("bad").slice(0, 16);
    await asBuilder("extension.write", {
      id,
      files: source(
        id,
        `objects: { thing: { label: "Thing", plural: "Things", role: "setup", titleField: "missing", fields: { name: { type: "text", label: "Name" } } } },`,
      ),
    });
    const failed = await asBuilder<Built>("build.extension", { id, words: "New record: Thing" });
    expect(failed.status).toBe("check_failed");
    expect(failed.issues?.length).toBeGreaterThan(0);
    expect(failed.change.state).toBe("failed");
    expect(failed.checks.state).toBe("failed");
    let seen = await draft();
    expect(seen.canPublish).toBe(false);
    expect(seen.draft?.checks?.issues[0]?.message).toContain("The check failed");

    await asBuilder("extension.write", {
      id,
      files: source(
        id,
        `objects: { thing: { label: "Thing", plural: "Things", role: "setup", titleField: "name", fields: { name: { type: "text", label: "Name" } } } },`,
      ),
    });
    const fixed = await asBuilder<Built>("build.extension", { id, words: "New record: Thing" });
    expect(fixed.status).toBe("recorded");
    seen = await draft();
    // The failed one was replaced: one change, passing.
    expect(seen.changes.map((c) => c.state)).toEqual(["draft"]);
    expect(seen.canPublish).toBe(true);
  });
});

describe("removing a field and going back (criterion 5)", () => {
  it("hides a removed field on publish, keeps its data, and going back reinstalls the earlier commit", async () => {
    const id = unique("gb").slice(0, 16);
    await asBuilder("extension.write", { id, files: projects(id, clients) });
    await asBuilder("build.extension", { id, words: "New record: Project" });
    const first = await publish();
    expect(first.failed).toBeNull();
    const made = (await invokeByName(
      "record.create",
      { object: `${id}.project`, values: { name: "Alpha", budget: 1200 } },
      context(owner),
    )) as { id: string };

    await asBuilder("extension.write", {
      id,
      files: projects(id, clients, { budget: false, version: "1.1.0" }),
    });
    const second = await asBuilder<Built>("build.extension", {
      id,
      words: "Budget removed from Projects",
    });
    expect(second.change.live.join(" ")).toMatch(/hidden, its data kept/);
    const removed = await publish();
    expect(removed.failed).toBeNull();
    // Hidden, never dropped: the column and its value are still there.
    expect(await columnsOf(env.DB, `x_${id}_project`)).toContain("budget");
    const kept = await env.DB.prepare(`SELECT budget FROM x_${id}_project WHERE id = ?`)
      .bind(made.id)
      .first<{ budget: number }>();
    expect(kept?.budget).toBe(1200);

    await asPerson("build.goBack", { version: first.version });
    const back = await publish();
    expect(back.failed).toBeNull();
    const row = await db.query
      .selectFrom("core_extensions")
      .select("commit_oid")
      .where("id", "=", id)
      .executeTakeFirstOrThrow();
    expect(row.commit_oid).not.toBe(second.commit);
    const again = (await invokeByName(
      "record.get",
      { object: `${id}.project`, id: made.id },
      context(owner),
    )) as { values: Record<string, unknown> };
    expect(again.values.budget).toBe(1200);
  });

  it("going back past a new extension disables it, its data kept", async () => {
    const before = await asPerson<{ versions: { number: number }[] }>("build.history", {});
    const start = before.versions[0]?.number ?? 0;
    const id = unique("nw").slice(0, 16);
    await asBuilder("extension.write", {
      id,
      files: source(
        id,
        `objects: { thing: { label: "Thing", plural: "Things", role: "setup", titleField: "name", fields: { name: { type: "text", label: "Name" } } } },`,
      ),
    });
    await asBuilder("build.extension", { id, words: "New record: Thing" });
    expect((await publish()).failed).toBeNull();
    await asPerson("build.goBack", { version: start });
    expect((await publish()).failed).toBeNull();
    const row = await db.query
      .selectFrom("core_extensions")
      .select("status")
      .where("id", "=", id)
      .executeTakeFirstOrThrow();
    expect(row.status).toBe("disabled");
    expect(await tableOn(env.DB, `x_${id}_thing`)).toBe(true);
  });
});
