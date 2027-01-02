// The extension executor (ADR 0043): runs extension code through the Sandbox port (`SANDBOX`; stage
// 69: the client's own sandbox function, or the local sandbox in development and tests).
//
// The rule: anything that runs more than once is asked for by a stable key, `SANDBOX.get(key, …)`,
// so its code is fetched once per environment. Tool runs key on extension + commit + host modules
// + runtime; manifest evaluation keys on extension + source hash + runtime; the checker keys on the
// compiler and its declarations. Only Code Mode scripts, new code every time, use `SANDBOX.load()`.
//
// A pack the deployment runs in the host process (in-host.ts, ADR 2600) is called there instead,
// with the same request, the same per-run host object and the same deadline.
//
// Each call passes the run's context as arguments: the request and a per-run host object
// (src/executor/host.ts) that carries the principal, the deadline and the run's logs, reached from
// the sandbox through the process's door. Each run of a client's code starts in a new process
// (stage 69, amendment of 2026-12-15), so no run sees another's state.

import {
  acquireCodeModeLease,
  type CodeCaller,
  type CodeResult,
  createTestSimulation,
  type EvaluateResult,
  extensionPrincipalId,
  installedExtensions,
  newId,
  type ProducerResult,
  type ProducerRun,
  type RunToolInput,
  type RunToolResult,
  releaseCodeModeLease,
  type SourceIssue,
  toolRunStanding,
} from "@composable-os/core";
import { jsonColumn } from "@composable-os/db";
import {
  SANDBOX_THROTTLED,
  type Sandbox,
  type SandboxReport,
  type SandboxWorker,
} from "@composable-os/db/sandbox";
import {
  type AutomationRunRequest,
  type ExtensionManifest,
  GATEKEEPER_MODULES,
  type RunResponse,
  type StartedBy,
} from "@composable-os/sdk";
import { inClientScope } from "../client-scope.ts";
import { runBuildRole } from "../extensions/ai.ts";
import {
  buildScript,
  CODE_MAX_VALUE_BYTES,
  CODE_TIMEOUT_MS,
  codeWorkerCode,
} from "../extensions/code-mode.ts";
import { buildProducer, producerWorkerCode, producerWorkerId } from "../extensions/producers.ts";
import { recordRun } from "../extensions/runs.ts";
import { type BuildEnv, prepare, workspaceStub } from "./build-cache.ts";
import {
  type AutomationRunContext,
  type HostEnv,
  RunHost,
  type RunLog,
  type RunOperation,
  type RunState,
} from "./host.ts";
import { type InHostEnv, inHostWorker } from "./in-host.ts";
import { extensionWorkerCode, manifestWorkerId, moduleSet, toolWorkerId } from "./worker-code.ts";

/** Consecutive failed runs that quarantine an extension (ADR 0025). */
export const QUARANTINE_AFTER = 3;
export const TOOL_TIMEOUT_MS = 30_000;
export const MANIFEST_TIMEOUT_MS = 10_000;
/**
 * Failures that are the caller's or the data's, not the extension's: they do not count towards
 * quarantine (ADR 0025, amended 2026-11-21). An operation error a tool lets escape (a record not
 * found, a conflict, a refusal, bad input, a rate limit) says nothing about the code; otherwise a
 * caller, the public included, could quarantine a pack by asking for things that are not there.
 * A crash, a timeout, a bad result and any other error still count.
 */
export const CALLER_ERRORS: ReadonlySet<string> = new Set([
  // Refused in a draft scope (stage 87 step 2): the draft's, never the extension's fault.
  "would_have_sent",
  "invalid_input",
  "unknown_tool",
  "not_found",
  "conflict",
  "forbidden",
  "rate_limited",
]);

export interface ExecutorEnv extends HostEnv, BuildEnv, InHostEnv {
  SANDBOX: Sandbox;
}

export interface ExecutorOptions {
  /** The Sandbox port to use (tests wrap it to count loads). Defaults to env.SANDBOX. */
  loader?: Sandbox;
  toolTimeoutMs?: number;
  manifestTimeoutMs?: number;
  codeTimeoutMs?: number;
}

