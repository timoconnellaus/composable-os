// Stage 87 step 1 (ADR 1090): the builder's draft, Publish and History. A builder turn records a
// change for each builder tool it calls, checked by a dry run and applied only at Publish; two
// admins share one draft; Undo takes the changes that use a change with it, after saying which;
// Publish replays the list on live as the person publishing, records each change's reverse, ends
// the draft, and stops at a change that fails on live; going back publishes a draft of reverses.
// Every builder tool declares its reverse, none is outbound, and erase reaches the build tables.
import { env } from "cloudflare:workers";
import { defineExtension, toManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type AnyOperation,
  builderCall,
  builderTools,
  coreRegistry,
  invoke,
  invokeByName,
  NEVER_BUILDER_TOOLS,
  ValidationError,
} from "../src/index.ts";
import { reconcile } from "./extension-helpers.ts";
import { context, createUser, refusal, unique } from "./helpers.ts";

const EXT = `bld${Date.now().toString(36)}`;
const PROJECT = `${EXT}.project`;

const m = toManifest(
  defineExtension({
    id: EXT,
    version: "1.0.0",
    contractVersion: 1,
    permissions: {},
    objects: {
      project: {
        label: "Project",
        plural: "Projects",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          budget: { type: "number", label: "Budget" },
        },
      },
    },
  }),
);

let owner: ActingUser;
let partner: ActingUser;
let member: ActingUser;

/** The builder's call: actor `assistant` for the admin whose message it answers. */
const builder = (user: ActingUser) =>
  context(user, { actor: "assistant", origin: { surface: "build", sessionId: "build" } });
const person = (user: ActingUser) => context(user);

type Change = { change: { id: string; words: string; seq: number }; output: unknown };
const change = (user: ActingUser, operation: string, input: unknown, words?: string) =>
  invokeByName(
    "build.change",
    { operation, input, ...(words ? { words } : {}) },
    builder(user),
  ) as Promise<Change>;
const draft = (user = owner) => invoke("build.draft", {}, person(user));
const orgName = async () => (await invoke("settings.get", {}, person(owner))).orgName;

beforeAll(async () => {
  owner = await createUser("admin");
  partner = await createUser("admin");
  member = await createUser("member");
  await reconcile(m);
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'runtime', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
  )
    .bind(EXT, JSON.stringify(m), owner.id, now, now)
    .run();
});

beforeEach(async () => {
  await invoke("build.discard", {}, person(owner));
});

describe("the builder's tools (criterion 4)", () => {
  it("every builder tool declares its reverse, and none is outbound", () => {
    const tools = builderTools(coreRegistry.list());
    const listed = Object.fromEntries(
      tools.map((op: AnyOperation) => [
        op.name,
        `${op.build?.reverse.kind}: ${op.build?.reverse.operations.join(", ")}`,
      ]),
    );
    expect(listed).toEqual({
      "automation.disable": "operation: automation.enable, automation.disable",
      "automation.enable": "operation: automation.enable, automation.disable",
      "automation.updateSettings": "setting: automation.updateSettings",
      "dashboard.create": "operation: dashboard.delete",
      "dashboard.delete": "operation: dashboard.create",
      "dashboard.update": "operation: dashboard.update",
      "extensionSettings.update": "setting: extensionSettings.update",
      "journey.create": "operation: journey.archive",
      "journey.update": "operation: journey.update",
      "record.create": "record: record.delete",
      "record.delete": "record: record.restore",
      "record.restore": "record: record.delete",
      "record.update": "record: record.update",
      "settings.update": "setting: settings.update",
      "view.create": "operation: view.delete",
      "view.delete": "operation: view.create",
      "view.update": "operation: view.update",
    });
    for (const op of tools) {
      expect(op.risk, op.name).not.toBe("outbound");
      for (const reverse of op.build?.reverse.operations ?? []) {
        expect(coreRegistry.get(reverse), `${op.name} reverses with ${reverse}`).toBeDefined();
      }
    }
    // No outbound operation is a builder tool, and the ones the builder is never given are not.
    for (const op of coreRegistry.list()) {
      if (op.risk === "outbound") expect(builderCall(op), op.name).toBeNull();
    }
    for (const name of NEVER_BUILDER_TOOLS) {
      const op = coreRegistry.get(name);
      expect(op, name).toBeDefined();
      expect(builderCall(op as AnyOperation), name).toBeNull();
    }
  });

  it("an operation that is not a builder tool is never recorded", async () => {
    for (const name of [
      ...NEVER_BUILDER_TOOLS,
      "user.updateRole",
      "policy.update",
      "subscription.cancel",
    ]) {
      const refused = await refusal(change(owner, name, {}));
      expect(refused.code, name).toBe("forbidden");
    }
    expect((await draft()).changes).toEqual([]);
  });

  it("build.change is the builder's only: a person and MCP cannot call it", async () => {
    const refused = await refusal(
      invokeByName("build.change", { operation: "settings.update", input: {} }, person(owner)),
    );
    expect(refused.code).toBe("forbidden");
    expect(coreRegistry.get("build.change")?.mcp?.expose).toBe(false);
  });
});

