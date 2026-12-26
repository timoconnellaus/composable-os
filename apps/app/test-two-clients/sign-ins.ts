// The ways in that the two-client suites drive end to end: a staff account by password, an MCP
// client's consent and exchange, and a support token, each at a hostname.
import { env } from "cloudflare:test";
import { SUPPORT_TOKEN_ISSUER } from "../src/server/support.ts";

type FetchAt = (hostname: string, path: string, init?: RequestInit) => Promise<Response>;

export function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

function b64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** A support token as the control plane signs one, for `audience` (ADR 0212). */
export async function supportToken(audience: string): Promise<string> {
  const jwk = JSON.parse(
    (env as unknown as { SUPPORT_TEST_PRIVATE_JWK: string }).SUPPORT_TEST_PRIVATE_JWK,
  );
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "Ed25519" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const part = (value: unknown) => b64url(new TextEncoder().encode(JSON.stringify(value)));
  const head = part({ alg: "EdDSA", typ: "JWT" });
  const body = part({
    iss: SUPPORT_TOKEN_ISSUER,
    aud: audience,
    sub: "grant-1",
    email: "support@example.com",
    iat: now,
    exp: now + 300,
    jti: crypto.randomUUID(),
  });
  const signature = await crypto.subtle.sign(
    { name: "Ed25519" },
    key,
    new TextEncoder().encode(`${head}.${body}`),
  );
  return `${head}.${body}.${b64url(new Uint8Array(signature))}`;
}

/** The sign-ins, through a suite's own `fetchAt`. */
export function signInsAt(fetchAt: FetchAt) {
  /** A staff account signed up by password at `hostname` (the host's own sign-in), and its cookie. */
  async function signUpStaff(hostname: string): Promise<{ cookie: string }> {
    const origin = `https://${hostname}`;
    const response = await fetchAt(hostname, "/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({
        email: `staff-${crypto.randomUUID()}@staff.test`,
        password: "correct-horse-battery",
        name: "Staff",
      }),
    });
    if (response.status !== 200) {
      throw new Error(`sign-up failed: ${response.status} ${await response.text()}`);
    }
    return { cookie: cookiesOf(response) };
  }

  /** The OAuth 2.1 flow at `hostname`: register, consent as the staff cookie, exchange the code. */
  async function connectMcp(hostname: string, cookie: string) {
    const origin = `https://${hostname}`;
    const redirect = "http://localhost:3333/callback";
    const registered = await fetchAt(hostname, "/oauth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: "Claude",
        redirect_uris: [redirect],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      }),
    });
    if (registered.status >= 300) throw new Error(`register: ${await registered.text()}`);
    const { client_id: clientId } = (await registered.json()) as { client_id: string };
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = b64url(
      new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
    );
    const query = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirect,
      scope: "read",
      state: "st4te",
      code_challenge: challenge,
      code_challenge_method: "S256",
      resource: `${origin}/mcp`,
    });
    const page = await fetchAt(hostname, `/oauth/consent?${query}`, { headers: { cookie } });
    const html = await page.text();
    const handle = /name="handle" value="([^"]+)"/.exec(html)?.[1]?.replace(/&amp;/g, "&");
    if (!handle) throw new Error(`no consent form: ${page.status} ${html.slice(0, 300)}`);
    const form = new URLSearchParams({ handle, decision: "allow" });
    form.append("scope", "read");
    const decided = await fetchAt(hostname, "/oauth/consent", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        cookie: [cookie, cookiesOf(page)].filter(Boolean).join("; "),
        origin,
      },
      body: form,
      redirect: "manual",
    });
    const location = decided.headers.get("location");
    if (decided.status !== 302 || !location) {
      throw new Error(`consent: ${decided.status} ${await decided.text()}`);
    }
    const token = await fetchAt(hostname, "/oauth/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: new URL(location).searchParams.get("code") ?? "",
        redirect_uri: redirect,
        client_id: clientId,
        code_verifier: verifier,
        resource: `${origin}/mcp`,
      }),
    });
    if (token.status !== 200) throw new Error(`token: ${token.status} ${await token.text()}`);
    return {
      ...((await token.json()) as { access_token: string; refresh_token: string }),
      clientId,
    };
  }

  return { signUpStaff, connectMcp };
}
