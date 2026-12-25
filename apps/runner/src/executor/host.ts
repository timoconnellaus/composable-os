// The host side of one run (ADR 0025, ADR 0043): a per-run object the executor passes to the
// sandbox as an argument, which the run reaches through the door with its token (stage 69). It is
// an RpcTarget only for the Workers test pool's Worker Loader, which the runner's products and
// two-client suites still run packs on until they move to Node (stage 97 step 4); on the Node host
// `cloudflare:workers` is a stand-in and RpcTarget a plain class.
//
// It holds everything about the run (who it acts as, the declared modules and permissions, the
// deadline, the logs and operations it collects), so the sandbox carries no run state of its own.
//
// `call(module, method, args)` is the only way extension code reaches the CRM:
// - only the declared modules answer (the entry module also only wires those);
// - `ops` invokes operations through the pipeline as the extension principal (actor `extension`),
//   or, for a Code Mode script, as the connected user (ADR 0042);
// - after the deadline, or once the run is over, every call is refused, so a run that timed out
//   cannot keep acting.
import { RpcTarget } from "cloudflare:workers";
import {
  type ActingUser,
  type ClientAddress,
  type CodeCaller,
  coreOperations,
  type EventSink,
  type ExtensionHost,
  errorForLog,
  ForbiddenError,
  gatekeeperNotOffered,
  type IntakeRuntime,
  inProductWords,
  intakeRuntime,
  invokeByName,
  jobsEventSink,
  joinsUnit,
  type LooksAfterLimit,
  type MineLimit,
  needsApprovalInUnit,
  notInUnit,
  OperationError,
  type OperationErrorCode,
  type Origin,
  type OutsidePrincipal,
  PendingApprovalError,
  type Permission,
  parseFloor,
  prepareRoutineMail,
  publicLimitBindings,
  type RateLimitBinding,
  refreshSchemaRegistry,
  resolveExtensionOperation,
  sendReadyTexts,
  type TestSimulation,
  type TodayLimits,
  type ToolCascade,
  testUnit,
  toOperationError,
  type WritesLimit,
} from "@composable-os/core";
import { type CrmDb, jsonColumnOf } from "@composable-os/db";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { openUnit } from "@composable-os/db/open-unit";
import type { ExtensionManifest } from "@composable-os/sdk";
import { inClientScope } from "../client-scope.ts";
import { connectionsOf, connectionsRuntime } from "../connections/client.ts";
import { runModelRole } from "../extensions/ai.ts";
import { CODE_MAX_CALLS } from "../extensions/code-mode.ts";
import { embedsFromEvents } from "../extensions/embeddings.ts";
import {
  boundGatekeeperCall,
  gatekeeperCall,
  gatekeeperErrorCode,
  routineMailConnection,
  WOULD_HAVE_SENT,
} from "../integrations/code.ts";
import { integrationRuntime } from "../integrations/runtime.ts";
import { HOST_METHODS, type HostModule, isGatekeeperModule, isHostModule } from "./worker-code.ts";

export const MAX_LOGS = 200;

export interface HostEnv {
  DB: CrmDb;
  APPROVAL_FLOOR?: string;
  /**
   * The public-write door's spam check (stage 29, ADR 0722): an optional secret, env-only. Unset,
   * forms take no answers from the public.
   */
  TURNSTILE_SECRET_KEY?: string;
  /**
   * The limits on public operations (ADR 0940): a tool's calls are counted per caller here (an
   * order start, a form's answers, a code check), in the same namespaces as cos-app's.
   */
  PUBLIC_CALLER_RATE_LIMIT?: RateLimitBinding;
  PUBLIC_CODE_SURGE_RATE_LIMIT?: RateLimitBinding;
}

/** A Code Mode run (ADR 0042): the script acts as the connected user, not as an extension. */
export interface CodeRun {
  caller: CodeCaller;
  pending: unknown[];
  calls: number;
  /** A saved A2UI producer (ADR 0346): only read operations answer. */
  readOnly?: boolean;
}

/** May a saved producer call this operation? Reads only, and never another producer. */
function readableByProducer(operation: string): boolean {
  if (operation.startsWith("a2ui.")) return false;
  return coreOperations.find((op) => op.name === operation)?.risk === "read";
}

export interface RunLog {
  level: string;
  message: string;
  data: unknown;
  at: string;
}

export interface RunOperation {
  operation: string;
  ok: boolean;
  code?: string;
  pendingActionId?: string;
  ms: number;
  /** Automation runs: the object the call touched, the step it ran in, and what it returned. */
  object?: string | null;
  step?: string | null;
  pending?: { actionId: string; changeSetId: string; expiresAt: string };
  /** Created / changed record ids, when the output names one. */
  recordId?: string;
  /** Records the call wrote (bulk calls: the input's ids), for the writes-per-hour rail. */
  writes?: number;
  /** Test mode: why the call was not run (RunOperationRecord.notRun). */
  notRun?: string;
}

/**
 * An automation run (ADR 0130): operations run as actor `automation` under the extension
 * principal, with the run's cascade tags on their origin, and post-commit events. In test mode
 * (ADR 0133) they run against `simulate` and send no events.
 */
