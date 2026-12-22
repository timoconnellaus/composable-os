// `cos fleet check` (stage 69 step 7, criteria 2, 3 and 10, ADR 1310 decision 18): the sandbox's
// boundary proved on a deployed fleet. One SSM command on the box asks the fleet's worker process,
// inside its container (`docker exec … cos boundary-check`), to run the check
// (apps/app/src/node/boundary.ts):
//
// - from inside one client's sandbox function and from inside the checks function, the probe
//   (apps/sandbox/src/probe.ts): a public address, a public name, AWS by name and with the role's
//   credentials, the box's public and private web listeners, Postgres and the other fleet's doors
//   must not connect; the own door with no token, an ended run's token and a token no run holds
//   must be refused, and with the run's own token must answer;
// - from the host role's credentials: its own functions may be invoked (a dry run), the other
//   fleet's may not, and no function may be read, changed or created;
// - the conformance suite through the client's deployed function, against what was recorded.
//
// The worker holds the door the functions reach, so the probe runs as a real run of it. The box
// script adds the box's public address (the instance metadata, which only the box reaches, not
// its containers) and packs the report as an operator call's answer is packed.
import {
  type Deployment,
  deploymentParameterName,
  readDeployment,
  sandboxFunctionName,
} from "../deployment-contract.ts";
import { boxScript, PACKED_RESULT_LINE, shellQuote } from "./box.ts";
import {
  type AwsFleetContext,
  boxFailure,
  clientsOf,
  FleetDeployError,
  readFleetRelease,
} from "./engine.ts";
import { openFleet } from "./fleet-ops.ts";
import { inflatePacked } from "./operator.ts";

/** One thing tried, as the worker reports it. */
export interface BoundaryItem {
  name: string;
  expected: "refused" | "answered";
  ok: boolean;
  detail: string;
  /** Not tried, and why (the detail): not a failure. */
  skipped?: boolean;
}

export interface BoundarySection {
  name: string;
  items: BoundaryItem[];
}

/** What `cos fleet check` reports. */
export interface FleetBoundaryReport {
  name: string;
  client: string;
  sections: BoundarySection[];
  /** What the box said beside the report (an item it could not add). */
  notes: string[];
}

/** What the worker is asked (apps/app/src/node/boundary.ts BoundaryRequest). */
export interface BoundaryRequest {
  client?: string;
  publicAddress?: string;
  publicName?: string;
  closed: { name: string; address: string }[];
  other: { sandbox: string; checks: string; note?: string } | null;
  conformance?: boolean;
}

/** Whether every item held (a skipped item is not a failure). */
export function boundaryPassed(report: Pick<FleetBoundaryReport, "sections">): boolean {
  return report.sections.every((s) => s.items.every((i) => i.ok || i.skipped === true));
}

/** The worker's container of a fleet (box.ts unitFile). */
const workerContainer = (name: string) => `${name}-worker`;

/**
 * The box's half: the request given the box's public listener, sent to the worker inside its
 * container, its report packed on the result line with what the box noted.
 */
export function boundaryCheckScript(
  name: string,
  deployment: Pick<Deployment, "ports">,
  request: BoundaryRequest,
): string {
  const config = {
    request,
    container: workerContainer(name),
    webPort: deployment.ports.web,
  };
  return boxScript(
    "boundary check",
    `
container=${shellQuote(workerContainer(name))}
[ "$(docker inspect -f '{{.State.Running}}' "$container" 2>/dev/null || true)" = "true" ] || {
  echo "the fleet's worker ($container) is not running on the box"
  exit 3
}
python3 - <<'PY'
import base64, json, subprocess, sys, urllib.request, zlib
config = json.loads(${JSON.stringify(JSON.stringify(config))})
request = config["request"]
notes = []
public = ""
try:
    token = urllib.request.urlopen(urllib.request.Request(
        "http://169.254.169.254/latest/api/token", method="PUT",
        headers={"X-aws-ec2-metadata-token-ttl-seconds": "60"}), timeout=2).read().decode()
    public = urllib.request.urlopen(urllib.request.Request(
        "http://169.254.169.254/latest/meta-data/public-ipv4",
        headers={"X-aws-ec2-metadata-token": token}), timeout=2).read().decode().strip()
except Exception as error:
    notes.append("the box's public address was not read (%s): its public listener was not tried" % error)
if public:
    request["closed"].insert(0, {"name": "the box's public listener", "address": "%s:%d" % (public, config["webPort"])})
done = subprocess.run(
    ["docker", "exec", "-i", config["container"], "node", "/app/apps/app/node/cos.mjs", "boundary-check"],
    input=json.dumps(request).encode(), capture_output=True, timeout=1500)
if done.returncode != 0:
    sys.stdout.write(done.stderr.decode(errors="replace")[-4000:])
    print("the worker's boundary check ended %d" % done.returncode)
    sys.exit(3)
raw = json.dumps({"report": json.loads(done.stdout), "notes": notes}).encode()
print("${PACKED_RESULT_LINE}" + base64.b64encode(zlib.compress(raw, 9)).decode())
PY
`,
  );
}

