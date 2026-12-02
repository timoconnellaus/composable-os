// Stage 87 step 10 (ADR 1090, 2026-12-02): extension authoring is the builder's alone. Every
// authoring operation is missing from an outside MCP client's tools, from describe_operations and
// crm://schema, and is refused by call_operation; the in-app Assistant, an MCP client of the same
// server acting as actor `assistant`, is offered none of them either. A person (the operator under
// a support grant, through the app's own calls) still reaches them, as the builder does.
import { env } from "cloudflare:workers";
import { coreRegistry, EXTENSION_AUTHORING_OPERATIONS } from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import { activeUser } from "../src/server/acting-user.ts";
import { connectAssistantMcp } from "../src/server/assistant/mcp-client.ts";
import { curatedToolName } from "../src/server/mcp/tools.ts";
import {
  appFor,
  call,
  callAs,
  connect,
  mcpClient,
  signUp,
  type TestUser,
  testEnv,
} from "./mcp-helpers.ts";

const mcpEnv = testEnv();
const fetchApp = appFor(mcpEnv);
let admin: TestUser;

/** The tool names an operation could have on MCP: curated, or `<object>_<verb>`. */
function toolNames(name: string): string[] {
  const op = coreRegistry.get(name);
  return [name.replace(".", "_"), ...(op ? [curatedToolName(op)] : [])];
}

beforeAll(async () => {
  admin = await signUp(mcpEnv, "admin");
});

describe("extension authoring is not exposed over MCP or to the Assistant", () => {
  it("names read, write, eject, propose and the proposal operations, each registered", () => {
    expect([...EXTENSION_AUTHORING_OPERATIONS].sort()).toEqual([
      "extension.apply",
      "extension.approve",
      "extension.eject",
      "extension.proposal",
      "extension.propose",
      "extension.read",
      "extension.reject",
      "extension.write",
    ]);
    for (const name of EXTENSION_AUTHORING_OPERATIONS) {
      expect(coreRegistry.get(name)?.mcp?.expose, name).toBe(false);
    }
  });

  it("an outside MCP client with the admin scope sees and calls none of them", async () => {
    const tokens = await connect(fetchApp, admin, ["read", "write", "admin"]);
    const client = await mcpClient(fetchApp, tokens.access_token);
    const { tools } = await client.listTools();
    const names = new Set(tools.map((t) => t.name));
    const described = await call(client, "describe_operations", {});
    const listed = new Set((described.data.operations as { name: string }[]).map((o) => o.name));
    const schema = await client.readResource({ uri: "crm://schema" });
    const doc = JSON.parse((schema.contents[0] as { text: string }).text);
    const inSchema = new Set((doc.operations as { name: string }[]).map((o) => o.name));
    for (const name of EXTENSION_AUTHORING_OPERATIONS) {
      for (const tool of toolNames(name)) expect(names.has(tool), tool).toBe(false);
      expect(listed.has(name), name).toBe(false);
      expect(inSchema.has(name), name).toBe(false);
      const result = await call(client, "call_operation", {
        name,
        input: { id: "nope" },
        reason: "Trying authoring over MCP",
      });
      expect(result.data, name).toMatchObject({ error: { code: "unknown_operation" } });
    }
    // What stays on MCP for running the business, and the check (it changes nothing).
    expect(names.has("extension_list")).toBe(true);
    expect(names.has("extension_check")).toBe(true);
  });

  it("the Assistant is offered none of them", async () => {
    const db = createCrmDb(env.DB);
    const user = await activeUser(db, admin.id);
    if (!user) throw new Error("admin missing");
    const mcp = await connectAssistantMcp({
      context: {
        actor: "assistant",
        user,
        origin: { surface: "assistant", sessionId: "thr_authoring_test" },
        db,
      },
      async consumeWrite() {},
    });
    try {
      const names = new Set(mcp.tools.map((t) => t.name));
      for (const name of EXTENSION_AUTHORING_OPERATIONS) {
        for (const tool of toolNames(name)) expect(names.has(tool), tool).toBe(false);
      }
      const describe = mcp.tools.find((t) => t.name === "describe_operations");
      const described = JSON.parse((await describe?.call({}))?.text ?? "{}");
      const listed = (described.operations as { name: string }[]).map((o) => o.name);
      for (const name of EXTENSION_AUTHORING_OPERATIONS) expect(listed).not.toContain(name);
      const callOp = mcp.tools.find((t) => t.name === "call_operation");
      const refused = await callOp?.call({
        name: "extension.write",
        input: { id: "nope", files: { "index.ts": "x" } },
        reason: "Trying authoring from the Assistant",
      });
      expect(refused?.text).toContain("unknown_operation");
      expect(mcp.instructions ?? "").not.toContain("extension_write");
    } finally {
      await mcp.close();
    }
  });

  it("the builder is offered read, write, check and build.extension, and never eject, propose or approve", async () => {
    const db = createCrmDb(env.DB);
    const user = await activeUser(db, admin.id);
    if (!user) throw new Error("admin missing");
    const mcp = await connectAssistantMcp({
      context: { actor: "assistant", user, origin: { surface: "build", sessionId: "build" }, db },
      async consumeWrite() {},
      build: { change: async () => ({}) },
    });
    try {
      const describe = mcp.tools.find((t) => t.name === "describe_operations");
      const described = JSON.parse((await describe?.call({}))?.text ?? "{}");
      const listed = new Set((described.operations as { name: string }[]).map((o) => o.name));
      for (const name of [
        "extension.read",
        "extension.write",
        "extension.check",
        "build.extension",
      ]) {
        expect(listed.has(name), name).toBe(true);
      }
      for (const name of [
        "extension.eject",
        "extension.propose",
        "extension.approve",
        "extension.apply",
      ]) {
        expect(listed.has(name), name).toBe(false);
      }
      const callOp = mcp.tools.find((t) => t.name === "call_operation");
      const ejected = await callOp?.call({ name: "extension.eject", input: { id: "deals" } });
      expect(ejected?.text).toContain("cannot call extension.eject");
    } finally {
      await mcp.close();
    }
  });

  it("a person still reaches them through the app's own calls", async () => {
    // Nothing to read here: it fails as not found (or for want of a host), never as unknown.
    const outcome = await callAs(mcpEnv, admin, "extension.read", { id: "nothere" }).then(
      () => "ok",
      (error: Error) => error.message,
    );
    expect(outcome).not.toContain("unknown_operation");
    expect(outcome).not.toContain("forbidden");
  });
});
