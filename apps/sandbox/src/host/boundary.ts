// The boundary check from the host's side (stage 69 step 7, criteria 3 and 10, ADR 1310 decision
// 18): the probe started in a client's sandbox function and in the checks function as runs of
// this process's door, and what the host's own role may do with Lambda.
//
// - The sandbox function's probe is one invocation (RequestResponse) with a run's token whose one
//   host object answers the control's call, a token of a run opened and ended just before, and a
//   token no run holds.
// - The checks function's probe is a check run (an event): it reads the probe's targets through
//   the door (the control) and posts its report there.
// - The host role's checks (criterion 10) are Lambda calls that change nothing whether allowed or
//   not: invoking as a dry run (`DryRun`: the permission is checked, nothing runs), reading a
//   function, changing one with a revision that never matches, and creating one with a role that
//   does not exist. Each refusal must be Lambda's own (403, AccessDeniedException naming the
//   Lambda action), not iam:PassRole's.
import { randomBytes } from "node:crypto";
import { type AwsCredentialProvider, awsFetch } from "@composable-os/aws";
import { isProbeReport, type ProbeItem, type ProbeReport } from "../probe.ts";
import { CHECKS_PROTOCOL_VERSION, PROTOCOL_VERSION, type ProbeTargets } from "../protocol.ts";
import type { ChecksInvoker } from "./checks.ts";
import type { Door } from "./door.ts";
import type { Invoker } from "./invoker.ts";

/** What the host names for a probe; the door's tokens are its own. */
export type ProbeRequest = Omit<ProbeTargets, "tokens">;

export type ProbeOutcome = { ok: true; report: ProbeReport } | { ok: false; reason: string };

/** How long a probe's run is open: its waits are a few seconds each, plus a cold start. */
const PROBE_RUN_MS = 120_000;

/** The door's tokens for a probe: an ended run's, and one no run holds. */
function probeTokens(door: Door): ProbeTargets["tokens"] {
  const ended = door.open({ targets: [], deadline: Date.now() + PROBE_RUN_MS });
  ended.close();
  return { ended: ended.token, unknown: randomBytes(32).toString("base64url") };
}

/** The probe in a client's sandbox function, through `invoker`. */
export async function probeSandboxFunction(options: {
  door: Door;
  invoker: Invoker;
  targets: ProbeRequest;
}): Promise<ProbeOutcome> {
  const url = await options.door.ready();
  const tokens = probeTokens(options.door);
  const run = options.door.open({
    // The control's call: what the run's one host object answers.
    targets: [{ call: async () => "the door answered" }],
    deadline: Date.now() + PROBE_RUN_MS,
  });
  try {
    const result = await options.invoker.invoke({
      v: PROTOCOL_VERSION,
      probe: { ...options.targets, tokens },
      door: { url, token: run.token },
    });
    if (!result.ok) return { ok: false, reason: result.message };
    if (!result.answer.ok) return { ok: false, reason: result.answer.error.message };
    if (!isProbeReport(result.answer.value)) {
      return { ok: false, reason: "the function answered no probe report (an older release?)" };
    }
    return { ok: true, report: result.answer.value };
  } finally {
    run.close();
  }
}

/** The probe in the checks function: a check run whose read is the targets, its answer the report. */
export async function probeChecksFunction(options: {
  door: Door;
  invoker: ChecksInvoker;
  targets: ProbeRequest;
  /** How long to wait for the report (default two minutes: a cold start and the probe). */
  waitMs?: number;
}): Promise<ProbeOutcome> {
  const waitMs = options.waitMs ?? PROBE_RUN_MS;
  const url = await options.door.ready();
  const tokens = probeTokens(options.door);
  let settle: (outcome: ProbeOutcome) => void = () => {};
  const outcome = new Promise<ProbeOutcome>((resolve) => {
    settle = resolve;
  });
  const run = options.door.open({
    targets: [],
    deadline: Date.now() + waitMs,
    checks: {
      input: async () => ({ ...options.targets, tokens }),
      answer: (value) =>
        settle(
          isProbeReport(value)
            ? { ok: true, report: value }
            : {
                ok: false,
                reason: `the checks function answered no probe report: ${JSON.stringify(value).slice(0, 300)}`,
              },
        ),
    },
  });
  const timer = setTimeout(
    () => settle({ ok: false, reason: `no report in ${Math.round(waitMs / 1000)} s` }),
    waitMs,
  );
  try {
    options.invoker
      .invoke({
        v: CHECKS_PROTOCOL_VERSION,
        checks: true,
        probe: true,
        door: { url, token: run.token },
        deadlineMs: waitMs,
      })
      .catch((error: unknown) =>
        settle({
          ok: false,
          reason: `the checks function could not be started: ${error instanceof Error ? error.message : String(error)}`,
        }),
      );
    return await outcome;
  } finally {
    clearTimeout(timer);
    run.close();
  }
}

/** The host role's Lambda permissions to check (criterion 10). */
export interface PermissionTargets {
  region: string;
  credentials: AwsCredentialProvider;
  /** The fleet's own functions, each at the version the release published. */
  own: {
    sandbox: { functionName: string; qualifier?: string };
    checks: { functionName: string; qualifier?: string } | null;
  };
  /** The other fleet's functions on the box: invoking each must be refused. */
  other: { sandbox: string; checks: string; note?: string } | null;
  /** A function name the probe asks to create (it never can be: the role does not exist). */
  createName: string;
  fetch?: typeof fetch;
  /** Lambda's origin (tests). */
  endpoint?: string;
}

