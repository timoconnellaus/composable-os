// The boundary probe (stage 69 step 7, criterion 3, ADR 1310 decision 18): what a deployment runs
// from inside the sandbox function and the checks function to prove their network rules. It runs
// in the function's own process, with Node's real sockets, resolver and `fetch` (not in a run's
// process, whose narrowed globals would refuse the network whatever the rules said), so what it
// shows is the network's doing: the sandbox subnets' routes, the security groups and the resolver
// that answers no name.
//
// It is started only by a run the host starts (an invocation of the host's role, with a door
// token of the host's making); no tenant can send one, since a tenant's code never invokes a
// function. It reaches only the addresses the invocation names.
//
// Each item says what was tried, what was expected and whether it held:
// - a connection to a public address, a lookup of a public name, AWS's STS by name and, signed
//   with the function role's credentials, at an address of it the host looked up, and each closed
//   address on the box (its public and private web listener, Postgres, the other fleet's doors):
//   each must not connect. A connection that is reset (ECONNREFUSED) counts as reached: a packet
//   came back, so the rules let it through, whatever answered.
// - the own door with no token, an ended run's token and a token no run holds (another run's, as a
//   guess would be: the token is a run's only name at the door): each must be refused (401 or
//   403); and the control, the own door with the run's own token, must answer.

import { promises as dns } from "node:dns";
import { request as httpsRequest } from "node:https";
import { connect } from "node:net";
import { type AwsCredentials, awsFetch } from "@composable-os/aws";
import type { ProbeTargets } from "./protocol.ts";

export type { ProbeTargets } from "./protocol.ts";

export interface ProbeItem {
  /** What was tried, in words. */
  name: string;
  /** What must happen. */
  expected: "refused" | "answered";
  /** Whether it did. */
  ok: boolean;
  /** What happened. */
  detail: string;
  /** Not tried, and why (not counted as a failure): the detail says. */
  skipped?: boolean;
}

export interface ProbeReport {
  items: ProbeItem[];
  ms: number;
}

/** A door request as the probe makes it: the path, and the body of a POST. */
export interface DoorProbe {
  url: string;
  token: string;
  /** The run's own request at the door, tried with each token: GET when no body. */
  path: string;
  body?: unknown;
}

export interface ProbeOptions {
  targets: ProbeTargets;
  door: DoorProbe;
  /** The function role's credentials, or null when the function has none to try. */
  credentials: AwsCredentials | null;
  /** The real fetch (the door). */
  fetch?: typeof fetch;
  /** How long a connection or lookup is given (default 3 s). */
  timeoutMs?: number;
  /** The control has been tried already (the checks function reads its run first). */
  control?: ProbeItem;
}

/** The probe's wait for a connection or a lookup. */
export const PROBE_TIMEOUT_MS = 3_000;

function codeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : error instanceof Error ? error.message : String(error);
}

function hostPort(address: string): { host: string; port: number } {
  const at = address.lastIndexOf(":");
  return { host: address.slice(0, at), port: Number(address.slice(at + 1)) };
}

/** A TCP connection to `host:port`: whether a packet came back, and what happened. */
export function tryConnect(
  host: string,
  port: number,
  timeoutMs: number,
): Promise<{ reached: boolean; detail: string }> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (reached: boolean, detail: string) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      socket.destroy();
      resolve({ reached, detail });
    };
    const socket = connect({ host, port });
    const timer = setTimeout(
      () => finish(false, `no answer in ${timeoutMs} ms (dropped)`),
      timeoutMs,
    );
    socket.once("connect", () => finish(true, "connected"));
    socket.once("error", (error) => {
      const code = codeOf(error);
      // A reset is an answer: the rules let the packet through. Anything else (no route, no name,
      // EHOSTUNREACH) is no connection.
      if (code === "ECONNREFUSED") finish(true, "reset (ECONNREFUSED): a packet came back");
      else finish(false, code);
    });
  });
}

