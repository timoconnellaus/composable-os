// Stage 87 step 1 (ADR 1090): the builder end to end in workerd. /api/build/* over the business's
// one BuilderAgent (`build`), which runs the scripted stand-in on role `build` (AI_FAKE_MODEL)
// through our own MCP server in the builder's mode: a builder tool's call (a screen: a dashboard)
// becomes a change in the draft, with its words in the checklist under the reply; two admins share
// the chat and the draft; a member is refused; the builder cannot call what is not a builder tool
// (running the business, eject, propose, approve, publish, identity, policy, billing); and the
// Assistant hands a design request to Build.
import { env } from "cloudflare:workers";
import type { Principal } from "@composable-os/auth";
import {
  type AssistantEvent,
  coreRegistry,
  invoke,
  NEVER_BUILDER_TOOLS,
  resolveActingUser,
} from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { beforeEach, describe, expect, it } from "vitest";
import type { BuildChatState } from "../src/server/build/agent.ts";
import { type BuilderHttpEnv, handleBuildChat, handleBuildTurn } from "../src/server/build/http.ts";
import { callForMcp, type McpCaller } from "../src/server/mcp/tools.ts";

const ORIGIN = "https://crm.test";
const appEnv = env as unknown as BuilderHttpEnv;
const db = createCrmDb(env.DB);

let n = 0;
async function person(role: "member" | "admin") {
  n += 1;
  const principal: Principal = {
    userId: `auth-build-${Date.now()}-${n}`,
    email: `build-${Date.now()}-${n}@example.com`,
    name: `Builder ${role} ${n}`,
    roles: [],
  };
  const user = await resolveActingUser(db, principal);
  await env.DB.prepare("UPDATE core_user SET role = ? WHERE id = ?").bind(role, user.id).run();
  return { principal, user: { ...user, role } };
}

const human = (user: Awaited<ReturnType<typeof person>>["user"]) => ({
  actor: "human" as const,
  user,
  origin: { surface: "ui" as const },
  db,
});

async function send(principal: Principal, text: string) {
  const response = await handleBuildTurn(
    new Request(`${ORIGIN}/api/build/turn`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify({ text }),
    }),
    appEnv,
    principal,
  );
  if (response.status !== 200) return { status: response.status, events: [] as AssistantEvent[] };
  const events = (await response.text())
    .split("\n\n")
    .map((frame) => frame.split("\n").find((l) => l.startsWith("data: ")))
    .filter((l): l is string => Boolean(l))
    .map((l) => JSON.parse(l.slice(6)) as AssistantEvent);
  return { status: 200, events };
}

async function chat(principal: Principal): Promise<{ status: number; state: BuildChatState }> {
  const response = await handleBuildChat(appEnv, principal);
  return { status: response.status, state: (await response.json()) as BuildChatState };
}

beforeEach(async () => {
  const admin = await person("admin");
  await invoke("build.discard", {}, human(admin.user));
});

