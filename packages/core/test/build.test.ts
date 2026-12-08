// Stage 87 step 1 (ADR 1090): the builder's draft, Publish and History. The builder changes the
// app's design only; its first builder tools are the screens a whole business shares, saved views
// and dashboards. A builder turn records a change for each builder tool it calls, checked by a dry
// run and applied only at Publish; two admins share one draft; Undo takes the changes that use a
// change with it, after saying which; Publish replays the list on live as the person publishing,
// records each change's reverse, ends the draft, and stops at a change that fails on live; going
// back publishes a draft of reverses. Every builder tool declares its reverse, none is outbound,
// running the business (settings, records, journeys, automations) is never the builder's, and
// erase reaches the build tables.

import { jsonColumn } from "@composable-os/db";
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
import { rawSql } from "./database.ts";
import { context, createUser, refusal, unique } from "./helpers.ts";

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
const through = async () => (await draft()).changes.at(-1)?.seq ?? 0;
const dashboards = async (title: string) =>
  await rawSql.all<{ id: string; title: string; owner_id: string }>(
    "SELECT id, title, owner_id FROM core_dashboards WHERE title = ?",
    title,
  );

beforeAll(async () => {
  owner = await createUser("admin");
  partner = await createUser("admin");
  member = await createUser("member");
});

beforeEach(async () => {
  await invoke("build.discard", {}, person(owner));
});

