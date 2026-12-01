// A carried clock (ADR 1060): a fixed past instant an invocation runs at, carried into every call
// it makes and into the tool runs those start, so a demo's history happens on its day with the
// host's windows, allowances and the packs' own tools as they were then.
//
// Its limits, each held here or where it is carried:
//   - only on a host not marked live: a staging client of a host of many clients (its stamp
//     `staging:<client>`), or a single-client deployment that says it is a test environment
//     (COS_TEST_ENVIRONMENT "true", local development); on any other it is refused, never ignored;
//   - only in the past;
//   - only the demo job sets one (`demo.step`, NestedInvocation.carriedAt); a call it makes keeps
//     it, and a tool run gets it from the host's own caller marks, never from extension code, a
//     tool's input or an API caller (pipeline.ts, extensions/tools.ts, the runner's host bridge);
//   - every audit row written under it carries the real time beside it (`origin.carried`), and a
//     system activity is created at the real time, happening on the carried day.
import { currentClientScope } from "./client-scope.ts";
import { ForbiddenError, ValidationError } from "./errors.ts";

let deployedTest = false;

/** Called once per isolate by a Worker's entry with its environment (a single client's). */
export function setDeployedTestEnvironment(env: object | null): void {
  deployedTest = (env as Record<string, unknown> | null)?.COS_TEST_ENVIRONMENT === "true";
}

/**
 * Whether the code runs for a client known not to be live: a staging client on a host of many
 * clients, or a single-client deployment marked a test environment. Anything else is live.
 */
export function onTestEnvironment(): boolean {
  const stamp = currentClientScope()?.client ?? null;
  if (stamp) return stamp.startsWith("staging:");
  return deployedTest;
}

/** Refuses a carried clock this host may not run at. */
export function checkCarriedClock(at: string, realNow: number = Date.now()): void {
  if (!onTestEnvironment()) {
    throw new ForbiddenError("A carried clock is refused on a live environment", {
      rule: "carried_clock_live",
    });
  }
  const t = Date.parse(at);
  if (!Number.isFinite(t)) throw new ValidationError("A carried clock is an instant");
  if (t > realNow) {
    throw new ValidationError("A carried clock is only ever in the past", {
      rule: "carried_clock_future",
    });
  }
}