/** Gatekeepers whose answers carry no outside text (a sent message's id): ADR 0590. */
const SEND_ONLY: ReadonlySet<string> = new Set(["email-send"]);

export interface AutomationRunContext {
  automationId: string;
  runId: string;
  depth: number;
  chain: string[];
  rootEventId: string;
  events?: EventSink;
  simulate?: TestSimulation;
}

export interface RunState {
  runId: string;
  extensionId: string;
  code?: CodeRun;
  automation?: AutomationRunContext;
  /** Set by the executor alone, for a proved pack it runs in the host process (ADR 2600). */
  inHost?: true;
  modules: ReadonlySet<HostModule>;
  user: ActingUser;
  permissions: ExtensionManifest["permissions"];
  /** Epoch ms after which every host call is refused. */
  deadline: number;
  logs: RunLog[];
  operations: RunOperation[];
  /**
   * Set when a customer or the public called the tool (ADR 0414): the run acts as that
   * principal. Its operation calls go through the pipeline's outside path, and it has no host
   * module but `ops`, `storage` and `log`.
   */
  outside?: { principal: OutsidePrincipal; tool: string; clientAddress?: ClientAddress };
  /** The tool this run is, from the installed manifest (ADR 0513); absent for automations. */
  tool?: {
    name: string;
    humanOnly: boolean;
    /** A person approves anyone else's call (ADR 0552). */
    personApproves?: boolean;
    permission: string | readonly string[] | null;
    startedBy?: string;
    /** startedBy approved another actor's call (stage 44: no health mark for such a run). */
    startedByApproval?: true;
    /** The staff account the tool was called for, and the actor (ExtensionCaller, ADR 0625). */
    calledBy?: { account: string; actor: string };
  };
  /** The automation cascade the tool was called in, carried on by its calls (ADR 0478). */
  cascade?: ToolCascade;
  /**
   * Who stands behind what the run writes (ADR 0590), from its verified caller: an AI's call, or
   * an automation not shipped in a pack's own code, is an AI's; otherwise the host's.
   */
  standing?: "ai" | "host";
  /** The values a person gave the tool (normal forms): what equals one of them is theirs. */
  given?: ReadonlySet<string>;
  /**
   * Set once the run used a model (`codemode:ai`) or read outside text through a gatekeeper:
   * what it writes from then on is an AI's (ADR 0590).
   */
  usedModel?: boolean;
  /**
   * The calling staff account's pack role limit to today (ADR 0553): the run's record reads and
   * writes of these objects reach today's records only, whatever the extension may read.
   */
  roleToday?: TodayLimits;
  /** With `roleToday`: the moment of the call that started the run; its day is the run's today. */
  roleTodayAt?: string;
  /** The carried clock the run's caller runs at (ADR 1060): every call of the run runs at it. */
  carriedAt?: string;
  /** The desk origin's address (ADR 0753), from the run's caller: where a hand-over page is. */
  deskOrigin?: string;
  /**
   * The calling staff account's pack role limit to the People it looks after (ADR 0889): the
   * run's record reads and writes of these objects reach those People's records only.
   */
  roleLooksAfter?: LooksAfterLimit;
  /**
   * The calling staff account's pack role reach through the records that name it (ADR 0755): the
   * run's record reads and writes of these objects reach only those records.
   */
  roleMine?: MineLimit;
  /** The calling staff account's pack role writes (ADR 1001). */
  roleWrites?: WritesLimit;
  /**
   * Set for a tool declared `risk: "read"` (ADR 0022 amendment, 2026-11-22): it may only read.
   * Its operation calls must be read operations, its storage answers `get` and `list` only, and
   * it has no gatekeeper. In a dry run (`dryRun`) it has no model either.
   */
  readOnly?: { dryRun: boolean; tool: string };
  /**
   * Set with `readOnly.dryRun`: the simulation the tool's operation calls run under, so they
   * reach nothing real either (read-only database, guarded runtimes, no audit, no usage).
   */
  simulate?: TestSimulation;
  /** In a dry run: the first thing the read-only sandbox refused (the tool then did not run). */
  refusedInDryRun?: string;
  /**
   * In a draft scope (stage 87 step 2, ADR 1091): the first gatekeeper call the run made, which
   * was refused because nothing sends from a draft. Its failure is the draft's, never the
   * extension's: it does not count towards quarantine, and the step is not tried again.
   */
  wouldHaveSent?: string;
}

type Envelope =
  | { ok: true; value: unknown }
  | { ok: false; error: { code: string; message: string; details?: unknown } };

function json(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value ?? null));
}

function errorEnvelope(error: unknown): Envelope {
  const typed = toOperationError(error);
  return {
    ok: false,
    error: {
      code: typed.code,
      message: typed.code === "internal" ? "Internal error" : typed.message,
      ...(typed.code !== "internal" && typed.details !== undefined
        ? { details: typed.details }
        : {}),
    },
  };
}

/** A call of an operation inside a unit, as `ops.call` makes it. */
export type UnitCall = (...args: unknown[]) => Promise<unknown>;

/** The most calls saved as one unit, and the longest it may take: the client's writes wait for it. */
export const UNIT_MAX_CALLS = 20;
export const UNIT_MAX_MS = 5_000;

