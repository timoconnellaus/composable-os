// /mcp's transport (stage 72 step 5): the MCP SDK's own stateless Streamable HTTP handler
// (`createMcpHandler` from `@modelcontextprotocol/server`), in place of the Agents SDK's wrapper of
// it (`agents/mcp/server`). It is web-standard, so it runs the same on the Node host as it did on
// Workers. handler.ts puts OAuth in front of it and builds the server per request; this module
// imports nothing else, so its test runs in plain Node.
import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  localhostAllowedOrigins,
  type McpServerFactory,
  originValidationResponse,
} from "@modelcontextprotocol/server";

export const MCP_PATH = "/mcp";

/** The CORS headers every /mcp answer carries, as the Agents SDK's wrapper sent them. */
const MCP_CORS: Readonly<Record<string, string>> = Object.freeze({
  "access-control-allow-origin": "*",
  "access-control-allow-headers":
    "Content-Type, Accept, Authorization, mcp-session-id, MCP-Protocol-Version, Mcp-Method, Mcp-Name",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-expose-headers": "mcp-session-id",
  "access-control-max-age": "86400",
});

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(MCP_CORS)) headers.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * One /mcp request through the MCP SDK's stateless handler, with what the Agents SDK's wrapper
 * added kept: only the route itself, the Host header checked on a local address (DNS rebinding),
 * a browser's Origin refused unless it is local (MCP clients call from servers, with none), CORS
 * on every answer, and a failure answered as a JSON-RPC internal error. A 2025-era client is
 * served statelessly, the newer protocol by the SDK's modern path.
 */
export async function serveMcpTransport(
  request: Request,
  factory: McpServerFactory,
): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname !== MCP_PATH) return withCors(new Response("Not Found", { status: 404 }));
  const local = localhostAllowedHostnames();
  if (local.includes(url.hostname)) {
    const rejected = hostHeaderValidationResponse(request, local);
    if (rejected) return withCors(rejected);
  }
  const refused = originValidationResponse(request, localhostAllowedOrigins());
  if (refused) return withCors(refused);
  if (request.method === "OPTIONS") return new Response(null, { headers: MCP_CORS });
  try {
    const handler = createMcpHandler(factory, {
      onerror: (error) => console.warn("mcp:", error.message),
    });
    return withCors(await handler.fetch(request));
  } catch (error) {
    console.error("mcp: the request failed", error);
    return withCors(
      Response.json(
        { jsonrpc: "2.0", id: null, error: { code: -32603, message: "Internal server error" } },
        { status: 500 },
      ),
    );
  }
}
