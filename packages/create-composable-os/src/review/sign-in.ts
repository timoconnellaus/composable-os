// `cos review sign-in`: connects this checkout to a host's /mcp as an agent (stage 105 step 4). The
// person allows it once in the browser, on the host's consent page, signed in as themselves; the
// page hands a one-time code back to a port on 127.0.0.1 this command listens on. The tokens are
// kept in the checkout's `.cos/review/auth.json` (mode 0600, ignored by git), so the hooks can
// call without asking again; the connection shows in the host's Settings as a connected app,
// where it can be revoked.
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { basename } from "node:path";
import type { Io } from "../io.ts";
import { authorizeUrl, discover, exchangeCode, pkce, register } from "./oauth.ts";
import type { HostAuth, ReviewState } from "./state.ts";

const CALLBACK_PATH = "/cos-review";
/** How long the browser has to come back. */
const SIGN_IN_WAIT_MS = 10 * 60_000;

function openBrowser(url: string) {
  const command =
    process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open";
  execFile(command, [url], () => {});
}

/** Listens on 127.0.0.1 for the consent page's redirect; its address and what comes back. */
async function loopback(): Promise<{
  redirectUri: string;
  callback: Promise<URL>;
  close(): void;
}> {
  let settle!: (url: URL) => void;
  const callback = new Promise<URL>((resolve) => {
    settle = resolve;
  });
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== CALLBACK_PATH) {
      res.writeHead(404).end();
      return;
    }
    const allowed = url.searchParams.has("code");
    res
      .writeHead(200, { "content-type": "text/plain; charset=utf-8" })
      .end(
        allowed
          ? "cos review is connected. You can close this tab and go back to the terminal."
          : "cos review was not connected. You can close this tab.",
      );
    settle(url);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const port = (server.address() as AddressInfo).port;
  return {
    redirectUri: `http://127.0.0.1:${port}${CALLBACK_PATH}`,
    callback,
    close: () => server.close(),
  };
}

/** Signs this checkout in to `host` as an agent and keeps the tokens. */
export async function signIn(
  host: string,
  state: ReviewState,
  io: Io,
  fetcher: typeof fetch = fetch,
): Promise<HostAuth> {
  const endpoints = await discover(host, fetcher);
  const back = await loopback();
  try {
    const clientId = await register(
      endpoints,
      `cos review (${basename(state.root)})`,
      back.redirectUri,
      fetcher,
    );
    const { verifier, challenge, state: expected } = await pkce();
    const url = authorizeUrl(endpoints, clientId, back.redirectUri, challenge, expected);
    io.out(`Allow cos review in your browser: ${url}`);
    openBrowser(url);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const came = await Promise.race([
      back.callback,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), SIGN_IN_WAIT_MS);
      }),
    ]);
    clearTimeout(timer);
    if (!came) throw new Error("The browser did not come back within 10 minutes");
    if (came.searchParams.get("state") !== expected) {
      throw new Error("The browser came back from a different sign-in");
    }
    const code = came.searchParams.get("code");
    if (!code) {
      const said = came.searchParams.get("error_description") ?? came.searchParams.get("error");
      throw new Error(`Not allowed${said ? `: ${said}` : ""}`);
    }
    const auth = await exchangeCode(endpoints, clientId, back.redirectUri, code, verifier, fetcher);
    state.saveAuth(host, auth);
    return auth;
  } finally {
    back.close();
  }
}