interface ExtensionEntrypoint {
  evaluateManifest(): Promise<RunResponse>;
  runTool(
    request: {
      runId: string;
      tool: string;
      input: unknown;
      version: string;
      deadline: number;
      caller: StartedBy;
    },
    host: RunHost,
  ): Promise<RunResponse>;
  runAutomation(request: AutomationRunRequest, host: RunHost): Promise<RunResponse>;
}

/** One automation advance (or a whole test run) and what the host saw it do (ADR 0130). */
export interface AutomationExecution {
  response: RunResponse;
  operations: RunOperation[];
  logs: RunLog[];
  ms: number;
  /** The key it ran on (SANDBOX.get with the tool worker's stable key). */
  workerId: string | null;
}

export interface RunAutomationInput {
  extensionId: string;
  commit: string;
  request: AutomationRunRequest;
  automation: AutomationRunContext;
  /**
   * Test mode for a proposed (not yet installed) automation (ADR 0133, stage 7b): run `commit`
   * with this evaluated manifest's permissions under the extension's principal, instead of the
   * installed row's. Only with `automation.simulate` (nothing is written).
   */
  draft?: { manifest: ExtensionManifest };
}

/** Automation step failures that retrying cannot fix: the Workflow stops at once. */
export const PERMANENT_AUTOMATION_ERRORS = new Set([
  // A send refused in a draft scope (stage 87 step 2) is refused again on every try.
  "would_have_sent",
  "disabled",
  "build",
  "entry",
  "unknown_automation",
  "undeclared_step",
]);

interface CodeEntrypoint {
  run(
    host: RunHost,
  ): Promise<RunResponse & { logs?: { level: string; message: string }[]; dropped?: boolean }>;
}

interface ProducerEntrypoint {
  run(
    request: { input: unknown; now: string; timezone: string },
    host: RunHost,
  ): Promise<RunResponse>;
}

function isResponse(value: unknown): value is RunResponse {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    typeof (value as { ok?: unknown }).ok === "boolean"
  );
}

/**
 * Calls `fn` on a fresh entrypoint stub of `worker` with a deadline. On timeout the run's host is
 * closed (it refuses further calls) and the stub is dropped; the result is `timeout`. A throw
 * (module evaluation failed, the isolate died, the CPU limit) is `crashed`.
 */
async function invoke<E, R>(
  worker: SandboxWorker,
  timeoutMs: number,
  fn: (entrypoint: E) => Promise<R>,
  host?: RunHost,
  report?: (report: SandboxReport) => void,
): Promise<
  | { value: R; ms: number }
  | { error: { code: "timeout" | "crashed" | "rate_limited"; message: string }; ms: number }
> {
  const started = Date.now();
  let entrypoint: unknown;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    entrypoint = worker.getEntrypoint(undefined, {
      limits: { cpuMs: timeoutMs },
      ...(report ? { report } : {}),
    });
    const timeout = new Promise<"timeout">((resolve) => {
      timer = setTimeout(() => resolve("timeout"), timeoutMs);
    });
    const run = fn(entrypoint as E).then((value) => ({ value }));
    const outcome = await Promise.race([run, timeout]);
    if (outcome === "timeout") {
      run.catch(() => undefined);
      return {
        error: { code: "timeout", message: `Timed out after ${timeoutMs} ms` },
        ms: Date.now() - started,
      };
    }
    return { value: outcome.value, ms: Date.now() - started };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // The sandbox at its limit of runs at once (stage 69): the caller's to retry, not the code's.
    if ((error as { code?: unknown } | null)?.code === SANDBOX_THROTTLED) {
      return { error: { code: "rate_limited", message }, ms: Date.now() - started };
    }
    return {
      error: { code: "crashed", message: message || "The run crashed" },
      ms: Date.now() - started,
    };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    host?.close();
  }
}

export class Executor {
  readonly #env: ExecutorEnv;
  readonly #loader: Sandbox;
  readonly #toolTimeoutMs: number;
  readonly #manifestTimeoutMs: number;
  readonly #codeTimeoutMs: number;

  constructor(env: ExecutorEnv, options: ExecutorOptions = {}) {
    this.#env = env;
    this.#loader = options.loader ?? env.SANDBOX;
    this.#toolTimeoutMs = options.toolTimeoutMs ?? TOOL_TIMEOUT_MS;
    this.#manifestTimeoutMs = options.manifestTimeoutMs ?? MANIFEST_TIMEOUT_MS;
    this.#codeTimeoutMs = options.codeTimeoutMs ?? CODE_TIMEOUT_MS;
  }

