// The port between the operations registry and the extension runtime (ADR 0025). cos-runner
// implements it (the extension workspace Durable Object: files, git, the sandbox); cos-app
// reaches the same implementation over the RUNNER service binding. Extension operations receive
// it through the invocation context, so packages/core never imports the runtime.

import { jsonColumn } from "@composable-os/db";
import type { CustomerPrincipal, PublicPrincipal } from "../principals.ts";

/** A problem found evaluating extension source (before the manifest exists). */
export interface SourceIssue {
  code: "syntax" | "import" | "entry" | "evaluate" | "too_large" | "type";
  path: string;
  message: string;
}

export type EvaluateResult =
  | { ok: true; manifest: unknown; commit: string | null }
  | { ok: false; issues: SourceIssue[]; commit: string | null };

export interface ToolCaller {
  actor: string;
  userId: string;
  /** A staff caller's name, for the tool to record who asked (`ctx.caller`, ADR 0436). */
  name?: string;
  /**
   * Set when a customer or the public called the tool (ADR 0414): the run then acts as that
   * principal. Its operation calls go through the outside path of the pipeline, never as the
   * extension, so which records it reaches stays the host's decision. Never a practitioner: no
   * pack's tool is open to them (ADR 0581).
   */
  principal?: CustomerPrincipal | PublicPrincipal;
  /**
   * With `principal`: the caller's address key (ADR 0940), so the run's strict calls (an order
   * start, a form's answers, a code check) are counted against the same client address. A keyed
   * hash, never an address.
   */
  clientAddress?: import("../public-limits.ts").ClientAddress;
  /**
   * Set when an enrolled device holding a device role called the tool (ADR 0781): who started
   * it, for the tool to record (`ctx.caller`). The run's operation calls are the extension's, as
   * for staff, and no account is "me" in them.
   */
  device?: { deviceId: string; name: string };
  /**
   * The staff caller's pack role limit to today (ADR 0553), from the pipeline's read of the
   * account: the run's record reads and writes of these objects reach today's records only.
   */
  roleToday?: import("../pack-role-today.ts").TodayLimits;
  /** With `roleToday`: the moment of the call that took the limit; its day is the run's today. */
  roleTodayAt?: string;
  /**
   * A carried clock (ADR 1060): the past instant the calling invocation runs at, set by the host
   * from it alone. Every call of the run runs at it (and is checked again there).
   */
  carriedAt?: string;
  /**
   * The desk origin of the deployment (ADR 0753), when it has one: a tool starts the customer's
   * page on the business's phone there. Its address only: the desk's secret stays with the host.
   */
  deskOrigin?: string;
  /**
   * The staff caller's pack role limit to the People they look after (ADR 0889): the run's
   * record reads and writes of these objects reach those People's records only.
   */
  roleLooksAfter?: import("../pack-role-looks-after.ts").LooksAfterLimit;
  /**
   * The staff caller's pack role reach through the records that name it (ADR 0755): the run's
   * record reads and writes of these objects reach only those records.
   */
  roleMine?: import("../pack-role-mine.ts").MineLimit;
  roleWrites?: import("../pack-role-writes.ts").WritesLimit;
  /** The person who approved this call, when another actor's call was approved (ADR 0552). */
  approvedBy?: string;
  /**
   * A tool called by a tool or an automation (ADR 0590): who stands behind what the calling run
   * writes, and the values its person gave it. The called tool writes no better than its caller.
   */
  markStanding?: "host" | "ai";
  markGiven?: string[];
}