/** Why several saves could not be made as one. */
class UnitError extends ForbiddenError {
  override name = "UnitError";
  constructor(message: string) {
    super(message, { rule: "unit" });
  }
}

export class RunHost extends RpcTarget {
  readonly #env: HostEnv;
  readonly #run: RunState;
  #closed = false;
  /** While `together` runs: the run's other calls would wait for the lock the unit holds. */
  #unitOpen = false;
  #unitCalls: Promise<unknown> = Promise.resolve();
  /** The gatekeepers offered to the run's business, read once a run (stage 73 step 7). */
  #offered: Promise<ReadonlySet<string>> | undefined;

  constructor(env: HostEnv, run: RunState) {
    super();
    this.#env = env;
    this.#run = run;
  }

  /** Ends the run: later calls (a timed-out run still executing) are refused. */
  close(): void {
    this.#closed = true;
  }

  /**
   * A host module's call from the run, through the door: a request of its own, with no client
   * scope, so each call enters its client's scope again (stage 66 step 5, ADR 0617).
   */
  call(module: string, method: string, args: unknown[]): Promise<unknown> {
    return inClientScope(this.#env, () => this.#call(module, method, args));
  }

  async #call(module: string, method: string, args: unknown[]): Promise<unknown> {
    const run = this.#run;
    if (this.#closed) throw new Error("This run has ended; the host no longer answers it");
    if (Date.now() > run.deadline) throw new Error("The run passed its deadline");
    if (!isHostModule(module) || !run.modules.has(module)) {
      throw new Error(`Host module "${module}" is not declared by ${run.extensionId}`);
    }
    if (!(HOST_METHODS[module] as readonly string[]).includes(method)) {
      throw new Error(`codemode:${module} has no ${method}`);
    }
    if (this.#unitOpen && module !== "log") {
      throw new Error(
        `codemode:${module} cannot be used while a unit is open: use the ops ctx.together gives, ` +
          "and do the rest before or after it",
      );
    }
    // Words the extension writes (a notice, a task, a status line) are the product's (ADR 1400).
    const list = Array.isArray(args) ? inProductWords(args) : [];
    if (run.readOnly) this.#assertReadOnly(module, method);
    // A tool running for a customer sends nothing out and spends no model budget for them: it
    // reads and writes that customer's records, and keeps its own state.
    if (run.outside && module !== "ops" && module !== "storage" && module !== "log") {
      throw new Error(`codemode:${module} is not available in a tool called by a customer`);
    }
    switch (module) {
      case "ops":
        if (run.code) return this.#codeCall(run.code, list);
        return run.automation ? this.#automationCall(run.automation, list) : this.#crmCall(list);
      case "storage":
        return this.#storage(method as "get" | "set" | "del" | "list", list);
      case "log":
        return this.#log(list);
      case "routine-mail":
        return this.#routineMail(list);
      case "ai":
        // A model's words may reach what the run writes from now on (ADR 0590).
        run.usedModel = true;
        return json(
          await runModelRole(this.#env, method as "summarise" | "extract" | "classify", list),
        );
      default:
        if (isGatekeeperModule(module)) {
          // A gatekeeper's answer may carry outside text (a web page, a mailbox, an MCP server's
          // reply): what the run writes from now on is an AI's, as after a model (ADR 0590, the
          // fourth review). Only the two that send and answer with an id do not.
          if (!SEND_ONLY.has(module)) run.usedModel = true;
          return this.#gatekeeper(module, method, list);
        }
        throw new Error(`Unknown host module ${module}`);
    }
  }

  /** Who stands behind what this run writes (ADR 0590), for the pipeline's marks. */
  #marks(): { markStanding: "ai" | "host"; markGiven?: ReadonlySet<string> } {
    const run = this.#run;
    // After a model or outside text, nothing the run writes is a person's, not even what equals
    // their input (the model may have chosen it).
    if (run.usedModel) return { markStanding: "ai" };
    if (run.standing === "ai") return { markStanding: "ai" };
    return { markStanding: "host", ...(run.given ? { markGiven: run.given } : {}) };
  }

  /** A read tool's sandbox (RunState.readOnly): refuses what is not a read, before it runs. */
  #assertReadOnly(module: string, method: string): void {
    const ro = this.#run.readOnly;
    if (!ro) return;
    const refuse = (what: string) => {
      if (ro.dryRun) this.#run.refusedInDryRun ??= what;
      throw new Error(
        `${ro.tool} is a read tool (risk "read"), so it cannot ${what}. Declare the tool's risk ` +
          "as write (or higher) if it changes anything.",
      );
    };
    if (module === "storage" && method !== "get" && method !== "list") refuse("write its storage");
    if (isGatekeeperModule(module)) refuse(`use codemode:${module}`);
    if (module === "ai" && ro.dryRun) refuse("use a model in a dry run");
  }

  /** Whether `operation` is a read: a core read, or a read tool of an installed extension. */
  async #isRead(operation: string): Promise<boolean> {
    const core = coreOperations.find((op) => op.name === operation);
    if (core) return core.risk === "read";
    if (!operation.startsWith("x.")) return false;
    const tool = await resolveExtensionOperation(this.#env.DB.query, operation);
    return tool?.risk === "read";
  }

