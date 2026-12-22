// What the host and the sandbox function say to each other (stage 69, ADR 1310 decision 18). The
// same in the deployed function (Lambda's invocation and answer) and in the local sandbox (a child
// process's messages), so a run behaves the same in both.
//
// One invocation is one call of one method of the code's entrypoint. The host sends it and waits;
// the function answers with what the method returned or threw. Everything about the run travels
// in the invocation (the method's arguments) or stays in the host (the run's host object, reached
// through the door with the run's token).
//
// The door (src/host/door.ts) is a listener in the host process that invoked the function:
//   GET  <door>/code   the code of the invocation's key, when the function does not have it
//   POST <door>/call   { target, method, args }: a method call on one of the run's host objects
// each with `authorization: Bearer <token>`. The token names one run in that process and dies
// when the run ends or passes its deadline.
//
// Values cross as JSON (the invocation and the answer are Lambda's JSON payloads; the door speaks
// JSON too): `undefined` is dropped, a Date becomes its string, a Map or a Set an empty object.

/** The protocol's version; a function refuses an invocation of another. */
export const PROTOCOL_VERSION = 1;

/** Code: ES modules by path, and which is the entry. */
export interface FunctionCode {
  mainModule: string;
  modules: Record<string, string>;
}

/** An argument that is one of the run's host objects, by its index among them. */
export interface TargetRef {
  __cosTarget: number;
}

export interface Invocation {
  v: typeof PROTOCOL_VERSION;
  /**
   * The code's key (ADR 0043's stable id, with the client in it on a host of many clients): the
   * same key is the same code, which the function may still have loaded. Null for throwaway code,
   * which is then in `code` and is never kept.
   */
  key: string | null;
  /** Throwaway code (a Code Mode script), carried in the invocation. Only with `key: null`. */
  code?: FunctionCode;
  /** The entrypoint's export name; null for the default export. */
  entrypoint: string | null;
  method: string;
  /** The method's arguments, each host object a TargetRef. */
  args: unknown[];
  /** Where the run's host is, and the run's token. */
  door: { url: string; token: string };
  /**
   * The run's limit: past it (and a margin) the function ends the run's process and answers that
   * the run was stopped. The host's own timer ends the run first.
   */
  limitMs?: number;
  /**
   * The code is the platform's own and runs no code of a client's (the type checker): it is kept
   * loaded in the function's own process between runs. Every other run starts in a new process.
   */
  ours?: boolean;
}

/** What the probe tries, as the host names it. */
export interface ProbeTargets {
  /** A public address and port: `1.1.1.1:443`. */
  publicAddress: string;
  /** A public name, looked up. */
  publicName: string;
  /** AWS's STS in the region: its name, and an address of it as the host looked it up. */
  aws: { region: string; name: string; address: string | null };
  /** Addresses the function must not reach (`address:port`), each by what it is. */
  closed: { name: string; address: string }[];
  /** For the door: a token of a run that has ended, and one no run holds. */
  tokens: { ended: string; unknown: string };
}

/** Whether `value` is a probe's targets. */
export function isProbeTargets(value: unknown): value is ProbeTargets {
  const t = value as Partial<ProbeTargets> | null;
  return (
    typeof t === "object" &&
    t !== null &&
    typeof t.publicAddress === "string" &&
    /:\d+$/.test(t.publicAddress) &&
    typeof t.publicName === "string" &&
    typeof t.aws?.name === "string" &&
    typeof t.aws.region === "string" &&
    Array.isArray(t.closed) &&
    t.closed.every((c) => typeof c?.name === "string" && /:\d+$/.test(String(c.address))) &&
    typeof t.tokens?.ended === "string" &&
    typeof t.tokens.unknown === "string"
  );
}

/**
 * The boundary probe (stage 69 step 7, src/probe.ts): an invocation the host makes to prove the
 * function's network rules from inside it. Run in the function's own process; answered as
 * `{ ok: true, value: <the probe's report> }`. Only the host's role invokes a function, so only
 * the host starts one.
 */