  /**
   * A Worker Loader id as this executor asks for it. On a many-client host the client's
   * environment's SANDBOX is the client's own function and puts the client in every key (`keepLoaderApart`, review of #520, M3), so
   * a pack's warm isolate is never shared between two clients whatever builds the executor; the
   * id here is the same on every host.
   */
  #clientWorkerId(id: string): string {
    return id;
  }

  /**
   * Evaluates source in a Dynamic Worker with no host modules and returns its manifest. `commit`
   * for committed source, `files` for a dry run. The build is cached by content hash.
   */
  async evaluate(
    input: { id: string; commit: string } | { id: string; files: Record<string, string> },
  ): Promise<EvaluateResult> {
    const commit = "commit" in input ? input.commit : null;
    let prepared: Awaited<ReturnType<typeof prepare>>;
    try {
      prepared = await prepare(this.#env, this.#loader, input);
    } catch (error) {
      const issue: SourceIssue = {
        code: "entry",
        path: "(root)",
        message: error instanceof Error ? error.message : String(error),
      };
      return { ok: false, commit, issues: [issue] };
    }
    const { build } = prepared;
    if (!build.ok) return { ok: false, commit, issues: build.issues };
    const id = await manifestWorkerId({ extensionId: input.id, sourceHash: prepared.sourceHash });
    const worker = this.#loader.get(this.#clientWorkerId(id), () =>
      extensionWorkerCode(build.modules, []),
    );
    let tail: SandboxReport | null = null;
    const outcome = await invoke<ExtensionEntrypoint, RunResponse>(
      worker,
      this.#manifestTimeoutMs,
      (ep) => ep.evaluateManifest(),
      undefined,
      (report) => {
        tail = report;
      },
    );
    const response: RunResponse =
      "error" in outcome
        ? { ok: false, error: outcome.error }
        : isResponse(outcome.value)
          ? outcome.value
          : { ok: false, error: { code: "crashed", message: "The worker returned no result" } };
    if (commit) {
      await recordRun(this.#env, {
        extensionId: input.id,
        commit,
        kind: "manifest",
        name: null,
        caller: null,
        ms: outcome.ms,
        response,
        logs: [],
        operations: [],
        tail,
      });
    }
    if (!response.ok) {
      return {
        ok: false,
        commit,
        issues: [{ code: "evaluate", path: "index.ts", message: response.error.message }],
      };
    }
    return { ok: true, commit, manifest: response.value };
  }

  /** Runs a tool of an installed extension and records the run (ADR 0025). */
  async runTool(input: RunToolInput): Promise<RunToolResult> {
    const db = this.#env.DB.query;
    const row = await db
      .selectFrom("core_extensions as e")
      .innerJoin("core_user as u", "u.id", "e.user_id")
      .select([
        "e.status",
        "e.source",
        "e.failure_count",
        "e.last_good_commit",
        "u.id as user_id",
        "u.email",
        "u.name",
      ])
      .where("e.id", "=", input.id)
      .executeTakeFirst();
    // What core keeps between calls is the client's own, also for a call from outside its scope.
    const [installed] = await inClientScope(this.#env, () =>
      installedExtensions(db, { id: input.id }),
    );
    if (row?.status !== "active" || !installed) {
      return {
        ok: false,
        runId: "",
        quarantined: row?.status === "quarantined",
        error: {
          code: "disabled",
          message: `Extension ${input.id} is ${row?.status ?? "not installed"}`,
        },
      };
    }
    const manifest = installed.stored;
    const modules = moduleSet(manifest.permissions.modules);
    const workerId = this.#clientWorkerId(
      await toolWorkerId({ extensionId: input.id, commit: input.commit, modules }),
    );
    let buildIssues: SourceIssue[] | null = null;
    // The callback runs only when no isolate with this id is warm: then the build comes from the
    // cache (or is built once) and the code is the same for this id every time.
    const inHost = await inHostWorker(
      this.#env,
      { id: input.id, source: row.source, commit: input.commit },
      modules,
    );
    const sandboxed = () =>
      this.#loader.get(workerId, async () => {
        const prepared = await prepare(this.#env, this.#loader, {
          id: input.id,
          commit: input.commit,
        });
        if (!prepared.build.ok) {
          buildIssues = prepared.build.issues;
          throw new Error("The extension does not build");
        }
        return extensionWorkerCode(prepared.build.modules, modules);
      });
    const worker = inHost ?? sandboxed();
    const runId = newId("extensionRun");
    const deadline = Date.now() + this.#toolTimeoutMs;
    const run: RunState = {
      runId,
      extensionId: input.id,
      modules: new Set(modules),
      user: { id: row.user_id, email: row.email, name: row.name, role: "member" },
      permissions: manifest.permissions,
      deadline,
      logs: [],
      operations: [],
      ...(input.caller.principal
        ? {
            outside: {
              principal: input.caller.principal,
              tool: input.tool,
              ...(input.caller.clientAddress ? { clientAddress: input.caller.clientAddress } : {}),
            },
          }
        : {}),
      // The caller's pack role limit to today, from the pipeline (ADR 0553).
      ...(input.caller.roleToday ? { roleToday: input.caller.roleToday } : {}),
      ...(input.caller.roleToday && input.caller.roleTodayAt
        ? { roleTodayAt: input.caller.roleTodayAt }
        : {}),
      // And its limit to the People it looks after (ADR 0889).
      ...(input.caller.roleLooksAfter ? { roleLooksAfter: input.caller.roleLooksAfter } : {}),
      // And its reach through the records that name it (ADR 0755).
      ...(input.caller.roleMine ? { roleMine: input.caller.roleMine } : {}),
      // And what it makes or changes itself (ADR 1001).
      ...(input.caller.roleWrites ? { roleWrites: input.caller.roleWrites } : {}),
      // And the carried clock its caller runs at (ADR 1060), from the host's caller marks.
      ...(input.caller.carriedAt ? { carriedAt: input.caller.carriedAt } : {}),
      // And where the desk origin is (ADR 0753): a tool starting a hand-over page answers its URL.
      ...(input.caller.deskOrigin ? { deskOrigin: input.caller.deskOrigin } : {}),
      // Which tool this run is, from the installed manifest (ADR 0513): a move only named tools
      // may make, and a holder's terms, read it from the run's calls.
      tool: {
        name: input.tool,
        humanOnly: manifest.tools?.[input.tool]?.humanOnly === true,
        personApproves: manifest.tools?.[input.tool]?.personApproves === true,
        permission: manifest.tools?.[input.tool]?.permission ?? null,
        // The staff account it was called for, from the pipeline's verified caller (ADR 0625):
        // what an operation about "me" reads (the roster's own shifts, who may roster).
        // An enrolled device (ADR 0781) is no account: nothing in its run is about "me".
        ...(input.caller.principal || input.caller.device
          ? {}
          : { calledBy: { account: input.caller.userId, actor: input.caller.actor } }),
        // The person who called it, when a person did (the pipeline refused anyone else for a
        // humanOnly tool), or the person who approved another actor's call of a tool a person
        // approves (ADR 0552): who gave what a person's tool gives.
        ...(input.caller.principal || input.caller.device
          ? {}
          : input.caller.actor === "human"
            ? { startedBy: input.caller.userId }
            : input.caller.approvedBy
              ? // Started by a person's approval of another actor's call: still that person's
                // say-so, but not a person at the screen (stage 44: no health mark).
                { startedBy: input.caller.approvedBy, startedByApproval: true }
              : {}),
      },
      // Who stands behind what the tool writes (ADR 0590, the third review), from the pipeline's
      // verified caller. The tool's code chooses what it writes, so its writes are the host's,
      // except a value equal to one the person who ran it (or approved an AI's call of it, never
      // the adjudicator) gave it, which is theirs (`given`). An AI's call is an AI's; a model used
      // in the run makes the rest of it an AI's (host.ts). A customer's call is theirs anyway.
      // Only a shipped pack's own tool writes as the host (the fourth review): a runtime
      // extension's code was authored in the app, perhaps by an AI, so it writes as an AI, the
      // person's own given values still theirs. A tool called by another run writes no better
      // than that run (its standing and given values carried in `caller`).
      ...(inHost ? { inHost: true as const } : {}),
      ...toolRunStanding(input.caller, row.source, input.input),
      ...(input.cascade ? { cascade: input.cascade } : {}),
      ...(input.readOnly || input.dryRun
        ? { readOnly: { dryRun: Boolean(input.dryRun), tool: input.tool } }
        : {}),
      ...(input.dryRun ? { simulate: { ...createTestSimulation(), dryRun: true } } : {}),
    };
    const host = new RunHost(this.#env, run);
    let tail: SandboxReport | null = null;
    const outcome = await invoke<ExtensionEntrypoint, RunResponse>(
      worker,
      this.#toolTimeoutMs,
      (ep) =>
        ep.runTool(
          {
            runId,
            tool: input.tool,
            input: input.input,
            version: manifest.version,
            deadline,
            // Who started the tool, for the tool to record (ctx.caller, ADR 0436). From the
            // pipeline's verified caller, never from the input.
            // An automation's or another extension's call has no person who started it (stage
            // 42: Courses' automation assigning a program): no caller, as in an automation.
            // An enrolled device holding a device role (ADR 0781): its id and its name.
            caller: input.caller.principal
              ? { kind: input.caller.principal.kind }
              : input.caller.device
                ? {
                    kind: "device",
                    deviceId: input.caller.device.deviceId,
                    name: input.caller.device.name,
                  }
                : input.caller.actor === "automation" || input.caller.actor === "extension"
                  ? (undefined as unknown as StartedBy)
                  : {
                      kind: "staff",
                      userId: input.caller.userId,
                      name: input.caller.name ?? "",
                      // Who at the account asked (ADR 1332): to record, never to decide.
                      ...(input.caller.actor === "human" ||
                      input.caller.actor === "assistant" ||
                      input.caller.actor === "mcp"
                        ? { actor: input.caller.actor }
                        : {}),
                    },
          },
          host,
        ),
      host,
      (report) => {
        tail = report;
      },
    );
    let response: RunResponse;
    const issues = buildIssues as SourceIssue[] | null;
    if (issues) {
      response = {
        ok: false,
        error: { code: "build", message: issues.map((i) => i.message).join("; ") },
      };
    } else if ("error" in outcome) {
      response = { ok: false, error: outcome.error };
    } else if (isResponse(outcome.value)) {
      response = outcome.value;
    } else {
      response = {
        ok: false,
        error: { code: "crashed", message: "The worker returned no result" },
      };
    }
    // A read tool run inside a dry run or test mode (ADR 0022 amendment, 2026-11-22) did not
    // happen as far as the extension's record goes: no run row, and nothing it did (a refused
    // write, a model it may not use there) counts towards quarantine.
    if (input.dryRun) {
      if (run.refusedInDryRun) {
        return {
          ok: false,
          runId,
          quarantined: false,
          error: {
            code: "runs_on_approval",
            message: `${input.tool} could not run in a dry run: it tried to ${run.refusedInDryRun}`,
            details: {
              uses: `the extension tool ${input.id}.${input.tool} (${run.refusedInDryRun})`,
            },
          },
        };
      }
      return response.ok
        ? {
            ok: true,
            value: response.value,
            runId,
            ...(response.watched?.length ? { live: { watched: response.watched } } : {}),
          }
        : { ok: false, error: response.error, runId, quarantined: false };
    }
    const counts = !response.ok && !CALLER_ERRORS.has(response.error.code);
    const failures = response.ok ? 0 : counts ? row.failure_count + 1 : row.failure_count;
    const quarantined = failures >= QUARANTINE_AFTER;
    await recordRun(this.#env, {
      id: runId,
      extensionId: input.id,
      commit: input.commit,
      kind: "tool",
      name: input.tool,
      caller: input.caller,
      ms: outcome.ms,
      response,
      logs: run.logs,
      operations: run.operations,
      tail,
    });
    // Most runs succeed on the last good commit with no failures behind them: nothing changes,
    // so skip the write (a database row plus its index entries on every tool and automation step).
    const unchanged =
      failures === row.failure_count &&
      !quarantined &&
      (!response.ok || row.last_good_commit === input.commit);
    if (!unchanged) {
      await db
        .updateTable("core_extensions")
        .set({
          failure_count: failures,
          ...(response.ok ? { last_good_commit: input.commit } : {}),
          ...(quarantined
            ? {
                status: "quarantined" as const,
                status_reason: `Quarantined after ${QUARANTINE_AFTER} consecutive failed runs (last: ${
                  response.ok ? "" : response.error.message.slice(0, 200)
                })`,
              }
            : {}),
          updated_at: new Date().toISOString(),
        })
        .where("id", "=", input.id)
        .where("status", "=", "active")
        .execute();
    }
    // Live topics (ADR 1030): what a live read watched, for the caller to check and grant. What
    // the run's calls committed announced itself, a notice in each call's own batch (stage 74).
    const live =
      response.ok && response.watched?.length ? { live: { watched: response.watched } } : {};
    if (response.ok) return { ok: true, value: response.value, runId, ...live };
    return { ok: false, error: response.error, runId, quarantined, ...live };
  }

  /**
   * One advance of an automation run, or a whole test run (ADR 0130, ADR 0133), in the
   * extension's tool worker: `SANDBOX.get` with the stable tool worker key, never `load()`. A
   * failure counts towards quarantine like a tool failure.
   */
  async runAutomation(input: RunAutomationInput): Promise<AutomationExecution> {
    const db = this.#env.DB.query;
    const draft = input.draft && input.automation.simulate ? input.draft : null;
    const row = draft
      ? {
          // The principal installExtension creates (it may not exist yet; nothing is written).
          status: "active" as const,
          source: "runtime" as const,
          manifest: JSON.stringify(draft.manifest),
          failure_count: 0,
          user_id: extensionPrincipalId(input.extensionId),
          email: `${input.extensionId}@extensions.crm.invalid`,
          name: draft.manifest.label ?? input.extensionId,
        }
      : await db
          .selectFrom("core_extensions as e")
          .innerJoin("core_user as u", "u.id", "e.user_id")
          .select([
            "e.status",
            "e.source",
            "e.manifest",
            "e.failure_count",
            "u.id as user_id",
            "u.email",
            "u.name",
          ])
          .where("e.id", "=", input.extensionId)
          .executeTakeFirst();
    if (row?.status !== "active") {
      return {
        response: {
          ok: false,
          error: {
            code: "disabled",
            message: `Extension ${input.extensionId} is ${row?.status ?? "not installed"}`,
          },
        },
        operations: [],
        logs: [],
        ms: 0,
        workerId: null,
      };
    }
    const manifest = jsonColumn<ExtensionManifest>(row.manifest);
    const modules = moduleSet(manifest.permissions.modules);
    const workerId = this.#clientWorkerId(
      await toolWorkerId({
        extensionId: input.extensionId,
        commit: input.commit,
        modules,
      }),
    );
    let buildIssues: SourceIssue[] | null = null;
    // A draft's source is "runtime", so what is being written always runs in the sandbox.
    const inHost = await inHostWorker(
      this.#env,
      { id: input.extensionId, source: row.source, commit: input.commit },
      modules,
    );
    const sandboxed = () =>
      this.#loader.get(workerId, async () => {
        const prepared = await prepare(this.#env, this.#loader, {
          id: input.extensionId,
          commit: input.commit,
        });
        if (!prepared.build.ok) {
          buildIssues = prepared.build.issues;
          throw new Error("The extension does not build");
        }
        return extensionWorkerCode(prepared.build.modules, modules);
      });
    const worker = inHost ?? sandboxed();
    const run: RunState = {
      runId: input.automation.runId,
      extensionId: input.extensionId,
      automation: input.automation,
      ...(inHost ? { inHost: true as const } : {}),
      // Who stands behind what an automation writes (ADR 0590, the third review): the host only
      // for an automation shipped in an installed pack's own code; one authored in the app (by an
      // AI, or in a runtime extension) writes as an AI, so mail it causes is held for a person.
      standing:
        !draft &&
        row.source === "shipped" &&
        Object.hasOwn(manifest.automations ?? {}, input.request.automation)
          ? "host"
          : "ai",
      modules: new Set(modules),
      user: { id: row.user_id, email: row.email, name: row.name, role: "member" },
      permissions: manifest.permissions,
      deadline: Date.now() + this.#toolTimeoutMs,
      logs: [],
      operations: [],
    };
    const host = new RunHost(this.#env, run);
    const request = { ...input.request, version: manifest.version };
    const outcome = await invoke<ExtensionEntrypoint, RunResponse>(
      worker,
      this.#toolTimeoutMs,
      (ep) => ep.runAutomation(request, host),
      host,
    );
    const issues = buildIssues as SourceIssue[] | null;
    const answered: RunResponse = issues
      ? { ok: false, error: { code: "build", message: issues.map((i) => i.message).join("; ") } }
      : "error" in outcome
        ? { ok: false, error: outcome.error }
        : isResponse(outcome.value)
          ? outcome.value
          : { ok: false, error: { code: "crashed", message: "The worker returned no result" } };
    // A step that failed because its send was refused in a draft scope (stage 87 step 2) failed
    // for that reason, whatever the step made of it: said so, and not the extension's failure.
    const response: RunResponse =
      !answered.ok && run.wouldHaveSent
        ? { ok: false, error: { code: "would_have_sent", message: run.wouldHaveSent } }
        : answered;
    // Quarantine (ADR 0025): consecutive failures of real runs count; test runs do not, nor a
    // send refused in a draft scope (stage 87 step 2), which is the draft's and not the extension's.
    const refusedInDraft = !response.ok && response.error.code === "would_have_sent";
    // Nor a sandbox at its limit of runs at once (stage 69): the step is tried again, and the
    // code did nothing wrong.
    const throttled = !response.ok && response.error.code === "rate_limited";
    if (!input.automation.simulate && !refusedInDraft && !throttled) {
      const failures = response.ok ? 0 : row.failure_count + 1;
      if (failures !== row.failure_count) {
        const quarantined = failures >= QUARANTINE_AFTER;
        await db
          .updateTable("core_extensions")
          .set({
            failure_count: failures,
            ...(quarantined
              ? {
                  status: "quarantined" as const,
                  status_reason: `Quarantined after ${QUARANTINE_AFTER} consecutive failed runs (last: ${
                    response.ok ? "" : response.error.message.slice(0, 200)
                  })`,
                }
              : {}),
            updated_at: new Date().toISOString(),
          })
          .where("id", "=", input.extensionId)
          .where("status", "=", "active")
          .execute();
      }
    }
    return { response, operations: run.operations, logs: run.logs, ms: outcome.ms, workerId };
  }

  /**
   * Runs a Code Mode script (ADR 0042) as `caller`: one at a time per user, in a throwaway worker
   * (`SANDBOX.load()`: the code is new every time). The source goes in the invocation.
   */
  async runCode(input: { code: string; caller: CodeCaller }): Promise<CodeResult> {
    const started = Date.now();
    const empty = { logs: [], operations: [], pending: [] };
    const built = await buildScript(input.code);
    if (!built.ok) {
      return {
        ok: false,
        error: { code: "syntax", message: built.message },
        ...empty,
        durationMs: Date.now() - started,
      };
    }
    // One script per user at a time: a lease row in the client's schema (stage 68 step 4).
    const userId = input.caller.user.id;
    const lease = await acquireCodeModeLease(this.#env.DB, userId, this.#codeTimeoutMs + 5_000);
    if (!lease) {
      return {
        ok: false,
        error: {
          code: "concurrency_limit",
          message: "Another Code Mode script of yours is still running; wait for it to finish",
        },
        ...empty,
        durationMs: Date.now() - started,
      };
    }
    const run: RunState = {
      runId: `code-${crypto.randomUUID()}`,
      extensionId: "(code)",
      code: { caller: input.caller, pending: [], calls: 0 },
      modules: new Set(["ops", ...GATEKEEPER_MODULES]),
      user: input.caller.user,
      permissions: { read: [], write: [], operations: [], modules: ["ops"] },
      deadline: Date.now() + this.#codeTimeoutMs,
      logs: [],
      operations: [],
    };
    const host = new RunHost(this.#env, run);
    let worker: SandboxWorker | undefined;
    let outcome: Awaited<
      ReturnType<typeof invoke<CodeEntrypoint, Awaited<ReturnType<CodeEntrypoint["run"]>>>>
    >;
    try {
      worker = this.#loader.load(codeWorkerCode(built.script));
      outcome = await invoke<CodeEntrypoint, Awaited<ReturnType<CodeEntrypoint["run"]>>>(
        worker,
        this.#codeTimeoutMs,
        (ep) => ep.run(host),
        host,
      );
    } finally {
      await releaseCodeModeLease(this.#env.DB, userId, lease);
    }
    const response =
      "error" in outcome
        ? { ok: false as const, error: outcome.error }
        : isResponse(outcome.value)
          ? outcome.value
          : {
              ok: false as const,
              error: { code: "crashed", message: "The script returned no result" },
            };
    const logs = ("logs" in response && Array.isArray(response.logs) ? response.logs : []).map(
      (l) => ({
        level: (["log", "info", "warn", "error"].includes(l.level) ? l.level : "log") as
          | "log"
          | "info"
          | "warn"
          | "error",
        message: String(l.message),
      }),
    );
    let truncated = Boolean("dropped" in response && response.dropped);
    let value: unknown;
    if (response.ok) {
      value = response.value;
      const size = JSON.stringify(value ?? null).length;
      if (size > CODE_MAX_VALUE_BYTES) {
        truncated = true;
        value = {
          truncated: true,
          bytes: size,
          preview: JSON.stringify(value).slice(0, 2_000),
          message: `The result is larger than ${CODE_MAX_VALUE_BYTES} bytes; return less (e.g. counts or ids)`,
        };
      }
    }
    return {
      ok: response.ok,
      ...(response.ok ? { value: value ?? null } : { error: response.error }),
      logs,
      operations: run.operations,
      pending: run.code?.pending ?? [],
      durationMs: Date.now() - started,
      ...(truncated ? { truncated: true } : {}),
    };
  }

  /**
   * Runs a saved A2UI producer (ADR 0346) as `caller`, on its stable key (`SANDBOX.get`): the
   * same version reuses the cached worker for every viewer. The worker keeps nothing between runs;
   * the viewer is in this run's host, which answers only read operations.
   */
  async runProducer(input: ProducerRun): Promise<ProducerResult> {
    const started = Date.now();
    const workerId = this.#clientWorkerId(await producerWorkerId(input.ref, input.source));
    let buildError: string | null = null;
    const worker = this.#loader.get(workerId, async () => {
      const built = await buildProducer(input.source);
      if (!built.ok) {
        buildError = built.message;
        throw new Error(built.message);
      }
      return producerWorkerCode(built.script);
    });
    const run: RunState = {
      runId: `producer-${crypto.randomUUID()}`,
      extensionId: `(producer ${input.ref})`,
      code: { caller: input.caller, pending: [], calls: 0, readOnly: true },
      modules: new Set(["ops"]),
      user: input.caller.user,
      permissions: { read: [], write: [], operations: [], modules: ["ops"] },
      deadline: Date.now() + this.#codeTimeoutMs,
      logs: [],
      operations: [],
    };
    const host = new RunHost(this.#env, run);
    const { input: scriptInput, now, timezone } = input;
    const outcome = await invoke<ProducerEntrypoint, RunResponse>(
      worker,
      this.#codeTimeoutMs,
      (ep) => ep.run({ input: scriptInput, now, timezone }, host),
      host,
    );
    const durationMs = Date.now() - started;
    if (buildError) {
      return { ok: false, error: { code: "build", message: buildError }, workerId, durationMs };
    }
    const response =
      "error" in outcome
        ? { ok: false as const, error: outcome.error }
        : isResponse(outcome.value)
          ? outcome.value
          : { ok: false as const, error: { code: "crashed", message: "No result" } };
    return response.ok
      ? { ok: true, value: response.value, workerId, durationMs }
      : { ok: false, error: response.error, workerId, durationMs };
  }

  /**
   * The AI summary of a proposal (model role `build`), cached by (extension, commit, base) in the
   * workspace DO; the model runs here, not in the DO. Null without AI or when the call fails.
   */
  async describeChange(input: {
    id: string;
    commit: string;
    base: string | null;
    prompt: string;
  }): Promise<{ text: string; model: string } | null> {
    const ws = workspaceStub(this.#env);
    const cached = await ws.cachedSummary(input.id, input.commit, input.base);
    if (cached) return cached;
    let summary: { text: string; model: string } | null = null;
    try {
      summary = await runBuildRole(this.#env, input.prompt);
    } catch (error) {
      console.error("build role failed", error);
      return null;
    }
    if (summary) await ws.storeSummary(input.id, input.commit, input.base, summary);
    return summary;
  }
}
