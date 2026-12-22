// The boundary check on the box (stage 69 step 7, criteria 2, 3 and 10, ADR 1310 decision 18): what
// `cos fleet check` asks the fleet's worker process to run. The worker holds a door the sandbox
// functions can reach (its port is one the fleet's sandbox security group may call) and the host
// role's credentials, so it is the one place that can start the probe as a real run, ask Lambda as
// the host, and run the conformance suite through a client's deployed function.
//
// It is asked on a Unix socket inside the worker's container (`BOUNDARY_SOCKET`), which only a
// process in that container reaches: `cos fleet check` reaches it with `docker exec` through SSM
// (root on the box), never through the door or the web port. One check at a time.
//
// The report has four sections: the probe from inside the client's sandbox function, the probe
// from inside the checks function, the host role's Lambda permissions, and the conformance suite.
import { promises as dns } from "node:dns";
import { rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { Sandbox } from "@composable-os/db/sandbox";
import type {
  ChecksInvoker,
  Door,
  Invoker,
  PermissionTargets,
  ProbeItem,
  ProbeOutcome,
  ProbeRequest,
} from "@composable-os/sandbox";
import {
  checkHostPermissions,
  probeChecksFunction,
  probeSandboxFunction,
} from "@composable-os/sandbox";

/**
 * Where the worker listens for a boundary check, inside its container. node/cos.mjs's
 * `boundary-check` names the same path.
 */
export const BOUNDARY_SOCKET = "/tmp/cos-boundary-check.sock";

/** What `cos fleet check` asks (the box script adds the box's public listener). */
export interface BoundaryRequest {
  /** Whose sandbox function to probe and run the suite in; default the first with a version. */
  client?: string;
  /** A public address and port (default 1.1.1.1:443). */
  publicAddress?: string;
  /** A public name to look up (default example.com). */
  publicName?: string;
  /** Addresses on the box the functions must not reach, by what they are. */
  closed: { name: string; address: string }[];
  /** The other fleet's functions, which the host's role must not invoke; null when none. */
  other: { sandbox: string; checks: string; note?: string } | null;
  /** Run the conformance suite (default yes). */
  conformance?: boolean;
}

export interface BoundarySection {
  name: string;
  items: ProbeItem[];
}

export interface BoundaryReport {
  client: string;
  sections: BoundarySection[];
}

/** What the worker's sandbox gives the check. */
export interface BoundaryParts {
  door: Door;
  region: string;
  /** Each client's function and the version the release published. */
  functionPrefix: string;
  versions: Readonly<Record<string, string>>;
  invokerFor: (client: string) => Invoker;
  /** The Sandbox port of a client's function (the conformance suite runs through it). */
  sandboxFor: (client: string) => Sandbox;
  checks: { functionName: string; version: string; invoker: ChecksInvoker } | null;
  /** The host role's Lambda permissions (criterion 10). */
  permissions: (targets: Omit<PermissionTargets, "region" | "credentials">) => Promise<ProbeItem[]>;
  /** The conformance suite, per case. */
  conformance: (
    sandbox: Sandbox,
    tag: string,
  ) => Promise<{ name: string; ok: boolean; detail: string }[]>;
  /** A name's address (the worker can look names up; the functions cannot). */
  lookup?: (name: string) => Promise<string | null>;
  /** How long the checks function's probe is waited for. */
  checksWaitMs?: number;
}

async function lookupAddress(name: string): Promise<string | null> {
  try {
    return (await dns.lookup(name, { family: 4 })).address;
  } catch {
    return null;
  }
}

function section(name: string, outcome: ProbeOutcome): BoundarySection {
  return outcome.ok
    ? { name, items: outcome.report.items }
    : {
        name,
        items: [{ name: "the probe ran", expected: "answered", ok: false, detail: outcome.reason }],
      };
}

/** Runs the whole check. */
export async function runBoundaryCheck(
  parts: BoundaryParts,
  request: BoundaryRequest,
): Promise<BoundaryReport> {
  const clients = Object.keys(parts.versions).sort();
  const client = request.client ?? clients[0];
  if (!client) {
    throw new Error("No client of this fleet has a sandbox function yet: cos client add one first");
  }
  const version = Object.hasOwn(parts.versions, client) ? parts.versions[client] : undefined;
  if (!version) {
    throw new Error(
      `${client} has no sandbox function in this release (it has ${clients.join(", ") || "none"})`,
    );
  }
  const functionName = `${parts.functionPrefix}-${client}`;
  const awsName = `sts.${parts.region}.amazonaws.com`;
  const targets: ProbeRequest = {
    publicAddress: request.publicAddress ?? "1.1.1.1:443",
    publicName: request.publicName ?? "example.com",
    aws: {
      region: parts.region,
      name: awsName,
      address: await (parts.lookup ?? lookupAddress)(awsName),
    },
    closed: request.closed,
  };
  const [sandbox, checks, permissions] = await Promise.all([
    probeSandboxFunction({ door: parts.door, invoker: parts.invokerFor(client), targets }).then(
      (outcome) => section(`from inside the sandbox function ${functionName}:${version}`, outcome),
    ),
    parts.checks
      ? probeChecksFunction({
          door: parts.door,
          invoker: parts.checks.invoker,
          targets,
          ...(parts.checksWaitMs ? { waitMs: parts.checksWaitMs } : {}),
        }).then((outcome) =>
          section(
            `from inside the checks function ${parts.checks?.functionName}:${parts.checks?.version}`,
            outcome,
          ),
        )
      : Promise.resolve<BoundarySection>({
          name: "from inside the checks function",
          items: [
            {
              name: "the probe ran",
              expected: "answered",
              ok: true,
              skipped: true,
              detail: "not tried: the release published no checks function",
            },
          ],
        }),
    parts
      .permissions({
        own: {
          sandbox: { functionName, qualifier: version },
          checks: parts.checks
            ? { functionName: parts.checks.functionName, qualifier: parts.checks.version }
            : null,
        },
        other: request.other,
        createName: `${parts.functionPrefix}-cos-boundary-check`,
      })
      .then((items) => ({ name: "the host role's Lambda permissions", items })),
  ]);
  const sections = [sandbox, checks, permissions];
  if (request.conformance !== false) {
    const items = await parts.conformance(parts.sandboxFor(client), `boundary-${Date.now()}`);
    sections.push({
      name: `the conformance suite through ${functionName}:${version}`,
      items: items.map((item) => ({ ...item, expected: "answered" as const })),
    });
  }
  return { client, sections };
}

/** The parts from the host's own: its credentials ask Lambda for criterion 10. */
export function hostPermissions(
  region: string,
  credentials: PermissionTargets["credentials"],
): BoundaryParts["permissions"] {
  return (targets) => checkHostPermissions({ ...targets, region, credentials });
}

export interface BoundaryServer {
  close(): Promise<void>;
}

/**
 * Serves `check` on `socket`: `POST /` of a BoundaryRequest, answered 200 with the report or 500
 * with `{ error }`. One check at a time; another while one runs is refused (409).
 */
export function serveBoundaryCheck(
  socket: string,
  check: (request: BoundaryRequest) => Promise<BoundaryReport>,
): BoundaryServer {
  rmSync(socket, { force: true });
  let busy = false;
  const server: Server = createServer((request, response) => {
    const answer = (status: number, body: unknown) => {
      const text = JSON.stringify(body);
      response.writeHead(status, {
        "content-type": "application/json",
        "content-length": Buffer.byteLength(text),
      });
      response.end(text);
    };
    if (request.method !== "POST") return answer(405, { error: "POST only" });
    if (busy) return answer(409, { error: "A boundary check is running" });
    busy = true;
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      void (async () => {
        try {
          const asked = JSON.parse(Buffer.concat(chunks).toString("utf8")) as BoundaryRequest;
          if (!asked || !Array.isArray(asked.closed))
            throw new Error("Not a boundary check request");
          answer(200, await check(asked));
        } catch (error) {
          answer(500, { error: error instanceof Error ? error.message : String(error) });
        } finally {
          busy = false;
        }
      })();
    });
  });
  server.on("error", (error) => console.error("cos-host: the boundary check's socket:", error));
  server.listen(socket);
  server.unref();
  return {
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          rmSync(socket, { force: true });
          resolve();
        });
        server.closeAllConnections();
      }),
  };
}
