// The host as `cos review` reaches it: its /mcp, as an MCP client acting for the person who signed
// in (stage 105 step 4). Every Feedback tool goes through `call_operation`, so it runs as the actor
// `mcp` (ADR 1332): the host records a reply as the agent's, and refuses the agent commentDone, a
// person's own tool (ADR 0512). The HTTP surface (`/api/v1/op`) would not do: a device session's
// call is the person's own (actor `human`).
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { MCP_PATH, refresh, SignInNeeded } from "./oauth.ts";
import type { HostAuth, ReviewState } from "./state.ts";

/** A refusal from the host: its code (`forbidden`, `conflict`, `validation`…) and message. */
export class HostRefused extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** Calls the host's operations as the agent. */
export interface AgentHost {
  call<T>(operation: string, input: Record<string, unknown>, reason?: string): Promise<T>;
  close(): Promise<void>;
}

/** Renewed this long before the access token ends. */
const RENEW_MS = 60_000;

/**
 * The host at `host`, as the agent this checkout signed in for. `timeoutMs` bounds one call
 * (commentWait holds a call up to 60 seconds).
 */
export async function agentHost(
  host: string,
  state: ReviewState,
  options: { fetch?: typeof fetch; timeoutMs?: number; version?: string } = {},
): Promise<AgentHost> {
  const fetcher = options.fetch ?? fetch;
  let auth: HostAuth | null = state.auth(host);
  if (!auth) throw new SignInNeeded(`Not signed in to ${host}`);

  // Another process of this checkout (a hook, `cos review wait`) may have renewed the tokens, and
  // the host rotates the refresh token: what is on disk is read first, and taken when it is newer.
  const renew = async () => {
    const stored = state.auth(host);
    if (!stored) throw new SignInNeeded(`Not signed in to ${host}`);
    if (stored.accessToken !== auth?.accessToken && stored.expiresAt - RENEW_MS > Date.now()) {
      auth = stored;
      return;
    }
    try {
      auth = await refresh(stored, fetcher);
    } catch (error) {
      // Forgotten only if no other process renewed it meanwhile.
      if (error instanceof SignInNeeded && state.auth(host)?.refreshToken === stored.refreshToken) {
        state.saveAuth(host, null);
      }
      throw error;
    }
    state.saveAuth(host, auth);
  };
  if (auth.expiresAt - RENEW_MS < Date.now()) await renew();

  // Every request carries the access token; one the host no longer takes is renewed once.
  const authorised: typeof fetch = async (input, init) => {
    const send = () => {
      const headers = new Headers(init?.headers);
      headers.set("authorization", `Bearer ${auth?.accessToken ?? ""}`);
      return fetcher(input, { ...init, headers });
    };
    const response = await send();
    if (response.status !== 401) return response;
    await renew();
    return send();
  };

  const transport = new StreamableHTTPClientTransport(new URL(`${host}${MCP_PATH}`), {
    fetch: authorised,
  });
  const client = new Client({ name: "cos-review", version: options.version ?? "0.1.0" });
  await client.connect(transport);

  return {
    async call<T>(operation: string, input: Record<string, unknown>, reason?: string) {
      const result = (await client.callTool(
        {
          name: "call_operation",
          arguments: { name: operation, input, ...(reason ? { reason } : {}) },
        },
        { timeout: options.timeoutMs ?? 90_000 },
      )) as { isError?: boolean; content?: { type: string; text?: string }[] };
      const text = result.content?.find((c) => c.type === "text")?.text ?? "null";
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
      if (result.isError) {
        const error = (body as { error?: { code?: string; message?: string; details?: unknown } })
          ?.error;
        throw new HostRefused(
          error?.message ?? (typeof body === "string" ? body : `${operation} failed`),
          error?.code ?? "error",
          error?.details,
        );
      }
      const pending = body as { status?: string } | null;
      if (pending?.status === "pending_approval") {
        throw new HostRefused(
          `${operation} waits for a person to approve it in Approvals (the approval policy holds an agent's changes)`,
          "pending_approval",
          body,
        );
      }
      return body as T;
    },
    async close() {
      await client.close().catch(() => {});
    },
  };
}