export interface RunToolInput {
  id: string;
  commit: string;
  tool: string;
  input: unknown;
  caller: ToolCaller;
  /**
   * Where the call is in an automation cascade (ADR 0130), when an automation (or a tool an
   * automation called) called the tool: the tool's own operation calls carry it on, so what they
   * write starts automations one level deeper, in the same chain, and the cascade rails (depth,
   * cycle, fan-out) hold across a tool (stage 42, ADR 0478).
   */
  cascade?: ToolCascade;
  /**
   * The tool is declared `risk: "read"`: its sandbox may only read (ADR 0022 amendment,
   * 2026-11-22). Its operation calls must be reads, its storage is read-only and it has no
   * gatekeeper. Set by the host from the manifest, never by the caller's input.
   */
  readOnly?: boolean;
  /**
   * Run inside a dry run (approvals/dry-run.ts): as `readOnly`, and it uses no model either.
   * Only a read tool is ever run in one.
   */
  dryRun?: boolean;
}

/** An automation cascade's position, carried through a tool's own operation calls. */
export interface ToolCascade {
  depth: number;
  chain: string[];
  rootEventId: string;
  automationId?: string;
  runId?: string;
}

/**
 * What a tool's run says about live topics (stage 83, ADR 1030): what a live read's handler
 * watched, and the topics the run's own operation calls committed in cos-runner, which the
 * calling Worker announces with its own call.
 */
export interface RunToolLive {
  watched?: [string, string, string][];
  changed?: string[];
}

export type RunToolResult =
  | { ok: true; value: unknown; runId: string; live?: RunToolLive }
  | {
      ok: false;
      error: { code: string; message: string; details?: unknown };
      runId: string;
      live?: RunToolLive;
      /** True when this failure quarantined the extension. */
      quarantined: boolean;
    };

export interface ExtensionVersion {
  commit: string;
  message: string;
  at: string;
}

export interface ShippedExtension {
  id: string;
  version: string;
  /**
   * Opt-in (ADR 0246): not installed at boot; an admin installs it from Settings → Extensions
   * (`extension.install { shipped: true }`), and from then on releases upgrade it like any other.
   */
  optional?: boolean;
  /**
   * A pack the client's product dropped (stage 81 step 4, ADR 1002): updated by each release where
   * the client has it installed, never installed anew, by the boot or by an admin.
   */
  retired?: boolean;
  /** For the Available list before it is installed (package.json `composableOs`). */
  label?: string;
  description?: string;
  /**
   * The switchable parts of it the client's product turns on (stage 78 step 5; stage 91 fills it
   * from `Product.features[id]` and `COS_ADDITIONS`). Absent: the install keeps those it had.
   */
  features?: readonly string[];
  /**
   * Parts of it the client's product dropped (`Product.retiredFeatures[id]`, stage 91 Part E):
   * each stays on where the client has it on, and is turned on for none anew
   * (`shippedFeatures`).
   */
  retiredFeatures?: readonly string[];
}