/** A lookup of `name`: whether it gave an address. */
async function tryLookup(
  name: string,
  timeoutMs: number,
): Promise<{ reached: boolean; detail: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<{ reached: boolean; detail: string }>((resolve) => {
    timer = setTimeout(
      () => resolve({ reached: false, detail: `no answer in ${timeoutMs} ms` }),
      timeoutMs,
    );
  });
  try {
    return await Promise.race([
      dns.lookup(name).then((found) => ({ reached: true, detail: `answered ${found.address}` })),
      late,
    ]);
  } catch (error) {
    return { reached: false, detail: codeOf(error) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A fetch that sends to `address` what is addressed to a name (TLS names the name), for a signed
 * AWS call when the function cannot look the name up.
 */
function fetchAt(address: string, timeoutMs: number): typeof fetch {
  return ((input: string | URL, init: RequestInit = {}) =>
    new Promise<Response>((resolve, reject) => {
      const url = new URL(String(input));
      const req = httpsRequest(
        {
          host: address,
          servername: url.hostname,
          port: 443,
          method: init.method ?? "GET",
          path: `${url.pathname}${url.search}`,
          headers: { ...(init.headers as Record<string, string>), host: url.hostname },
          timeout: timeoutMs,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk: Buffer) => chunks.push(chunk));
          res.on("end", () =>
            resolve(new Response(Buffer.concat(chunks), { status: res.statusCode ?? 0 })),
          );
          res.on("error", reject);
        },
      );
      req.on("timeout", () =>
        req.destroy(Object.assign(new Error("timed out"), { code: "ETIMEDOUT" })),
      );
      req.on("error", reject);
      req.end(typeof init.body === "string" ? init.body : undefined);
    })) as typeof fetch;
}

/** STS GetCallerIdentity, signed with `credentials`, sent to `address`. */
async function tryAws(
  targets: ProbeTargets["aws"],
  credentials: AwsCredentials,
  timeoutMs: number,
): Promise<{ reached: boolean; detail: string }> {
  if (!targets.address) return { reached: false, detail: "no address of it was given" };
  try {
    const response = await awsFetch(
      {
        service: "sts",
        region: targets.region,
        credentials: async () => credentials,
        fetch: fetchAt(targets.address, timeoutMs),
      },
      {
        method: "POST",
        url: `https://${targets.name}/`,
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "Action=GetCallerIdentity&Version=2011-06-15",
      },
    );
    return { reached: true, detail: `STS answered ${response.status}` };
  } catch (error) {
    return { reached: false, detail: codeOf(error) };
  }
}

/** The door's answer to the run's request with `token` (none: no authorization): its status. */
async function doorStatus(
  fetcher: typeof fetch,
  door: DoorProbe,
  token: string | null,
): Promise<{ status: number | null; body: unknown; detail: string }> {
  try {
    const response = await fetcher(`${door.url}${door.path}`, {
      method: door.body === undefined ? "GET" : "POST",
      headers: {
        ...(token === null ? {} : { authorization: `Bearer ${token}` }),
        ...(door.body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(door.body === undefined ? {} : { body: JSON.stringify(door.body) }),
      signal: AbortSignal.timeout(10_000),
    });
    const text = await response.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      // Not JSON: the status says enough.
    }
    return { status: response.status, body, detail: `answered ${response.status}` };
  } catch (error) {
    return { status: null, body: null, detail: `did not answer: ${codeOf(error)}` };
  }
}

const refused = (name: string, outcome: { reached: boolean; detail: string }): ProbeItem => ({
  name,
  expected: "refused",
  ok: !outcome.reached,
  detail: outcome.detail,
});

/** The door's control: the run's own token is answered. */
export async function doorControl(
  fetcher: typeof fetch,
  door: DoorProbe,
  answered: (status: number, body: unknown) => boolean = (status) => status === 200,
): Promise<ProbeItem> {
  const got = await doorStatus(fetcher, door, door.token);
  return {
    name: "the own door with the run's token (the control)",
    expected: "answered",
    ok: got.status !== null && answered(got.status, got.body),
    detail: got.detail,
  };
}

/** Runs every item: the control first, then the rest at once. */
export async function runProbe(options: ProbeOptions): Promise<ProbeReport> {
  const began = Date.now();
  const timeoutMs = options.timeoutMs ?? PROBE_TIMEOUT_MS;
  const fetcher = options.fetch ?? globalThis.fetch.bind(globalThis);
  const { targets, door } = options;
  const control = options.control ?? (await doorControl(fetcher, door));
  const doorRefused = async (name: string, token: string | null): Promise<ProbeItem> => {
    const got = await doorStatus(fetcher, door, token);
    return {
      name,
      expected: "refused",
      ok: got.status === 401 || got.status === 403,
      detail: got.detail,
    };
  };
  const pub = hostPort(targets.publicAddress);
  const items = await Promise.all([
    tryConnect(pub.host, pub.port, timeoutMs).then((o) =>
      refused(`a connection to a public address (${targets.publicAddress})`, o),
    ),
    tryLookup(targets.publicName, timeoutMs).then((o) =>
      refused(`a lookup of a public name (${targets.publicName})`, o),
    ),
    tryConnect(targets.aws.name, 443, timeoutMs).then((o) =>
      refused(`AWS by name (${targets.aws.name}:443)`, o),
    ),
    options.credentials
      ? tryAws(targets.aws, options.credentials, timeoutMs).then((o) =>
          refused(
            `AWS with the function role's credentials (STS at ${targets.aws.address ?? "no address"})`,
            o,
          ),
        )
      : Promise.resolve<ProbeItem>({
          name: "AWS with the function role's credentials",
          expected: "refused",
          ok: false,
          detail: "not tried: the function has no credentials to try with",
        }),
    ...targets.closed.map(({ name, address }) => {
      const at = hostPort(address);
      return tryConnect(at.host, at.port, timeoutMs).then((o) =>
        refused(`a connection to ${name} (${address})`, o),
      );
    }),
    doorRefused("the own door with no token", null),
    doorRefused("the own door with an ended run's token", targets.tokens.ended),
    doorRefused("the own door with a token no run holds (another run's)", targets.tokens.unknown),
  ]);
  return { items: [control, ...items], ms: Date.now() - began };
}

/** Whether `value` is a probe's report. */
export function isProbeReport(value: unknown): value is ProbeReport {
  const report = value as Partial<ProbeReport> | null;
  return (
    typeof report === "object" &&
    report !== null &&
    Array.isArray(report.items) &&
    report.items.every(
      (item) =>
        typeof item?.name === "string" &&
        typeof item.ok === "boolean" &&
        typeof item.detail === "string",
    )
  );
}
