// One check run in the checks function (stage 69 step 8, ADR 1310 decision 26): what the function
// does with an invocation. The invocation carries the door of the host process that invoked it,
// the run's token and the deadline, and nothing of the run itself: the function reads the run's
// extensions from the door, runs the checks in a job of their own (supervise.ts: a process group,
// killed at the deadline with everything it started), and posts the answer to the door. A token
// that has ended (the host gave up) is refused there, and the run's answer goes nowhere.
//
// The function's own process never runs an extension's code: it reads the request and the answer.
import type { AwsCredentials } from "@composable-os/aws";
import { doorControl, runProbe } from "@composable-os/sandbox/probe";
import {
  type ChecksInvocation,
  isChecksInvocation,
  isProbeTargets,
} from "@composable-os/sandbox/protocol";
import { badRequest, type ChecksAnswer, type SandboxExtension } from "./run.ts";
import { type RunOptions, runChecks } from "./supervise.ts";

/** How long the door has to give the run, and to take its answer. */
const DOOR_TIMEOUT_MS = 30_000;

export interface CheckRunResult {
  /** Whether the answer was taken by the door. */
  ok: boolean;
  /** Why not, in words (the function's log line; never a file's text). */
  message?: string;
  ms: number;
}

export interface HandleOptions {
  fetch?: typeof fetch;
  /** The run's checks (tests stand in for the job). */
  run?: (extensions: readonly SandboxExtension[], options: RunOptions) => Promise<ChecksAnswer>;
  /** Passed on to the job (where runs write, the job's command). */
  runOptions?: Omit<RunOptions, "deadlineMs">;
  /** The function role's credentials, for the boundary probe's signed call alone. */
  probeCredentials?: AwsCredentials | null;
}

const doorUrl = (invocation: ChecksInvocation) =>
  `${invocation.door.url.replace(/\/$/, "")}/checks`;

/** One invocation of the checks function: read the run, check it, post the answer. */
export async function handleCheckRun(
  event: unknown,
  options: HandleOptions = {},
): Promise<CheckRunResult> {
  const began = Date.now();
  const done = (ok: boolean, message?: string): CheckRunResult => ({
    ok,
    ...(message ? { message } : {}),
    ms: Date.now() - began,
  });
  if (!isChecksInvocation(event)) return done(false, "Not a checks invocation of this version");
  const doFetch = options.fetch ?? fetch;
  if (event.probe === true) return handleProbe(event, doFetch, options, done);
  const headers = { authorization: `Bearer ${event.door.token}` };
  let input: unknown;
  try {
    const response = await doFetch(doorUrl(event), {
      headers,
      signal: AbortSignal.timeout(DOOR_TIMEOUT_MS),
    });
    if (!response.ok) return done(false, `The door refused the run's read (${response.status})`);
    input = await response.json();
  } catch (error) {
    return done(false, `The door did not answer: ${(error as Error).message}`);
  }
  const bad = badRequest(input);
  const answer: unknown = bad
    ? { error: `Not a checks request: ${bad}` }
    : await (options.run ?? runChecks)((input as { extensions: SandboxExtension[] }).extensions, {
        ...options.runOptions,
        deadlineMs: event.deadlineMs,
      }).catch((error: unknown) => ({ error: (error as Error).message }));
  try {
    const response = await doFetch(doorUrl(event), {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify(answer),
      signal: AbortSignal.timeout(DOOR_TIMEOUT_MS),
    });
    if (!response.ok) return done(false, `The door refused the answer (${response.status})`);
  } catch (error) {
    return done(false, `The door did not take the answer: ${(error as Error).message}`);
  }
  return bad ? done(false, `Not a checks request: ${bad}`) : done(true);
}

/**
 * The boundary probe in place of a check run (stage 69 step 7): the run's read is the probe's
 * targets and the control (the own door with the run's token), the probe runs in this process with
 * its real network, and its report is the run's answer. No extension's code is read or run.
 */
async function handleProbe(
  event: ChecksInvocation,
  doFetch: typeof fetch,
  options: HandleOptions,
  done: (ok: boolean, message?: string) => CheckRunResult,
): Promise<CheckRunResult> {
  const door = { url: event.door.url.replace(/\/$/, ""), token: event.door.token, path: "/checks" };
  let targets: unknown = null;
  const control = await doorControl(doFetch, door, (status, body) => {
    targets = body;
    return status === 200;
  });
  if (!control.ok) return done(false, `The door refused the probe's read (${control.detail})`);
  if (!isProbeTargets(targets)) return done(false, "The door gave no probe targets");
  const report = await runProbe({
    targets,
    door,
    control,
    credentials: options.probeCredentials ?? null,
    fetch: doFetch,
  });
  try {
    const response = await doFetch(doorUrl(event), {
      method: "POST",
      headers: { authorization: `Bearer ${event.door.token}`, "content-type": "application/json" },
      body: JSON.stringify(report),
      signal: AbortSignal.timeout(DOOR_TIMEOUT_MS),
    });
    if (!response.ok)
      return done(false, `The door refused the probe's report (${response.status})`);
  } catch (error) {
    return done(false, `The door did not take the probe's report: ${(error as Error).message}`);
  }
  return done(true);
}