describe("a change in the draft (criteria 3, 5)", () => {
  it("is checked by a dry run and applied only at Publish", async () => {
    const before = await orgName();
    const name = unique("Studio ");
    const made = await change(
      owner,
      "settings.update",
      { orgName: name },
      `Business name: ${name}`,
    );
    expect(made.change.words).toBe(`Business name: ${name}`);
    expect(await orgName()).toBe(before);
    const seen = await draft();
    expect(seen.changes.map((c) => c.words)).toEqual([`Business name: ${name}`]);
    expect(seen.changes[0]?.label).toBe("Setting");
    expect(seen.draft?.checks?.state).toBe("passed");
    expect(seen.canPublish).toBe(true);
  });

  it("a change that would not apply is refused, and nothing is recorded", async () => {
    const refused = await refusal(
      change(owner, "settings.update", { baseCurrency: "not a currency" }),
    );
    expect(refused.code).toBe("invalid_input");
    expect((await draft()).changes).toEqual([]);
  });

  it("two admins see one draft: a change one asked for is in the other's list", async () => {
    await change(owner, "settings.update", { assistantName: "Ada" }, "Assistant's name: Ada");
    await change(partner, "settings.update", { timezone: "Australia/Sydney" });
    const fromPartner = await draft(partner);
    expect(fromPartner.changes.map((c) => [c.words, c.askedBy])).toEqual([
      ["Assistant's name: Ada", owner.id],
      ["Timezone: Australia/Sydney", partner.id],
    ]);
    expect(fromPartner.changes.map((c) => c.askedByName)).toEqual(["admin user", "admin user"]);
    // Admins only: a member cannot read it.
    expect((await refusal(draft(member))).code).toBe("forbidden");
  });

  it("a later change names what an earlier one made, and depends on it", async () => {
    const made = await change(owner, "record.create", {
      object: PROJECT,
      values: { name: "Booking app", budget: 42000 },
    });
    const id = (made.output as { id: string }).id;
    expect(id).toMatch(/_pending_/);
    await change(owner, "record.update", { object: PROJECT, id, values: { budget: 50000 } });
    const seen = await draft();
    expect(seen.changes[1]?.dependsOn).toEqual([made.change.id]);
    expect(seen.draft?.checks?.state).toBe("passed");
  });
});