describe("the builder's tools (criterion 4)", () => {
  it("are the screens, each declaring its reverse, and none is outbound", () => {
    const tools = builderTools(coreRegistry.list());
    const listed = Object.fromEntries(
      tools.map((op: AnyOperation) => [
        op.name,
        `${op.build?.label} ${op.build?.reverse.kind}: ${op.build?.reverse.operations.join(", ")}`,
      ]),
    );
    expect(listed).toEqual({
      "dashboard.create": "Screen operation: dashboard.delete",
      "dashboard.delete": "Screen operation: dashboard.create",
      "dashboard.update": "Screen operation: dashboard.update",
      "view.create": "Screen operation: view.delete",
      "view.delete": "Screen operation: view.create",
      "view.update": "Screen operation: view.update",
    });
    for (const op of tools) {
      for (const reverse of op.build?.reverse.operations ?? []) {
        expect(coreRegistry.get(reverse), `${op.name} reverses with ${reverse}`).toBeDefined();
      }
    }
    for (const op of coreRegistry.list()) {
      if (op.risk === "outbound") expect(builderCall(op), op.name).toBeNull();
    }
    for (const name of NEVER_BUILDER_TOOLS) {
      const op = coreRegistry.get(name);
      expect(op, name).toBeDefined();
      expect(builderCall(op as AnyOperation), name).toBeNull();
    }
  });

  it("running the business, identity, policy and billing are never recorded", async () => {
    for (const name of [
      ...NEVER_BUILDER_TOOLS,
      "settings.update",
      "extensionSettings.update",
      "record.create",
      "journey.create",
      "automation.enable",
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
      invokeByName(
        "build.change",
        { operation: "dashboard.create", input: { title: "x" } },
        person(owner),
      ),
    );
    expect(refused.code).toBe("forbidden");
    expect(coreRegistry.get("build.change")?.mcp?.expose).toBe(false);
  });
});

describe("a change in the draft (criteria 3, 5)", () => {
  it("is checked by a dry run and applied only at Publish", async () => {
    const title = unique("Sales ");
    const made = await change(owner, "dashboard.create", { title, shared: true });
    expect(made.change.words).toBe(`New dashboard: ${title}`);
    expect(await dashboards(title)).toEqual([]);
    const seen = await draft();
    expect(seen.changes.map((c) => [c.words, c.label])).toEqual([
      [`New dashboard: ${title}`, "Screen"],
    ]);
    expect(seen.draft?.checks?.state).toBe("passed");
    expect(seen.canPublish).toBe(true);
  });

  it("a change that would not apply is refused, and nothing is recorded", async () => {
    const refused = await refusal(
      change(owner, "dashboard.update", { id: "dsh_01JC9Z6X0V8M4T3K2Q1W5E7R9Y", title: "Nope" }),
    );
    expect(refused.code).toBe("invalid_input");
    expect((await draft()).changes).toEqual([]);
  });

  it("two admins see one draft: a change one asked for is in the other's list", async () => {
    await change(owner, "dashboard.create", { title: unique("Ada ") }, "Dashboard: Ada's");
    await change(partner, "dashboard.create", { title: unique("Grace ") }, "Dashboard: Grace's");
    const fromPartner = await draft(partner);
    expect(fromPartner.changes.map((c) => [c.words, c.askedBy])).toEqual([
      ["Dashboard: Ada's", owner.id],
      ["Dashboard: Grace's", partner.id],
    ]);
    expect(fromPartner.changes.map((c) => c.askedByName)).toEqual(["admin user", "admin user"]);
    // Admins only: a member cannot read it.
    expect((await refusal(draft(member))).code).toBe("forbidden");
  });

  it("a later change names what an earlier one made, and depends on it", async () => {
    const made = await change(owner, "dashboard.create", { title: unique("Board ") });
    const id = (made.output as { id: string }).id;
    await change(owner, "dashboard.update", { id, title: unique("Renamed ") });
    const seen = await draft();
    expect(seen.changes[1]?.dependsOn).toEqual([made.change.id]);
    expect(seen.draft?.checks?.state).toBe("passed");
  });
});

describe("Undo (criterion 6)", () => {
  it("says which changes use a change before taking them with it", async () => {
    const made = await change(owner, "dashboard.create", { title: unique("Projects ") }, "A");
    const id = (made.output as { id: string }).id;
    await change(owner, "dashboard.update", { id, description: "By status" }, "B");
    await change(owner, "dashboard.create", { title: unique("Other ") }, "C");
    const asked = await invoke("build.undo", { change: made.change.id }, person(owner));
    expect(asked.undone).toEqual([]);
    expect(asked.needsConfirm.map((c) => c.words)).toEqual(["A", "B"]);
    expect((await draft()).changes).toHaveLength(3);
    const done = await invoke(
      "build.undo",
      { change: made.change.id, confirm: true },
      person(owner),
    );
    expect(done.undone).toHaveLength(2);
    const left = await draft();
    expect(left.changes.map((c) => c.words)).toEqual(["C"]);
    expect(left.canPublish).toBe(true);
  });

  it("a change nothing uses goes at once; the last one ends the draft", async () => {
    const only = await change(owner, "dashboard.create", { title: unique("Only ") });
    const done = await invoke("build.undo", { change: only.change.id }, person(owner));
    expect(done.undone.map((c) => c.id)).toEqual([only.change.id]);
    expect((await draft()).draft).toBeNull();
  });
});

describe("Publish and History (criteria 7, 8)", () => {
  it("is a person's only, replays as the publisher, records each reverse and ends the draft", async () => {
    const asked = unique("Partner's ");
    await change(partner, "dashboard.create", { title: asked, shared: true });
    const first = unique("First ");
    const renamed = unique("Renamed ");
    const made = await change(owner, "dashboard.create", { title: first, shared: true });
    await change(owner, "dashboard.update", {
      id: (made.output as { id: string }).id,
      title: renamed,
    });
    const last = await through();
    // Not the builder's: an AI caller is refused.
    expect((await refusal(invoke("build.publish", { through: last }, builder(owner)))).code).toBe(
      "forbidden",
    );
    const published = await invoke("build.publish", { through: last }, person(owner));
    expect(published).toMatchObject({ published: 3, failed: null, left: 0 });
    // Made by the publisher; the update replayed on the dashboard live made (its id rewritten).
    expect((await dashboards(asked)).map((d) => d.owner_id)).toEqual([owner.id]);
    expect(await dashboards(first)).toEqual([]);
    const live = await dashboards(renamed);
    expect(live).toHaveLength(1);
    expect(live[0]?.id).not.toMatch(/_pending_/);
    // Each change ran as the publisher, with the change and who asked in its audit origin.
    const audit = await rawSql.first<{ user_id: string; actor: string; origin: string }>(
      "SELECT user_id, actor, origin FROM core_audit WHERE operation = 'dashboard.create' AND CAST(origin AS text) LIKE '%\"build\"%' AND CAST(input AS text) LIKE ? LIMIT 1",
      `%${asked}%`,
    );
    expect(audit?.user_id).toBe(owner.id);
    expect(audit?.actor).toBe("human");
    expect(jsonColumn(audit?.origin ?? "{}")).toMatchObject({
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

  it("going back makes a draft of reverses, and publishing it puts back what was there", async () => {
    // A dashboard people already have, renamed by the builder; and a new one.
    const before = unique("Kept ");
    const existing = (await invoke(
      "dashboard.create",
      { title: before, shared: true },
      person(owner),
    )) as { id: string };
    const renamed = unique("Renamed ");
    const added = unique("Added ");
    await change(owner, "dashboard.update", { id: existing.id, title: renamed });
    await change(owner, "dashboard.create", { title: added, shared: true });
    const v = await invoke("build.publish", { through: await through() }, person(owner));
    expect((await dashboards(renamed)).map((d) => d.id)).toEqual([existing.id]);
    expect(await dashboards(added)).toHaveLength(1);
    const back = await invoke("build.goBack", { version: (v.version ?? 1) - 1 }, person(owner));
    expect(back.changes).toBe(2);
    const shown = await draft();
    expect(shown.draft?.goingBackTo).toBe((v.version ?? 1) - 1);
    expect(shown.changes.map((c) => c.words)).toEqual([
      `Undo: New dashboard: ${added}`,
      `Undo: Changed a dashboard: ${renamed}`,
    ]);
    expect(shown.canPublish).toBe(true);
    const undone = await invoke("build.publish", { through: await through() }, person(owner));
    expect(undone.failed).toBeNull();
    expect((await dashboards(before)).map((d) => d.id)).toEqual([existing.id]);
    expect(await dashboards(added)).toEqual([]);
    const history = await invoke("build.history", {}, person(owner));
    expect(history.versions[0]?.wentBackTo).toBe((v.version ?? 1) - 1);
  });

  it("going back needs an empty draft", async () => {
    await change(owner, "dashboard.create", { title: unique("Waiting ") });
    expect((await refusal(invoke("build.goBack", { version: 0 }, person(owner)))).code).toBe(
      "conflict",
    );
  });

  it("a change that fails on live stops the publish there; the rest stays with the reason", async () => {
    const first = unique("One ");
    const third = unique("Three ");
    await change(owner, "dashboard.create", { title: first }, "Dashboard one");
    await change(owner, "dashboard.create", { title: "Boom" }, "Dashboard boom");
    await change(owner, "dashboard.create", { title: third }, "Dashboard three");
    // A dashboard.create that Publish's dry run passes and its replay on live refuses.
    const real = coreRegistry.get("dashboard.create") as AnyOperation;
    let runs = 0;
    const failing: AnyOperation = {
      ...real,
      async handler(input, ctx) {
        if ((input as { title?: string }).title === "Boom" && ++runs > 1) {
          throw new ValidationError("That name is taken");
        }
        return real.handler(input, ctx);
      },
    };
    const published = await invoke(
      "build.publish",
      { through: await through() },
      {
        ...person(owner),
        resolveOperation: (name: string) =>
          name === "dashboard.create" ? failing : coreRegistry.get(name),
      },
    );
    expect(published.published).toBe(1);
    expect(published.failed).toMatchObject({
      words: "Dashboard boom",
      message: "That name is taken",
    });
    expect(published.left).toBe(2);
    expect(await dashboards(first)).toHaveLength(1);
    expect(await dashboards(third)).toEqual([]);
    const left = await draft();
    expect(left.changes.map((c) => [c.words, c.state, c.error])).toEqual([
      ["Dashboard boom", "failed", "That name is taken"],
      ["Dashboard three", "draft", null],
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
      "dashboard.create",
      { title: `For ${created.id}` },
      `Dashboard for ${created.id}`,
    );
    await invoke("person.erase", { id: created.id }, person(owner));
    const row = await rawSql.first<{
      input: string;
      words: string;
      state: string;
      result: string | null;
    }>(
      "SELECT CAST(input AS text) AS input, words, state, result FROM core_build_change WHERE words LIKE 'Dashboard for %' ORDER BY made_at DESC LIMIT 1",
    );
    expect(row?.input).toBe(JSON.stringify("[erased]"));
    expect(row?.words).not.toContain(created.id);
    expect(row?.state).toBe("failed");
    expect(row?.result).toBeNull();
  });
});