  /** The public-write door's runtime, from this Worker's Turnstile secret (ADR 0722). */
  #intake(): IntakeRuntime {
    return intakeRuntime(this.#env.TURNSTILE_SECRET_KEY);
  }

  /** Where a tool's own calls' events go: jobs in the client's queue (stage 68 step 8). */
  #events(): { events?: EventSink } {
    return { events: jobsEventSink(jobScopeOf(this.#env)) };
  }

  /**
   * For a call of another extension's tool (`x.<id>.<tool>`, stage 42: Courses' automation asks
   * Programs to assign a program): this runner's own extension host, which runs it in its own
   * sandbox under its own extension's permissions. Loaded when needed (runner.ts imports this file).
   */
  async #tools(operation: string): Promise<{ extensionHost?: ExtensionHost }> {
    if (!operation.startsWith("x.")) return {};
    const { extensionHost } = await import("../runner.ts");
    return { extensionHost: extensionHost(this.#env as never) };
  }

  /**
   * A tool's own calls are made from the tool's extension; inside an automation cascade they keep
   * its depth, chain and root event, so the cascade rails hold across the tool (ADR 0478).
   */
  #toolOrigin(): Origin {
    const run = this.#run;
    const c = run.cascade;
    return {
      surface: "extension",
      extensionId: run.extensionId,
      ...(c
        ? {
            depth: c.depth,
            chain: c.chain.slice(-10),
            rootEventId: c.rootEventId,
            ...(c.automationId ? { automationId: c.automationId } : {}),
            ...(c.runId ? { runId: c.runId } : {}),
          }
        : {}),
    };
  }

  /**
   * `ctx.together` (ADR 2601): what `work` calls through the `call` it is given is saved as one
   * unit, or not at all. For a pack running in the host process only (in-host.ts): it is not a host
   * module's method, so nothing in the sandbox can reach it, and a run that was not started in the
   * host is refused here too.
   *
   * `work` answers whether the pack's code finished: false (it threw) undoes the unit. A save that
   * failed undoes it whatever the pack's code made of the failure.
   */
  together(work: (call: UnitCall) => Promise<boolean>): Promise<unknown> {
    return inClientScope(this.#env, async () => {
      try {
        await this.#together(work);
        return { ok: true, value: null };
      } catch (error) {
        return json(errorEnvelope(error));
      }
    });
  }

  async #together(work: (call: UnitCall) => Promise<boolean>): Promise<void> {
    const run = this.#run;
    if (this.#closed) throw new UnitError("This run has ended; the host no longer answers it");
    if (!run.inHost) throw new UnitError("Only a pack running in the host can save together");
    if (!run.modules.has("ops")) throw new UnitError('Host module "ops" is not declared');
    if (run.outside) {
      throw new UnitError("A tool called by a customer cannot save together yet; save one by one");
    }
    if (run.code || run.readOnly) {
      throw new UnitError("Only a tool or an automation that may write can save together");
    }
    if (this.#unitOpen) throw new UnitError("A unit is already open in this run");
    const left = Math.min(UNIT_MAX_MS, run.deadline - Date.now());
    if (left <= 0) throw new OperationError("timeout", "The run passed its deadline");
    this.#unitOpen = true;
    try {
      const until = Date.now() + left;
      const first = run.operations.length;
      try {
        if (run.automation?.simulate) await this.#inTestUnit(run.automation.simulate, work, until);
        else await this.#inUnit(work, until);
      } catch (error) {
        for (const done of run.operations.slice(first)) {
          if (!done.ok) continue;
          // Not kept: the run history says so, and no count of what the run wrote includes it.
          done.ok = false;
          done.code = "undone";
          delete done.recordId;
        }
        throw error;
      }
    } finally {
      this.#unitOpen = false;
    }
  }

  /** Test mode saves nothing: the calls are simulated, held to what a unit may do. */
  async #inTestUnit(
    simulate: TestSimulation,
    work: (call: UnitCall) => Promise<boolean>,
    until: number,
  ): Promise<void> {
    const unit = testUnit(simulate);
    try {
      await this.#work(work, this.#env.DB, until);
    } catch (error) {
      await this.#unitCalls;
      unit.undo();
      throw error;
    }
  }

  async #inUnit(work: (call: UnitCall) => Promise<boolean>, until: number): Promise<void> {
    const unit = await openUnit(this.#env.DB, until - Date.now(), (what, error) =>
      console.error(`cos-runner: ${what}`, this.#run.extensionId, errorForLog(error)),
    );
    try {
      await this.#work(work, unit.db, until);
      // The run may have been ended while the last call ran: what it was doing is not kept.
      if (this.#closed) throw new UnitError("This run has ended, so nothing was saved");
      await unit.keep();
    } catch (error) {
      await unit.undo("it was undone");
      // A call still running when the time ran out finds the unit ended, and is counted below.
      await this.#unitCalls;
      throw error;
    }
  }

  /** Runs `work`, its calls one at a time through `db`. Throws when the unit may not be kept. */
  async #work(work: (call: UnitCall) => Promise<boolean>, db: CrmDb, until: number): Promise<void> {
    const run = this.#run;
    // What is left now: waiting for the client's lock may have used most of it, or all.
    const left = until - Date.now();
    const late = new OperationError(
      "timeout",
      "Saving together took longer than it may, so nothing was saved",
    );
    if (left <= 0) throw late;
    let failed: OperationError | undefined;
    /** No call is taken any more; `over`: nor is one that was waiting its turn. */
    let closing = false;
    let over = false;
    let calls = 0;
    this.#unitCalls = Promise.resolve();
    const refuse = (operation: string, why: string | OperationError) => {
      const error = typeof why === "string" ? new UnitError(why) : why;
      failed ??= error;
      run.operations.push({ operation, ok: false, code: error.code, ms: 0 });
      return json(errorEnvelope(error));
    };
    const one = async (args: unknown[]): Promise<unknown> => {
      const operation = String(args[0]);
      if (over || this.#closed) return refuse(operation, "This unit has ended");
      if (failed) {
        return refuse(operation, "A save in this unit failed, so nothing more is saved in it");
      }
      calls += 1;
      if (calls > UNIT_MAX_CALLS) {
        return refuse(operation, `At most ${UNIT_MAX_CALLS} calls can be saved together`);
      }
      // The pipeline holds an open unit to these two; in test mode there is none to hold.
      const test = !db.unit;
      if (test && !joinsUnit(operation)) return refuse(operation, notInUnit(operation));
      const list = inProductWords(args);
      const reply = (
        run.automation
          ? await this.#automationCall(run.automation, list, db)
          : await this.#crmCall(list, db)
      ) as Envelope;
      if (test && run.operations.at(-1)?.pending) {
        run.operations.pop();
        return refuse(operation, needsApprovalInUnit(operation));
      }
      // A read that found nothing, or was refused, is the pack's to deal with. Anything else that
      // failed is a part of the unit that will not be saved, so none of it is.
      if (!reply.ok && !(joinsUnit(operation) && (await this.#isRead(operation)))) {
        failed ??= new OperationError(
          reply.error.code as OperationErrorCode,
          reply.error.message,
          reply.error.details,
        );
      }
      return reply;
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeUp = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(late), left);
    });
    const all = async () => {
      const finished = await work((...args) => {
        if (closing) return Promise.resolve(refuse(String(args[0]), "This unit has ended"));
        const next = this.#unitCalls.then(() => one(args));
        this.#unitCalls = next.catch(() => undefined);
        return next;
      });
      // A call the pack did not wait for is part of the unit all the same.
      closing = true;
      await this.#unitCalls;
      return finished;
    };
    try {
      const finished = await Promise.race([all(), timeUp]);
      if (failed) throw failed;
      if (!finished) throw new UnitError("The code saving together failed, so nothing was saved");
    } finally {
      closing = true;
      over = true;
      clearTimeout(timer);
    }
  }

  async #crmCall(args: unknown[], db: CrmDb = this.#env.DB): Promise<unknown> {
    const run = this.#run;
    const [name, input] = args;
    const started = Date.now();
    const operation = String(name);
    let reply: Envelope;
    try {
      if (run.readOnly && !(await this.#isRead(operation))) {
        if (run.readOnly.dryRun) run.refusedInDryRun ??= `call ${operation}`;
        throw new ForbiddenError(
          `${run.readOnly.tool} is a read tool (risk "read"), so it can only call read ` +
            `operations, not ${operation}. Declare the tool's risk as write (or higher) if it ` +
            "changes anything.",
          { operation, tool: run.readOnly.tool },
        );
      }
      const value = run.outside
        ? // As the customer who called the tool, never as the extension: the same principal and
          // the same seam, so which records the tool reaches is the host's decision.
          await invokeByName(operation, input ?? {}, {
            principal: run.outside.principal,
            tool: { extension: run.extensionId, tool: run.outside.tool },
            // Counted per caller, and wrong codes per caller (ADR 0940).
            publicLimits: publicLimitBindings(this.#env),
            ...(run.outside.clientAddress ? { clientAddress: run.outside.clientAddress } : {}),
            origin: this.#toolOrigin(),
            db: this.#env.DB,
            floor: parseFloor(this.#env.APPROVAL_FLOOR),
            ...this.#events(),
            ...(await this.#tools(operation)),
            // The public-write door's spam check, for its own operations (ADR 0722).
            ...(operation.startsWith("intake.") ? { intake: this.#intake() } : {}),
          })
        : await invokeByName(operation, input ?? {}, {
            actor: "extension",
            user: run.user,
            origin: this.#toolOrigin(),
            db,
            floor: parseFloor(this.#env.APPROVAL_FLOOR),
            extension: {
              id: run.extensionId,
              permissions: run.permissions,
              ...(run.tool ? { tool: run.tool } : {}),
            },
            // The caller's pack role limit to today holds on every call of this run, and on the
            // runs of tools it calls (ADR 0553): the pipeline holds it before each operation.
            ...(run.roleToday ? { roleToday: run.roleToday } : {}),
            ...(run.roleToday && run.roleTodayAt ? { roleTodayAt: run.roleTodayAt } : {}),
            ...(run.roleLooksAfter ? { roleLooksAfter: run.roleLooksAfter } : {}),
            ...(run.roleMine ? { roleMine: run.roleMine } : {}),
            ...(run.roleWrites ? { roleWrites: run.roleWrites } : {}),
            // The carried clock (ADR 1060): the run's, from its caller; the pipeline checks it.
            ...(run.carriedAt ? { carriedAt: run.carriedAt } : {}),
            ...(run.deskOrigin ? { deskOrigin: run.deskOrigin } : {}),
            // Who stands behind what the tool writes (ADR 0590): its caller, not the extension.
            ...this.#marks(),
            ...(run.simulate ? { simulate: run.simulate } : this.#events()),
            ...(await this.#tools(operation)),
          });
      // A read it made was not run in the dry run (it reached a gatekeeper or a model): the
      // tool's answer is incomplete, so the tool counts as not run too.
      if (run.simulate && (value as { $notRunInTestMode?: unknown } | null)?.$notRunInTestMode) {
        run.refusedInDryRun ??= `call ${operation}`;
      }
      reply = { ok: true, value };
    } catch (error) {
      reply = errorEnvelope(error);
    }
    run.operations.push({
      operation,
      ok: reply.ok,
      ...(reply.ok ? {} : { code: reply.error.code }),
      ms: Date.now() - started,
    });
    return json(reply);
  }

  /**
   * `codemode:ops` in an automation run: actor `automation` under the extension principal, with
   * the run's cascade origin. A call the gate queues for review answers with the pending envelope
   * (as in Code Mode); the Workflow then waits for the decision.
   */
  async #automationCall(
    automation: AutomationRunContext,
    args: unknown[],
    db: CrmDb = this.#env.DB,
  ): Promise<unknown> {
    const run = this.#run;
    const [name, input, meta] = args;
    const operation = String(name);
    const started = Date.now();
    let reply: Envelope;
    let pending: RunOperation["pending"];
    try {
      const value = await invokeByName(operation, input ?? {}, {
        actor: "automation",
        user: run.user,
        origin: {
          surface: "automation",
          automationId: automation.automationId,
          runId: automation.runId,
          extensionId: run.extensionId,
          depth: automation.depth,
          chain: automation.chain,
          rootEventId: automation.rootEventId,
          ...(automation.simulate ? { test: true } : {}),
        },
        db,
        floor: parseFloor(this.#env.APPROVAL_FLOOR),
        extension: { id: run.extensionId, permissions: run.permissions },
        reason: `Automation ${automation.automationId}`,
        ...this.#marks(),
        ...(await this.#tools(operation)),
        ...(automation.events ? { events: automation.events } : {}),
        ...(automation.events && embedsFromEvents(this.#env) ? { embedViaEvents: true } : {}),
        ...(automation.simulate ? { simulate: automation.simulate } : {}),
      });
      reply = { ok: true, value };
    } catch (error) {
      if (error instanceof PendingApprovalError) {
        pending = {
          actionId: error.pending.actionId,
          changeSetId: error.pending.changeSetId,
          expiresAt: error.pending.expiresAt,
        };
        reply = { ok: true, value: error.pending };
      } else {
        reply = errorEnvelope(error);
      }
    }
    const value = reply.ok ? (reply.value as { id?: unknown; ids?: unknown } | null) : null;
    const notRun = (value as { $notRunInTestMode?: unknown; note?: unknown } | null)
      ?.$notRunInTestMode
      ? String((value as { note?: unknown }).note ?? "Not run in test mode")
      : undefined;
    const record = input as { object?: unknown; ids?: unknown } | null;
    const step = (meta as { step?: unknown } | null)?.step;
    run.operations.push({
      operation,
      ok: reply.ok,
      ...(reply.ok ? {} : { code: reply.error.code }),
      ...(pending ? { pendingActionId: pending.actionId, pending } : {}),
      ms: Date.now() - started,
      object: operation.startsWith("record.")
        ? typeof record?.object === "string"
          ? record.object
          : null
        : (operation.split(".")[0] ?? null),
      step: typeof step === "string" ? step : null,
      ...(!pending && typeof value?.id === "string" ? { recordId: value.id } : {}),
      writes: Array.isArray(record?.ids) ? record.ids.length : 1,
      ...(notRun ? { notRun } : {}),
    });
    return json(reply);
  }

  /** `codemode:ops` for a Code Mode script: the connected user's actor, through the gate. */
  async #codeCall(code: CodeRun, args: unknown[]): Promise<unknown> {
    const run = this.#run;
    const [name, input] = args;
    const operation = String(name);
    const started = Date.now();
    let reply: Envelope;
    let pendingActionId: string | undefined;
    code.calls += 1;
    if (code.calls > CODE_MAX_CALLS) {
      reply = {
        ok: false,
        error: {
          code: "limit",
          message: `A script may make at most ${CODE_MAX_CALLS} operation calls; use *Many operations for many records`,
        },
      };
    } else if (
      operation.startsWith("extension.") ||
      operation.startsWith("x.") ||
      operation === "code.run"
    ) {
      reply = {
        ok: false,
        error: {
          code: "forbidden",
          message: `${operation} cannot be called from a Code Mode script; call it as a tool`,
        },
      };
    } else if (code.readOnly && !readableByProducer(operation)) {
      reply = {
        ok: false,
        error: { code: "forbidden", message: `A saved card can only read; it called ${operation}` },
      };
    } else {
      const { caller } = code;
      try {
        const value = await invokeByName(operation, input ?? {}, {
          actor: caller.actor,
          user: caller.user,
          origin: caller.origin,
          db: this.#env.DB,
          floor: parseFloor(this.#env.APPROVAL_FLOOR),
          grantedPermissions: caller.grantedPermissions as Permission[] | undefined,
          reason: caller.reason ?? "Code Mode script",
          // A script's integration.call checks recipients against the person's words, too.
          ...(caller.request ? { personsWords: caller.request } : {}),
          approvalExpiryDays: caller.approvalExpiryDays,
        });
        reply = { ok: true, value };
      } catch (error) {
        if (error instanceof PendingApprovalError) {
          code.pending.push(error.pending);
          pendingActionId = error.pending.actionId;
          reply = { ok: true, value: error.pending };
        } else {
          reply = errorEnvelope(error);
        }
      }
    }
    run.operations.push({
      operation,
      ok: reply.ok,
      ...(reply.ok ? {} : { code: reply.error.code }),
      ...(pendingActionId ? { pendingActionId } : {}),
      ms: Date.now() - started,
    });
    return json(reply);
  }

  async #storage(op: "get" | "set" | "del" | "list", args: unknown[]): Promise<unknown> {
    const db = this.#env.DB.query;
    const key = String(args[0] ?? "");
    if (op !== "list" && (key.length < 1 || key.length > 512)) {
      throw new Error("Storage keys are 1 to 512 characters");
    }
    const ext = this.#run.extensionId;
    switch (op) {
      case "get": {
        const row = await db
          .selectFrom("core_extension_kv")
          .select("value")
          .where("extension_id", "=", ext)
          .where("key", "=", key)
          .executeTakeFirst();
        // A jsonb on Postgres can hold a bare string, which the driver hands back as it is.
        return row ? jsonColumnOf(db, row.value) : null;
      }
      case "set": {
        const value = JSON.stringify(args[1] ?? null);
        if (value.length > 128_000) throw new Error("Storage values are limited to 128 KB");
        const now = new Date().toISOString();
        await db
          .insertInto("core_extension_kv")
          .values({ extension_id: ext, key, value, updated_at: now })
          .onConflict((oc) =>
            oc.columns(["extension_id", "key"]).doUpdateSet({ value, updated_at: now }),
          )
          .execute();
        return null;
      }
      case "del":
        await db
          .deleteFrom("core_extension_kv")
          .where("extension_id", "=", ext)
          .where("key", "=", key)
          .execute();
        return null;
      case "list": {
        const rows = await db
          .selectFrom("core_extension_kv")
          .select(["key", "value"])
          .where("extension_id", "=", ext)
          .where("key", ">=", key)
          .where("key", "<", `${key}￿`)
          .orderBy("key")
          .limit(1000)
          .execute();
        return rows.map((r) => ({ key: r.key, value: jsonColumnOf(db, r.value) }));
      }
    }
  }

  /**
   * `codemode:routine-mail` (ADR 0590): a shipped extension's declared email, sent by the host.
   * Only an automation run answers: not a tool (whoever called it), not Code Mode, not a customer.
   * The extension, its automation and the run are this run's, set by the host; the core decides
   * the rest from the database (`prepareRoutineMail`) and the integration host sends each row.
   */
  async #routineMail(args: unknown[]): Promise<unknown> {
    const run = this.#run;
    const automation = run.automation;
    const started = Date.now();
    const reply = (value: Envelope) => {
      run.operations.push({
        operation: "routineMail.send",
        ok: value.ok,
        ...(value.ok ? {} : { code: value.error.code }),
        ms: Date.now() - started,
        object: "routine-mail",
        step: null,
        writes: 0,
      });
      return json(value);
    };
    if (!automation || run.code || run.outside || run.tool || run.readOnly) {
      return reply({
        ok: false,
        error: {
          code: "forbidden",
          message: "Routine mail is sent only by an automation of a shipped extension",
        },
      });
    }
    // Test mode (ADR 0133) sends nothing and records nothing.
    if (automation.simulate) {
      return reply({ ok: true, value: { sent: 0, held: 0, off: false, none: true } });
    }
    const env = this.#env as unknown as Env;
    const db = env.DB.query;
    try {
      await refreshSchemaRegistry(db);
      const connection = await routineMailConnection(env, automation.automationId);
      const prepared = await prepareRoutineMail(db, {
        extensionId: run.extensionId,
        automationId: automation.automationId,
        runId: automation.runId,
        connectionId: connection.connectionId,
        send: args[0],
      });
      let sent = 0;
      let held = 0;
      for (const done of prepared.done) {
        if (done.status === "sent" && done.routine) sent += 1;
        else if (done.status === "waiting" || !done.routine)
          held += done.status === "off" || done.status === "stopped" ? 0 : 1;
      }
      let off = prepared.off;
      for (const row of prepared.toSend) {
        // Through the connections process (stage 73), untyped: its back-pressure refusal
        // (`rate_limited`) must reach the run as it is, so the run waits rather than fails.
        const connections = connectionsOf(env);
        if (!connections) throw new Error("This host has no connections process");
        const outcome = await connectionsRuntime(env, connections).sendRoutineMessage({
          connectionId: connection.connectionId,
          id: row.id,
          resource: connection.resource,
        });
        if (outcome.status === "sent") sent += 1;
        else if (outcome.status === "waiting") held += 1;
        else if (outcome.status === "off") off = true;
      }
      // Its texts (ADR 0672), through the text connection: those ready now, and held ones to put
      // to a person. A text that did not go waits for the minute cron; the run is not failed.
      try {
        const texts = await sendReadyTexts(
          { db, integrations: integrationRuntime(env) },
          {
            ids: prepared.phone
              .filter((p) => p.channel === "text" && (p.status === "ready" || p.status === "held"))
              .map((p) => p.id),
          },
        );
        sent += texts.sent;
        held += texts.waiting;
      } catch (error) {
        console.warn("routine texts:", error instanceof Error ? error.message : error);
      }
      return reply({ ok: true, value: { sent, held, off, none: prepared.none } });
    } catch (error) {
      const code = error instanceof OperationError ? error.code : gatekeeperErrorCode(error);
      const message = error instanceof Error ? error.message : String(error);
      return reply({ ok: false, error: { code, message: message.slice(0, 2000) } });
    }
  }

  /** `codemode:<gatekeeper>`: org connections for an extension, the user's too for Code Mode. */
  async #gatekeeper(vendor: string, method: string, args: unknown[]): Promise<unknown> {
    const run = this.#run;
    const code = run.code;
    // Only a gatekeeper the host offers this business answers (stage 73 step 7): one it does not
    // (none here, or its provider's settings not set) is refused before any connection is read.
    if (!(await this.#offeredVendors()).has(vendor)) {
      const message = gatekeeperNotOffered(vendor);
      if (method === "call") return { ok: false, error: { code: "forbidden", message } };
      throw new Error(message);
    }
    if (run.automation) return this.#runAs(run.automation, vendor, method, args);
    const reply = json(
      await gatekeeperCall(this.#env as unknown as Env, {
        vendor,
        method,
        args,
        user: code ? code.caller.user : run.user,
        actor: code ? code.caller.actor : "extension",
        origin: code ? code.caller.origin : { surface: "extension", extensionId: run.extensionId },
        reason: code?.caller.reason,
        request: code?.caller.request,
      }),
    );
    const refused = (reply as { error?: { code?: string; message?: string } } | null)?.error;
    if (refused?.code === WOULD_HAVE_SENT) run.wouldHaveSent ??= refused.message ?? WOULD_HAVE_SENT;
    return reply;
  }

  /** What `availableVendors` answers for the run's business; read again after a failure. */
  #offeredVendors(): Promise<ReadonlySet<string>> {
    this.#offered ??= integrationRuntime(this.#env as unknown as Env)
      .availableVendors()
      .then((vendors) => new Set(vendors));
    return this.#offered.catch((error: unknown) => {
      this.#offered = undefined;
      throw error;
    });
  }

  /**
   * An automation step's gatekeeper call (ADR 0170): through the connection bound to the slot it
   * names, as that connection's owner. A pending outbound action is recorded like a queued CRM
   * write, so the Workflow waits for its decision (the review pause).
   */
  async #runAs(
    automation: AutomationRunContext,
    vendor: string,
    method: string,
    args: unknown[],
  ): Promise<unknown> {
    const run = this.#run;
    const started = Date.now();
    const { reply, pending } = await boundGatekeeperCall(this.#env as unknown as Env, {
      vendor,
      method,
      args,
      run: {
        automationId: automation.automationId,
        runId: automation.runId,
        extensionId: run.extensionId,
        depth: automation.depth,
        chain: automation.chain,
        rootEventId: automation.rootEventId,
        test: Boolean(automation.simulate),
      },
    });
    const refused = (reply as { error?: { code?: string; message?: string } }).error;
    if (refused?.code === WOULD_HAVE_SENT) run.wouldHaveSent ??= refused.message ?? WOULD_HAVE_SENT;
    if (method === "call") {
      const ok = (reply as { ok?: boolean }).ok === true;
      run.operations.push({
        operation: "integration.call",
        ok,
        ...(ok ? {} : { code: (reply as { error?: { code?: string } }).error?.code ?? "error" }),
        ...(pending
          ? {
              pendingActionId: pending.actionId,
              pending: {
                actionId: pending.actionId,
                changeSetId: pending.changeSetId,
                expiresAt: pending.expiresAt,
              },
            }
          : {}),
        ms: Date.now() - started,
        object: vendor,
        step: null,
        writes: 0,
      });
    }
    return json(reply);
  }

  #log(args: unknown[]): null {
    const run = this.#run;
    const [level, message, data] = args;
    if (run.logs.length < MAX_LOGS) {
      run.logs.push({
        level: ["info", "warn", "error"].includes(String(level)) ? String(level) : "info",
        message: String(message).slice(0, 2000),
        data: json(data),
        at: new Date().toISOString(),
      });
    }
    return null;
  }
}