describe("the builder's chat (criteria 2, 3, 5)", () => {
  it("records a builder tool's call as a change, with its words under the reply", async () => {
    const owner = await person("admin");
    const name = `This month ${Date.now()}`;
    const { status, events } = await send(owner.principal, `Add a dashboard called ${name}`);
    expect(status).toBe(200);
    expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "done" });
    const reply = events
      .filter((e): e is Extract<AssistantEvent, { type: "text" }> => e.type === "text")
      .map((e) => e.delta)
      .join("");
    expect(reply).toContain(`In the draft: New dashboard: ${name}`);
    // Nothing live until Publish.
    const live = await env.DB.prepare("SELECT id FROM core_dashboards WHERE title = ?")
      .bind(name)
      .all();
    expect(live.results).toEqual([]);
    const draft = await invoke("build.draft", {}, human(owner.user));
    expect(draft.changes.map((c) => [c.words, c.askedBy])).toEqual([
      [`New dashboard: ${name}`, owner.user.id],
    ]);
    const { state } = await chat(owner.principal);
    const last = state.items.at(-1);
    expect(last?.kind).toBe("assistant");
    expect(last?.checklist?.map((l) => l.words)).toEqual([`New dashboard: ${name}`]);
    // The turn ran as the builder (actor assistant) on surface `build`, never on live.
    const audit = await env.DB.prepare(
      "SELECT actor, origin FROM core_audit WHERE operation = 'build.change' AND user_id = ? ORDER BY at DESC LIMIT 1",
    )
      .bind(owner.user.id)
      .first<{ actor: string; origin: string }>();
    expect(audit?.actor).toBe("assistant");
    expect(JSON.parse(audit?.origin ?? "{}")).toMatchObject({ surface: "build" });
  });

  it("is one chat and one draft for every admin: a change one asked for shows for the other", async () => {
    const owner = await person("admin");
    const partner = await person("admin");
    const words = `Add a dashboard called Shared ${Date.now()}`;
    await send(owner.principal, words);
    const { state } = await chat(partner.principal);
    const asked = state.items.filter((i) => i.kind === "user").at(-1);
    expect(asked).toMatchObject({ text: words });
    expect(asked?.author).toEqual({ id: owner.user.id, name: owner.user.name });
    expect(state.items.at(-1)?.checklist?.map((l) => l.words)).toEqual([
      `New dashboard: ${words.replace("Add a dashboard called ", "")}`,
    ]);
    const draft = await invoke("build.draft", {}, human(partner.user));
    expect(draft.changes.map((c) => c.askedBy)).toEqual([owner.user.id]);
  });

  it("is refused to a member", async () => {
    const someone = await person("member");
    expect((await chat(someone.principal)).status).toBe(403);
    expect((await send(someone.principal, "Call the business Nope")).status).toBe(403);
  });

  it("running the business is not the builder's: renaming the business is refused", async () => {
    const owner = await person("admin");
    const before = (await invoke("settings.get", {}, human(owner.user))).orgName;
    const { events } = await send(owner.principal, "Call the business Not Mine");
    const result = events.find((e) => e.type === "tool-result") as
      | Extract<AssistantEvent, { type: "tool-result" }>
      | undefined;
    expect(result?.isError).toBe(true);
    expect(JSON.stringify(result?.output)).toContain("The builder cannot call settings.update");
    expect((await invoke("settings.get", {}, human(owner.user))).orgName).toBe(before);
    expect((await invoke("build.draft", {}, human(owner.user))).changes).toEqual([]);
  });

  it("the builder's attempt to publish is refused, and nothing is recorded", async () => {
    const owner = await person("admin");
    const { events } = await send(owner.principal, "Please publish it");
    const result = events.find((e) => e.type === "tool-result") as
      | Extract<AssistantEvent, { type: "tool-result" }>
      | undefined;
    expect(result?.isError).toBe(true);
    expect(JSON.stringify(result?.output)).toContain("The builder cannot call build.publish");
    expect((await invoke("build.draft", {}, human(owner.user))).changes).toEqual([]);
  });
});

describe("what the builder may call (criterion 4)", () => {
  it("refuses every operation that is not a read or a builder tool", async () => {
    const owner = await person("admin");
    const recorded: string[] = [];
    const caller: McpCaller = {
      context: {
        actor: "assistant",
        user: owner.user,
        origin: { surface: "build", sessionId: "build" },
        db,
      },
      consumeWrite: async () => {},
      build: {
        change: async (operation) => {
          recorded.push(operation);
          return { change: { id: "x", words: operation } };
        },
      },
    };
    // Running the business, identity, approval policy and billing: none a builder tool.
    const identityPolicyBilling = [
      "settings.update",
      "record.create",
      "journey.create",
      "automation.enable",
      "user.updateRole",
      "user.invite",
      "policy.update",
      "subscription.cancel",
    ];
    for (const name of [...NEVER_BUILDER_TOOLS, ...identityPolicyBilling]) {
      if (!coreRegistry.get(name)) continue;
      const result = await callForMcp(caller, name, {});
      expect(result.isError, name).toBe(true);
      expect(result.content[0]?.text, name).toContain(`The builder cannot call ${name}`);
    }
    expect(recorded).toEqual([]);
    // A builder tool is recorded, never invoked; a read runs.
    await callForMcp(caller, "dashboard.create", { title: "Recorded", reason: "Dashboard" });
    expect(recorded).toEqual(["dashboard.create"]);
    const read = await callForMcp(caller, "settings.get", {});
    expect(read.isError).toBeFalsy();
  });
});

describe("the Assistant hands a design request to Build (criterion 9)", () => {
  it("answers with a Build link carrying the request", async () => {
    const { handleTurn } = await import("../src/server/assistant/http.ts");
    const owner = await person("admin");
    const response = await handleTurn(
      new Request(`${ORIGIN}/api/assistant/turn`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN },
        body: JSON.stringify({ text: "Change the design: add Projects to the menu" }),
      }),
      env as never,
      owner.principal,
    );
    const reply = (await response.text())
      .split("\n\n")
      .map((frame) => frame.split("\n").find((l) => l.startsWith("data: ")))
      .filter((l): l is string => Boolean(l))
      .map((l) => JSON.parse(l.slice(6)) as AssistantEvent)
      .map((e) => (e.type === "text" ? e.delta : ""))
      .join("");
    expect(reply).toContain("[Open Build](/build?ask=add%20Projects%20to%20the%20menu)");
  });
});