/** The other fleet on the box: its doors and functions, or null when it is not installed. */
async function otherFleet(
  context: AwsFleetContext,
  other: string,
): Promise<{ deployment: Deployment; client: string | null } | null> {
  const { ssm } = clientsOf(context);
  if ((await ssm.getParameter(deploymentParameterName(other))) === null) return null;
  const deployment = await readDeployment((p) => ssm.getParameter(p), {
    name: other,
    region: context.api.region,
  });
  const record = await readFleetRelease(ssm, other);
  return { deployment, client: Object.keys(record?.sandbox ?? {}).sort()[0] ?? null };
}

export interface FleetCheckOptions {
  /** Whose sandbox function (default: the worker's first client with a version). */
  client?: string;
  /** The other fleet on the box (`<host id>-live` for staging); null when there is none. */
  other: string | null;
  /** Run the conformance suite (default yes). */
  conformance?: boolean;
}

/** `cos fleet check`: the boundary check on the box, its report. Reads and changes nothing. */
export async function checkFleetBoundary(
  context: AwsFleetContext,
  name: string,
  options: FleetCheckOptions,
): Promise<FleetBoundaryReport> {
  const fleet = await openFleet(context, name);
  const d = fleet.deployment;
  const client = options.client;
  if (client !== undefined && fleet.record.sandbox[client] === undefined) {
    throw new FleetDeployError("check", [
      `${client} has no sandbox function in ${name}'s release (it has ${Object.keys(fleet.record.sandbox).join(", ") || "none"}): cos client add makes one`,
    ]);
  }
  const notes: string[] = [];
  const other = options.other ? await otherFleet(context, options.other) : null;
  if (options.other && !other) {
    notes.push(`${options.other} is not installed: no other fleet's doors or functions to try`);
  }
  const closed = [
    {
      name: "the box's web listener on its private address",
      address: `${d.box.privateAddress}:${d.ports.web}`,
    },
    { name: "the fleet's Postgres", address: `${d.box.privateAddress}:${d.ports.postgres}` },
  ];
  if (other) {
    const o = other.deployment;
    closed.push(
      {
        name: `${options.other}'s web door`,
        address: `${o.box.privateAddress}:${o.ports.doors.web}`,
      },
      {
        name: `${options.other}'s worker door`,
        address: `${o.box.privateAddress}:${o.ports.doors.worker}`,
      },
    );
  }
  const request: BoundaryRequest = {
    ...(client ? { client } : {}),
    closed,
    other: other
      ? {
          sandbox: sandboxFunctionName(other.deployment, other.client ?? "cos-boundary-check"),
          checks: other.deployment.checks.functionName,
          ...(other.client
            ? {}
            : { note: `${options.other} has no client: a name under its prefix` }),
        }
      : null,
    ...(options.conformance === false ? { conformance: false } : {}),
  };
  context.log(`Checking ${name}'s sandbox boundary from its worker on the box`);
  const run = await fleet.clients.ssm.run(d.box.instanceId, boundaryCheckScript(name, d, request), {
    comment: "cos fleet: boundary check",
    timeoutSeconds: 1800,
    pollMs: context.pollMs ?? 2000,
  });
  const line = run.stdout
    .split("\n")
    .reverse()
    .find((l) => l.startsWith(PACKED_RESULT_LINE));
  if (!run.ok || !line) throw boxFailure("check", run);
  let answer: { report: { client: string; sections: BoundarySection[] }; notes: string[] };
  try {
    answer = JSON.parse(await inflatePacked(line.slice(PACKED_RESULT_LINE.length)));
  } catch {
    throw new FleetDeployError("check", ["the worker's report could not be read"]);
  }
  return {
    name,
    client: answer.report.client,
    sections: answer.report.sections,
    notes: [...notes, ...answer.notes],
  };
}
