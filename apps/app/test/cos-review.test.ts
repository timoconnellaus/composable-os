// `cos review`'s connection to the host (stage 105 step 4), against the real /mcp and its OAuth
// provider: the CLI's own client (packages/create-composable-os/src/review) finds the endpoints,
// registers, has the person allow it on the consent page, exchanges the code, calls an operation
// through call_operation and renews its tokens. What it shows: a call made this way is the agent's
// (actor `mcp` in the audit log), never the person's own, so the Feedback pack records its replies
// as an agent's and refuses it commentDone (ADR 1332).
import { beforeAll, describe, expect, it } from "vitest";
import { agentHost } from "../../../packages/create-composable-os/src/review/connection.ts";
import {
  authorizeUrl,
  discover,
  exchangeCode,
  pkce,
  refresh,
  register,
} from "../../../packages/create-composable-os/src/review/oauth.ts";
import type {
  HostAuth,
  ReviewState,
} from "../../../packages/create-composable-os/src/review/state.ts";
import { rawSql } from "./database.ts";
import { appFor, ORIGIN, signUp, type TestUser, testEnv, unique } from "./mcp-helpers.ts";

const mcpEnv = testEnv();
const fetchApp = appFor(mcpEnv);
const fetcher = ((input: RequestInfo | URL, init?: RequestInit) =>
  fetchApp(input instanceof Request ? input : String(input), init)) as typeof fetch;
const REDIRECT = "http://127.0.0.1:43123/cos-review";

let admin: TestUser;

beforeAll(async () => {
  admin = await signUp(mcpEnv, "admin");
});

/** The checkout's state, in memory: only the tokens are read and written. */
function memoryState(): ReviewState & { saved: HostAuth | null } {
  const store = {
    saved: null as HostAuth | null,
    auth: () => store.saved,
    saveAuth: (_host: string, auth: HostAuth | null) => {
      store.saved = auth;
    },
  };
  return store as unknown as ReviewState & { saved: HostAuth | null };
}

/** What `cos review sign-in` does, with the person's browser played by their session cookie. */
async function signIn(): Promise<HostAuth> {
  const endpoints = await discover(ORIGIN, fetcher);
  const clientId = await register(endpoints, "cos review (test)", REDIRECT, fetcher);
  const { verifier, challenge, state } = await pkce();
  const consent = await fetchApp(authorizeUrl(endpoints, clientId, REDIRECT, challenge, state), {
    headers: { cookie: admin.cookie },
  });
  const html = await consent.text();
  const handle = /name="handle" value="([^"]+)"/.exec(html)?.[1]?.replace(/&amp;/g, "&");
  if (!handle) throw new Error(`no consent form: ${consent.status}`);
  const form = new URLSearchParams({ handle, decision: "allow" });
  form.append("scope", "read");
  form.append("scope", "write");
  const cookies = consent.headers.getSetCookie().map((c) => c.split(";")[0] as string);
  const decided = await fetchApp("/oauth/consent", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      cookie: [admin.cookie, ...cookies].join("; "),
      origin: ORIGIN,
    },
    body: form,
    redirect: "manual",
  });
  const back = new URL(decided.headers.get("location") ?? "");
  expect(`${back.origin}${back.pathname}`).toBe(REDIRECT);
  expect(back.searchParams.get("state")).toBe(state);
  return exchangeCode(
    endpoints,
    clientId,
    REDIRECT,
    back.searchParams.get("code") ?? "",
    verifier,
    fetcher,
  );
}

describe("cos review's connection", () => {
  it("signs in through the consent page and calls operations as the agent", async () => {
    const auth = await signIn();
    expect(auth.resource).toBe(`${ORIGIN}/mcp`);
    expect(auth.refreshToken).toBeTruthy();

    const state = memoryState();
    state.saveAuth(ORIGIN, auth);
    const host = await agentHost(ORIGIN, state, { fetch: fetcher });
    try {
      const name = unique("Reviewed");
      await host.call("person.create", { displayName: name }, "cos review: a test write");
      const audit = await rawSql.first<{ actor: string; origin: string }>(
        "SELECT actor, CAST(origin AS text) AS origin FROM core_audit WHERE operation = 'person.create' AND CAST(input AS text) LIKE ?",
        `%${name}%`,
      );
      expect(audit?.actor).toBe("mcp");
      expect(audit?.origin).toContain("cos review (test)");

      // A refusal comes back as the host's code, not as a thrown transport error.
      await expect(host.call("x.nothing.here", {})).rejects.toMatchObject({
        code: "unknown_operation",
      });
    } finally {
      await host.close();
    }
  });

  it("renews an access token that has run out, and keeps the new tokens", async () => {
    const auth = await signIn();
    const renewed = await refresh(auth, fetcher);
    expect(renewed.accessToken).not.toBe(auth.accessToken);

    // A token the host no longer takes is renewed once, on the 401.
    const state = memoryState();
    state.saveAuth(ORIGIN, {
      ...renewed,
      accessToken: "expired",
      expiresAt: Date.now() + 3600_000,
    });
    const host = await agentHost(ORIGIN, state, { fetch: fetcher });
    try {
      await host.call("search.global", { query: "anything" });
      expect(state.saved?.accessToken).not.toBe("expired");
    } finally {
      await host.close();
    }
  });
});