export interface ProbeInvocation {
  v: typeof PROTOCOL_VERSION;
  probe: ProbeTargets;
  /** The run's door and token: the control. */
  door: { url: string; token: string };
  /** Not a run's limit: the probe bounds its own waits. */
  limitMs?: undefined;
}

/** Whether `value` is a probe invocation of this protocol. */
export function isProbeInvocation(value: unknown): value is ProbeInvocation {
  const v = value as Partial<ProbeInvocation> | null;
  return (
    typeof v === "object" &&
    v !== null &&
    v.v === PROTOCOL_VERSION &&
    isProbeTargets(v.probe) &&
    typeof v.door?.url === "string" &&
    typeof v.door?.token === "string"
  );
}

/** An error as it crosses: what the host rebuilds and throws. */
export interface WireError {
  name: string;
  message: string;
  code?: string;
}

/** The function's answer to one invocation. */
export type Answer =
  | { ok: true; value?: unknown; cold: boolean }
  | { ok: false; error: WireError; cold: boolean };

/** A door's answer to a host call. */
export type CallAnswer = { ok: true; value?: unknown } | { ok: false; error: WireError };

/** The door's paths. */
export const DOOR_CODE_PATH = "/code";
export const DOOR_CALL_PATH = "/call";

/** Whether `value` is a TargetRef. */
export function isTargetRef(value: unknown): value is TargetRef {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { __cosTarget?: unknown }).__cosTarget === "number"
  );
}

/** An error as it crosses. */
export function wireError(error: unknown): WireError {
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code;
    return {
      name: error.name,
      message: error.message,
      ...(typeof code === "string" ? { code } : {}),
    };
  }
  return { name: "Error", message: String(error) };
}

/** The Error a WireError stands for. */
export function rebuiltError(error: WireError): Error {
  const out = new Error(error.message);
  out.name = error.name;
  if (error.code) (out as { code?: string }).code = error.code;
  return out;
}

// ---- The checks function (stage 69 step 8, ADR 1310 decision 26) --------------------------------
//
// The builder's checks run in a function of their own, built from the checks image (apps/checks),
// one invocation per check run. The host invokes it with the run's door and token and nothing
// else; the function reads the run through the door and posts its answer there:
//   GET  <door>/checks   the run: the extensions to check (their files and what they declare)
//   POST <door>/checks   the answer (the tests', the screens', the time)
// each with `authorization: Bearer <token>`, each at most once a run. The token dies when the
// answer is in, or at the run's deadline: past it the run can post nothing.

/** The checks protocol's version; the checks function refuses an invocation of another. */
export const CHECKS_PROTOCOL_VERSION = 1;

export interface ChecksInvocation {
  v: typeof CHECKS_PROTOCOL_VERSION;
  checks: true;
  /** Where the run is read and answered, and the run's token. */
  door: { url: string; token: string };
  /** How long the checks may take in the function: past it the job is killed and says so. */
  deadlineMs: number;
  /**
   * The boundary probe in place of a check run (stage 69 step 7): the run's read is the probe's
   * targets (src/probe.ts), and its answer the probe's report.
   */
  probe?: true;
}

/** The door's path for a check run. */
export const DOOR_CHECKS_PATH = "/checks";

/** Whether `value` is a checks invocation of this protocol. */
export function isChecksInvocation(value: unknown): value is ChecksInvocation {
  const v = value as Partial<ChecksInvocation> | null;
  return (
    typeof v === "object" &&
    v !== null &&
    v.v === CHECKS_PROTOCOL_VERSION &&
    v.checks === true &&
    typeof v.door?.url === "string" &&
    typeof v.door?.token === "string" &&
    typeof v.deadlineMs === "number" &&
    v.deadlineMs > 0
  );
}