describe("Undo (criterion 6)", () => {
  it("says which changes use a change before taking them with it", async () => {
    const made = await change(owner, "record.create", {
      object: PROJECT,
      values: { name: "Data migration" },
    });
    const id = (made.output as { id: string }).id;
    await change(owner, "record.update", { object: PROJECT, id, values: { budget: 9500 } });
    await change(owner, "settings.update", { assistantName: "Grace" });
    const asked = await invoke("build.undo", { change: made.change.id }, person(owner));
    expect(asked.undone).toEqual([]);
    expect(asked.needsConfirm.map((c) => c.words)).toEqual([
      "New project: Name: Data migration",
      "Changed a project: Budget: 9500",
    ]);
    expect((await draft()).changes).toHaveLength(3);
    const done = await invoke(
      "build.undo",
      { change: made.change.id, confirm: true },
      person(owner),
    );
    expect(done.undone).toHaveLength(2);
    const left = await draft();
    expect(left.changes.map((c) => c.words)).toEqual(["Assistant's name: Grace"]);
    expect(left.canPublish).toBe(true);
  });

  it("a change nothing uses goes at once; the last one ends the draft", async () => {
    const only = await change(owner, "settings.update", { assistantName: "Hopper" });
    const done = await invoke("build.undo", { change: only.change.id }, person(owner));
    expect(done.undone.map((c) => c.id)).toEqual([only.change.id]);
    expect((await draft()).draft).toBeNull();
  });
});