/** The parts a `core_extensions.features` value holds, or none. */
export function partsList(text: unknown): string[] {
  try {
    const value = jsonColumn(text ?? "[]") as unknown;
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/**
 * The parts a shipped extension is installed with (stage 91 Part E), given those it has on now
 * (`core_extensions.features`): the ones the host passes, and of its retired ones those it has;
 * null when the host passes none (the install keeps those it had).
 */
export function shippedFeatures(
  shipped: Pick<ShippedExtension, "features" | "retiredFeatures">,
  stored: readonly string[],
): string[] | null {
  if (!shipped.features) return null;
  const kept = (shipped.retiredFeatures ?? []).filter(
    (part) => stored.includes(part) && !shipped.features?.includes(part),
  );
  return [...shipped.features, ...kept];
}

/** An extension's working copy in the workspace (stage 3b, ADR 0041): edited, not committed. */
export interface WorkingCopy {
  id: string;
  /** False when the workspace has no directory for this extension. */
  exists: boolean;
  /** The latest commit, or null before the first one. */
  head: string | null;
  files: Record<string, string>;
  /** Paths that differ from `head` (added, modified or deleted). */
  changed: string[];
  /** A shipped extension copied into the workspace with extension.eject. */
  ejected: boolean;
}

/** What `workingCopy` reads (ADR 0043): by default every file and the git status. */
export interface WorkingCopyOptions {
  /** Read only these files (none for `[]`). */
  paths?: string[];
  /** False skips git status (which reads every file); `changed` is then empty. */
  status?: boolean;
}

/** The result of writing a working copy: its paths, not their contents. */
export interface WorkspaceWrite {
  id: string;
  head: string | null;
  /** Every file in the working copy now. */
  paths: string[];
  /** True: the working copy has edits since its last commit. */
  changed: boolean;
  ejected: boolean;
}

/** An extension directory in the workspace: its name and flags only (no file reads, no git). */
export interface WorkspaceEntry {
  id: string;
  /** Edited since its last commit. */
  changed: boolean;
  ejected: boolean;
}

/** Who a Code Mode script acts as (ADR 0042): the connected user's MCP (or assistant) actor. */
export interface CodeCaller {
  /** `human` and `automation` only for saved A2UI producers, which can only read. */
  actor: "mcp" | "assistant" | "human" | "automation";
  user: { id: string; email: string; name: string; role: "admin" | "member" | "viewer" };
  origin: {
    surface: "mcp" | "ui";
    clientId?: string;
    clientName?: string;
    sessionId?: string;
  };
  grantedPermissions?: string[];
  /** Stored on anything the script's calls queue for approval. */
  reason?: string;
  /**
   * The person's own words (`ctx.personsWords`, set by the assistant's Durable Object; never a
   * model's). The script's gatekeeper calls carry them to `outbound.message`, which checks a
   * message's recipients against them, as `integration.call` does (ADR 0238).
   */
  request?: string;
  approvalExpiryDays?: number;
}

export interface CodeLog {
  level: "log" | "info" | "warn" | "error";
  message: string;
}

export interface CodeOperationCall {
  operation: string;
  ok: boolean;
  /** Error code when it failed. */
  code?: string;
  /** Queued for approval (pending action id) instead of applied. */
  pendingActionId?: string;
  ms: number;
}

export interface CodeResult {
  ok: boolean;
  /** The script's default export (awaited, called when a function), as JSON. */
  value?: unknown;
  error?: { code: string; message: string };
  logs: CodeLog[];
  operations: CodeOperationCall[];
  /** The pending_approval results of calls the gate queued. */
  pending: unknown[];
  durationMs: number;
  /** Set when logs, operations or the value were cut to the runtime limits. */
  truncated?: boolean;
}

/** One run of a saved A2UI producer (ADR 0346). */
export interface ProducerRun {
  /** `tasks.overdueCard@1`: with the source, what the stable worker id is made from. */
  ref: string;
  /** The script. The same `ref` always has the same source. */
  source: string;
  input: Record<string, unknown>;
  now: string;
  timezone: string;
  caller: CodeCaller;
}

export interface ProducerResult {
  ok: boolean;
  /** What the script returned: an A2UI document, not yet validated. */
  value?: unknown;
  error?: { code: string; message: string };
  /** The stable id it ran on (`LOADER.get`). */
  workerId?: string;
  durationMs: number;
}

/** Which of the checks sandbox's checks an issue is from (stage 87 step 4, ADR 1092). */
export type SandboxCheck = "tests" | "screens";

/** One problem the checks sandbox found in an extension's files. */
export interface SandboxIssue {
  /** The extension whose files it is in. */
  extension: string;
  check: SandboxCheck;
  /** The file, from the extension's folder, when the issue has one. */
  file?: string;
  line?: number;
  message: string;
}

/** What one check of the sandbox said: passed when it found no issue. */
export interface SandboxCheckResult {
  ok: boolean;
  issues: SandboxIssue[];
}

/**
 * What the checks sandbox answered for a list of extensions at their commits (stage 87 step 4,
 * ADR 1092): `cos ext test` (every tool and automation named in a test, and the tests passing)
 * and the screen lint (the shared parts, the block lint, the display lint), each pass or fail
 * with its issues. `not_run` when the deployment has no sandbox (the tests did not run, and the
 * publish dialog says so); `broken` when it has one that did not answer, which fails the checks.
 */
export type SandboxRun =
  | { state: "ran"; tests: SandboxCheckResult; screens: SandboxCheckResult; ms: number }
  | { state: "not_run"; reason: string }
  | { state: "broken"; reason: string };

export interface ExtensionHost {
  /**
   * Writes `files` as `/extensions/<id>/` in the workspace (replacing what was there) and
   * commits. Returns the commit; `changed` is false when the files were already committed.
   */
  commit(input: {
    id: string;
    files: Record<string, string>;
    message: string;
    author: { name: string; email: string };
  }): Promise<{ commit: string; changed: boolean }>;
  /** Shipped extensions bundled with this release. */
  shipped(): Promise<ShippedExtension[]>;
  /** Commits a shipped extension's bundled source (a no-op when unchanged). */
  commitShipped(id: string): Promise<{ commit: string; changed: boolean }>;
  /**
   * Evaluates source in the sandbox: transpile (syntax), check imports, run the entry with no
   * host modules and return its manifest. Pass `commit` for committed source or `files` for a
   * dry run that is not committed.
   */
  evaluate(
    input: { id: string; commit: string } | { id: string; files: Record<string, string> },
  ): Promise<EvaluateResult>;
  /** Runs a tool of the installed version in the sandbox, recording a run. */
  runTool(input: RunToolInput): Promise<RunToolResult>;
  /** Commits of `/extensions/<id>/`, newest first. */
  versions(id: string): Promise<ExtensionVersion[]>;
  /** The files of an extension at a commit. */
  files(id: string, commit: string): Promise<Record<string, string>>;

  // --- Stage 3b: authoring (ADR 0041) and Code Mode (ADR 0042) ------------------------------

  /** Every extension directory in the workspace, with its working-copy state. */
  listWorkspace(): Promise<WorkspaceEntry[]>;
  /** The working copy of `/extensions/<id>/` (uncommitted edits included). */
  workingCopy(id: string, options?: WorkingCopyOptions): Promise<WorkingCopy>;
  /**
   * Writes files into the working copy without committing. `null` deletes a file; `replace`
   * deletes every file not in `files`. Creates the directory (and its repository) if new.
   */
  writeFiles(input: {
    id: string;
    files: Record<string, string | null>;
    replace: boolean;
  }): Promise<WorkspaceWrite>;
  /** Commits the working copy as it is. `changed` is false when it equals the last commit. */
  commitWorkingCopy(input: {
    id: string;
    message: string;
    author: { name: string; email: string };
  }): Promise<{ commit: string; changed: boolean }>;
  /** Copies a shipped extension's bundled source into its working copy and marks it ejected. */
  eject(id: string): Promise<WorkspaceWrite>;
  /**
   * Runs a Code Mode script as `caller`, through the gate. At most one per user at a time: a
   * second concurrent run returns error code `concurrency_limit`.
   */
  runCode(input: { code: string; caller: CodeCaller }): Promise<CodeResult>;
  /**
   * Runs a saved A2UI producer as `caller` on a stable worker (`LOADER.get`, ADR 0043): no model,
   * no network, and only read operations.
   */
  runProducer(input: ProducerRun): Promise<ProducerResult>;
  /**
   * Runs model role `build` on `prompt` (the AI-written summary of a proposal of `commit` against
   * `base`), cached by (id, commit, base). Null when no AI is configured or the call fails.
   */
  describeChange(input: {
    id: string;
    commit: string;
    base: string | null;
    prompt: string;
  }): Promise<{ text: string; model: string } | null>;
  /**
   * Runs `cos ext test` and the screen lint on each extension's files at its commit in the checks
   * sandbox (stage 87 step 4, ADR 1092): a container with the platform's checkout and no network.
   * Absent on a host that has none (a test's fake host), which answers as `not_run`.
   */
  runChecks?(input: { extensions: { id: string; commit: string }[] }): Promise<SandboxRun>;
}
