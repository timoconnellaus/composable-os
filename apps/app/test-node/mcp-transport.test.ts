// /mcp's transport on Node (stage 72 step 5): the MCP SDK's own stateless handler behind Node's
// HTTP server, called by the SDK's client over HTTP as a connected app calls it, with what the
// Agents SDK's wrapper did kept (the route, the Origin check, CORS). OAuth in front of it and the
// server's tools are the app's (handler.ts, tools.ts) and are tested with the app.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { McpServer } from "@modelcontextprotocol/server";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { toRequest, writeResponse } from "../src/node/http.ts";
import { serveMcpTransport } from "../src/server/mcp/transport.ts";

let server: Server | null = null;
afterEach(async () => {
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = null;
});

let built = 0;

/** A server per request, as handler.ts builds one for each caller. */
function factory(): McpServer {
  built += 1;
  const mcp = new McpServer({ name: "test", version: "1.0.0" });
  mcp.registerTool(
    "add",
    { description: "Adds two numbers", inputSchema: z.object({ a: z.number(), b: z.number() }) },
    async ({ a, b }) => ({ content: [{ type: "text", text: String(a + b) }] }),
  );
  return mcp;
}

async function serve(): Promise<string> {
  server = createServer(async (req, res) => {
    const request = toRequest(req, { callerAddressHeader: null });
    await writeResponse(res, await serveMcpTransport(request, factory), req.method);
  });
  await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe("/mcp on Node", () => {
  it("serves a client over HTTP: lists the tools and calls one, a server per request", async () => {
    const base = await serve();
    const client = new Client({ name: "connected-app", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
    built = 0;
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(["add"]);
    const result = await client.callTool({ name: "add", arguments: { a: 2, b: 3 } });
    expect(result.content).toEqual([{ type: "text", text: "5" }]);
    expect(built).toBeGreaterThanOrEqual(2);
    await client.close();
  });

  it("answers only its own path, with CORS, and refuses a browser on another site", async () => {
    const base = await serve();
    const other = await fetch(`${base}/mcp/other`, { method: "POST" });
    expect(other.status).toBe(404);
    expect(other.headers.get("access-control-allow-origin")).toBe("*");
    const preflight = await fetch(`${base}/mcp`, { method: "OPTIONS" });
    expect(preflight.status).toBe(200);
    expect(preflight.headers.get("access-control-allow-headers")).toContain("Authorization");
    const foreign = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: {
        origin: "https://attacker.example",
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });
    expect(foreign.status).toBe(403);
  });
});