describe("Publish and History (criteria 7, 8)", () => {
  it("is a person's only, replays as the publisher, records each reverse and ends the draft", async () => {
    const name = unique("Harbour ");
    await change(partner, "settings.update", { orgName: name }, `Business name: ${name}`);
    const made = await change(owner, "record.create", {
      object: PROJECT,
      values: { name: "Website rebuild", budget: 18000 },
    });
    const draftId = (made.output as { id: string }).id;
    await change(owner, "record.update", {
      object: PROJECT,
      id: draftId,
      values: { budget: 20000 },
    });
    const through = (await draft()).changes.at(-1)?.seq ?? 0;
    // Not the builder's: an AI caller is refused.
    expect((await refusal(invoke("build.publish", { through }, builder(owner)))).code).toBe(
      "forbidden",
    );
    const published = await invoke("build.publish", { through }, person(owner));
    expect(published).toMatchObject({ published: 3, failed: null, left: 0 });
    expect(await orgName()).toBe(name);
    // The record live made, with the update replayed on it (its draft id rewritten to live's).
    const { results } = await env.DB.prepare(
      `SELECT id, budget FROM x_${EXT}_project WHERE name = 'Website rebuild' AND deleted_at IS NULL`,
    ).all<{ id: string; budget: number }>();
    expect(results).toHaveLength(1);
    expect(results[0]?.budget).toBe(20000);
    expect(results[0]?.id).not.toMatch(/_pending_/);
    // Each change ran as the publisher, with the change and who asked in its audit origin.
    const audit = await env.DB.prepare(
      "SELECT user_id, actor, origin FROM core_audit WHERE operation = 'settings.update' AND origin LIKE '%\"build\"%' ORDER BY at DESC LIMIT 1",
    ).first<{ user_id: string; actor: string; origin: string }>();
    expect(audit?.user_id).toBe(owner.id);
    expect(audit?.actor).toBe("human");
    expect(JSON.parse(audit?.origin ?? "{}")).toMatchObject({
      surface: "build",
      askedBy: partner.id,
    });
    // The draft ended; History has the version with what undoes each change.
    expect((await draft()).draft).toBeNull();
    const history = await invoke("build.history", {}, person(owner));
    const version = history.versions[0];
    expect(version?.number).toBe(published.version);
    expect(version?.changes.map((c) => c.undoable)).toEqual([true, true, true]);
  });

  it("going back makes a draft of reverses, and publishing it puts back a setting and a record", async () => {
    const before = await orgName();
    const name = unique("Fairy Meadow ");
    await change(owner, "settings.update", { orgName: name });
    await change(owner, "record.create", { object: PROJECT, values: { name: "Physio app" } });
    const v = await invoke(
      "build.publish",
      { through: (await draft()).changes.at(-1)?.seq ?? 0 },
      person(owner),
    );
    expect(await orgName()).toBe(name);
    const back = await invoke("build.goBack", { version: (v.version ?? 1) - 1 }, person(owner));
    expect(back.changes).toBe(2);
    const shown = await draft();
    expect(shown.draft?.goingBackTo).toBe((v.version ?? 1) - 1);
    expect(shown.changes.map((c) => c.words)).toEqual([
      "Undo: New project: Name: Physio app",
      `Undo: Business name: ${name}`,
    ]);
    expect(shown.canPublish).toBe(true);
    const undone = await invoke(
      "build.publish",
      { through: shown.changes.at(-1)?.seq ?? 0 },
      person(owner),
    );
    expect(undone.failed).toBeNull();
    expect(await orgName()).toBe(before);
    const { results } = await env.DB.prepare(
      `SELECT deleted_at FROM x_${EXT}_project WHERE name = 'Physio app'`,
    ).all<{ deleted_at: string | null }>();
    expect(results.map((r) => r.deleted_at !== null)).toEqual([true]);
    const history = await invoke("build.history", {}, person(owner));
    expect(history.versions[0]?.wentBackTo).toBe((v.version ?? 1) - 1);
  });

  it("going back needs an empty draft, or discards it when asked", async () => {
    await change(owner, "settings.update", { assistantName: "Lovelace" });
    expect((await refusal(invoke("build.goBack", { version: 0 }, person(owner)))).code).toBe(
      "conflict",
    );
  });

  it("a change that fails on live stops the publish there; the rest stays with the reason", async () => {
    const before = await orgName();
    await change(owner, "settings.update", { assistantName: "Turing" }, "Assistant's name: Turing");
    await change(owner, "settings.update", { orgName: "Boom" }, "Business name: Boom");
    await change(
      owner,
      "settings.update",
      { assistantName: "Babbage" },
      "Assistant's name: Babbage",
    );
    // A settings.update that the dry run (the builder's) passes and live (a person's) refuses.
    const real = coreRegistry.get("settings.update") as AnyOperation;
    // Its first run is Publish's dry run over the list; its second, on live, fails.
    let runs = 0;
    const failing: AnyOperation = {
      ...real,
      async handler(input, ctx) {
        if ((input as { orgName?: string }).orgName === "Boom" && ++runs > 1) {
          throw new ValidationError("The business name is taken");
        }
        return real.handler(input, ctx);
      },
    };
    const published = await invoke(
      "build.publish",
      { through: (await draft()).changes.at(-1)?.seq ?? 0 },
      {
        ...person(owner),
        resolveOperation: (name: string) =>
          name === "settings.update" ? failing : coreRegistry.get(name),
      },
    );
    expect(published.published).toBe(1);
    expect(published.failed).toMatchObject({
      words: "Business name: Boom",
      message: "The business name is taken",
    });
    expect(published.left).toBe(2);
    expect(await orgName()).toBe(before);
    expect((await invoke("settings.get", {}, person(owner))).assistantName).toBe("Turing");
    const left = await draft();
    expect(left.changes.map((c) => [c.words, c.state, c.error])).toEqual([
      ["Business name: Boom", "failed", "The business name is taken"],
      ["Assistant's name: Babbage", "draft", null],
    ]);
    expect(left.canPublish).toBe(false);
  });
});

describe("erase (criterion 1)", () => {
  it("redacts a change that names the erased person", async () => {
    const created = (await invoke(
      "person.create",
      { displayName: unique("Erin ") },
      person(owner),
    )) as { id: string };
    await change(
      owner,
      "record.create",
      {
        object: PROJECT,
        values: { name: `For ${created.id}` },
      },
      `New project for ${created.id}`,
    );
    await invoke("person.erase", { id: created.id }, person(owner));
    const row = await env.DB.prepare(
      "SELECT input, words, state, result FROM core_build_change WHERE words LIKE 'New project for %' ORDER BY made_at DESC LIMIT 1",
    ).first<{ input: string; words: string; state: string; result: string | null }>();
    expect(row?.input).toBe(JSON.stringify("[erased]"));
    expect(row?.words).not.toContain(created.id);
    expect(row?.state).toBe("failed");
    expect(row?.result).toBeNull();
  });
});