/** A role ARN of an account that is no one's: CreateFunction with it never makes a function. */
const NO_ROLE = "arn:aws:iam::000000000000:role/cos-boundary-check-no-role";
/** A revision no function has: UpdateFunctionConfiguration with it never changes one. */
const NO_REVISION = "00000000-0000-0000-0000-000000000000";
/** An empty zip (its end record alone). */
const EMPTY_ZIP = "UEsFBgAAAAAAAAAAAAAAAAAAAAAAAA==";

async function lambdaCall(
  targets: PermissionTargets,
  method: string,
  path: string,
  init: { headers?: Record<string, string>; body?: unknown } = {},
): Promise<{ status: number | null; type: string; message: string }> {
  const origin = targets.endpoint ?? `https://lambda.${targets.region}.amazonaws.com`;
  try {
    const response = await awsFetch(
      {
        service: "lambda",
        region: targets.region,
        credentials: targets.credentials,
        ...(targets.fetch ? { fetch: targets.fetch } : {}),
      },
      {
        method,
        url: `${origin}${path}`,
        headers: {
          ...(init.body === undefined ? {} : { "content-type": "application/json" }),
          ...init.headers,
        },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      },
    );
    const text = await response.text().catch(() => "");
    let parsed: { Type?: unknown; __type?: unknown; Message?: unknown; message?: unknown } = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      // The status says enough.
    }
    return {
      status: response.status,
      type: String(response.headers.get("x-amzn-errortype") ?? parsed.__type ?? parsed.Type ?? ""),
      message: String(parsed.Message ?? parsed.message ?? ""),
    };
  } catch (error) {
    return {
      status: null,
      type: "",
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

const functionPath = (name: string, rest = "", qualifier?: string) =>
  `/2015-03-31/functions/${encodeURIComponent(name)}${rest}${qualifier ? `?Qualifier=${encodeURIComponent(qualifier)}` : ""}`;

function said(got: { status: number | null; type: string; message: string }): string {
  if (got.status === null) return `no answer: ${got.message}`;
  return [`${got.status}`, got.type.split(":")[0], got.message.slice(0, 200)]
    .filter(Boolean)
    .join(" ");
}

/** Lambda's own refusal of `action`: not a refusal to pass a role, not any other error. */
function refusedFor(got: { status: number | null; type: string; message: string }): boolean {
  return (
    got.status === 403 &&
    /AccessDenied/i.test(got.type || "AccessDenied") &&
    !/iam:PassRole/.test(got.message)
  );
}

/** Criterion 10, from the host role's credentials. */
export async function checkHostPermissions(targets: PermissionTargets): Promise<ProbeItem[]> {
  const dryRun = (name: string, qualifier?: string) =>
    lambdaCall(targets, "POST", functionPath(name, "/invocations", qualifier), {
      headers: { "x-amz-invocation-type": "DryRun" },
      body: {},
    });
  const allowed = async (name: string, what: string, qualifier?: string): Promise<ProbeItem> => {
    const got = await dryRun(name, qualifier);
    return {
      name: `invoke ${what} ${name}${qualifier ? `:${qualifier}` : ""} (a dry run)`,
      expected: "answered",
      ok: got.status === 204,
      detail: said(got),
    };
  };
  const refused = (name: string, got: Awaited<ReturnType<typeof lambdaCall>>): ProbeItem => ({
    name,
    expected: "refused",
    ok: refusedFor(got),
    detail: said(got),
  });
  const { own, other } = targets;
  const work: Promise<ProbeItem>[] = [
    allowed(own.sandbox.functionName, "its own sandbox function", own.sandbox.qualifier),
  ];
  if (own.checks) {
    work.push(allowed(own.checks.functionName, "its own checks function", own.checks.qualifier));
  }
  if (other) {
    for (const [what, name] of [
      ["the other fleet's sandbox function", other.sandbox],
      ["the other fleet's checks function", other.checks],
    ] as const) {
      work.push(
        dryRun(name).then((got) => {
          const item = refused(`invoke ${what} ${name} (a dry run)`, got);
          return other.note ? { ...item, detail: `${item.detail} (${other.note})` } : item;
        }),
      );
    }
  } else {
    work.push(
      Promise.resolve({
        name: "invoke the other fleet's functions",
        expected: "refused",
        ok: true,
        skipped: true,
        detail: "not tried: there is no other fleet on the box",
      }),
    );
  }
  work.push(
    lambdaCall(targets, "GET", functionPath(own.sandbox.functionName)).then((got) =>
      refused(`read a function (GetFunction ${own.sandbox.functionName})`, got),
    ),
    lambdaCall(targets, "PUT", functionPath(own.sandbox.functionName, "/configuration"), {
      body: { RevisionId: NO_REVISION, Description: "cos boundary check: never applied" },
    }).then((got) =>
      refused(`change a function (UpdateFunctionConfiguration ${own.sandbox.functionName})`, got),
    ),
    lambdaCall(targets, "POST", "/2015-03-31/functions", {
      body: {
        FunctionName: targets.createName,
        Runtime: "nodejs24.x",
        Handler: "index.handler",
        Role: NO_ROLE,
        Code: { ZipFile: EMPTY_ZIP },
      },
    }).then((got) => refused(`create a function (CreateFunction ${targets.createName})`, got)),
  );
  return Promise.all(work);
}
