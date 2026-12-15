// An agent (ADR 0344): longer work beside the chat, done a slice at a time by the worker process
// (stage 72 step 4, ADR 1310), in place of the AgentJob Durable Object. It gets a brief, records by
// id, the person's memory read at start and a grant, never the thread. What it carries between
// slices is rows in the client's schema (core_agent_job_work, core_agent_job_message), so a slice
// cut off (a crash, a deploy's restart) costs at most that slice: the next one carries on.
//
// A slice is a job on the queue (kind `agent-slice`, keyed by the job; job-host.ts sets it). The
// handler starts each slice and lets go of the queue at once, so an agent's minutes of work never
// hold up the client's other jobs. One slice at a time per agent: a slice takes the job's lease
// for its length, and sets the job's wake-up past the lease as a watchdog, so a slice whose
// process died is run again once its lease has expired. A slice runs up to 8 model steps, then
// wakes the next; while changes wait for review only the reminder's wake-up stays. The 10-minute
// sweep (`sweepAgentJobs`, core's) still starts queued jobs and nudges quiet ones.
//
// It never blocks. Every call goes through the pipeline with a grant guard (core's grants.ts):
// filling an empty field or adding a note or task applies at once, anything else needing review
// goes into the job's change set, and the work moves on. Something outside the grant comes back as
// its own card. When it finishes it copies its results to the parent and to the database, then
// deletes its working rows; while changes still wait for the person, the work row and a reminder
// stay.
//
// Writes to the database go only through operations: `agent.report`, as its person.

import { type A2uiPart, prepareCard } from "@composable-os/agent-a2ui";
import {
  finishedJob,
  type JobBudget,
  type JobMessage,
  type JobUsage,
  jobResult,
  reachedLimit,
  runTurn,
  stepCostMicrousd,
  trimJobMessages,
} from "@composable-os/agent-core";
import {
  type ActingUser,
  type AssistantTool,
  agentInstructions,
  agentProfiles,
  BASE_OPERATIONS,
  type ChatModel,
  conversationRefs,
  coreRegistry,
  EMPTY_GRANT_USAGE,
  errorForLog,
  type Grant,
  type GrantUsage,
  grantGuard,
  type InvocationContext,
  invokeByName,
  jobSession,
  loadAgentSettings,
  loadGeneralSettings,
  memoryForAgent,
  parseFloor,
  parseToolOutput,
  pendingOf,
  type RateLimitBinding,
  RateLimitedError,
  rateLimit,
  redactorForEnv,
} from "@composable-os/core";
import { processHeld } from "@composable-os/core/held";
import { cancelWakeUpStatement, type JobBatch, type JobKind } from "@composable-os/core/queue";
import { type CrmDb, flag, jsonColumn } from "@composable-os/db";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { activeUser } from "../acting-user.ts";
import { aiContextFor } from "../ai.ts";
import { approvalExpiryDays } from "../approval-expiry.ts";
import { blobStoreFor, integrationRuntimeFor } from "../integrations.ts";
import { curatedToolName, type McpCaller } from "../mcp/tools.ts";
import {
  agentJobsFor,
  automationWiring,
  extensionHostFor,
  type OperationsEnv,
} from "../operations.ts";
import { runInClientEnv } from "../request-env.ts";
import type { AssistantAgent } from "./agent.ts";
import { threadStub } from "./http.ts";
import { AGENT_SLICE, type SlicePayload, sliceKey, wakeSlice } from "./job-host.ts";
import { type AssistantMcp, connectAssistantMcp } from "./mcp-client.ts";

export interface AgentJobEnv extends OperationsEnv {
  MCP_WRITE_RATE_LIMIT?: RateLimitBinding;
}

/** Model steps per slice: budgets are checked after every step, the slice just bounds a run. */
const SLICE_STEPS = 8;

/**
 * How long a slice holds the job: longer than 8 model steps take. A slice whose process died is
 * run again once this has passed (the watchdog wake-up).
 */
export const SLICE_LEASE_MS = 10 * 60_000;

/** How often a running slice reads its row, to stop soon after `agent.stop` says so. */
const STOP_POLL_MS = 1_000;

/** The card's words stay fresh without a write per token. */
const REPORT_EVERY_MS = 3_000;

interface JobSpec {
  id: string;
  userId: string;
  title: string;
  brief: string;
  role: string;
  profile: string | null;
  records: { object: string; id: string }[];
  grant: Grant;
  reviewEverything: boolean;
  /** The change set this job's staged work goes into. */
  changeSetId: string | null;
}

type Phase = "running" | "reviewing" | "finished";

type WorkChanges = Partial<{
  phase: Phase;
  spec: JobSpec;
  usage: JobUsage;
  grantUsage: GrantUsage;
  filled: number;
}>;

interface WorkRow {
  phase: Phase;
  spec: JobSpec;
  usage: JobUsage;
  grantUsage: GrantUsage;
  filled: number;
  awaitedUntil: string | null;
}

/** The queue's kind for agents' slices in `env`'s scope: each slice starts, and the job is let go. */
export function agentSliceKind(env: AgentJobEnv): JobKind<SlicePayload> {
  return {
    ...AGENT_SLICE,
    async handle(batch: JobBatch<SlicePayload>) {
      for (const job of batch.jobs) {
        const { jobId, reason } = job.payload;
        processHeld().waitUntil(
          runAgentSlice(env, jobId, reason).catch((error: unknown) =>
            console.error("agent slice failed to start", errorForLog(error)),
          ),
        );
        job.ack();
      }
    },
  };
}

/** Runs one slice of `jobId` (or its reminder) now, in `env`'s client. Resolves when it is done. */
export async function runAgentSlice(
  env: AgentJobEnv,
  jobId: string,
  reason: SlicePayload["reason"] = "work",
): Promise<void> {
  await runInClientEnv(env as unknown as Env, () => new AgentSlice(env, jobId).run(reason));
}

/** One slice of one agent: its rows, its lease, the work. */
class AgentSlice {
  readonly #env: AgentJobEnv;
  readonly #jobId: string;
  readonly #lease = crypto.randomUUID();

  constructor(env: AgentJobEnv, jobId: string) {
    this.#env = env;
    this.#jobId = jobId;
  }

  get #db(): CrmDb {
    return this.#env.DB;
  }

  get #scope(): string {
    return jobScopeOf(this.#env);
  }

  async #work(): Promise<WorkRow | null> {
    const row = await this.#db.query
      .selectFrom("core_agent_job_work")
      .select(["phase", "spec", "usage", "grant_usage", "filled", "awaited_until"])
      .where("job_id", "=", this.#jobId)
      .executeTakeFirst();
    if (!row) return null;
    return {
      phase: row.phase as Phase,
      spec: jsonColumn<JobSpec>(row.spec),
      usage: jsonColumn<JobUsage>(row.usage),
      grantUsage: jsonColumn<GrantUsage>(row.grant_usage),
      filled: Number(row.filled),
      awaitedUntil: row.awaited_until,
    };
  }

  async #save(changes: WorkChanges): Promise<void> {
    await this.#db.query
      .updateTable("core_agent_job_work")
      .set({
        ...(changes.phase ? { phase: changes.phase } : {}),
        ...(changes.spec ? { spec: JSON.stringify(changes.spec) } : {}),
        ...(changes.usage ? { usage: JSON.stringify(changes.usage) } : {}),
        ...(changes.grantUsage ? { grant_usage: JSON.stringify(changes.grantUsage) } : {}),
        ...(changes.filled !== undefined ? { filled: changes.filled } : {}),
        updated_at: new Date().toISOString(),
      })
      .where("job_id", "=", this.#jobId)
      .execute();
  }

  async #messages(): Promise<JobMessage[]> {
    const rows = await this.#db.query
      .selectFrom("core_agent_job_message")
      .select("message")
      .where("job_id", "=", this.#jobId)
      .orderBy("seq", "asc")
      .execute();
    return rows.map((r) => jsonColumn<JobMessage>(r.message));
  }

  async #append(messages: readonly JobMessage[]): Promise<void> {
    if (!messages.length) return;
    const last = await this.#db.query
      .selectFrom("core_agent_job_message")
      .select((eb) => eb.fn.max("seq").as("seq"))
      .where("job_id", "=", this.#jobId)
      .executeTakeFirst();
    const from = Number(last?.seq ?? 0);
    await this.#db.query
      .insertInto("core_agent_job_message")
      .values(
        messages.map((message, i) => ({
          job_id: this.#jobId,
          seq: from + i + 1,
          message: JSON.stringify(message),
        })),
      )
      .execute();
  }

  /** Takes the job for this slice, or null while another slice holds it. */
  async #take(): Promise<{ ok: true } | { ok: false; until: string | null }> {
    const now = new Date();
    const at = now.toISOString();
    const until = new Date(now.getTime() + SLICE_LEASE_MS).toISOString();
    const taken = await this.#db.query
      .updateTable("core_agent_job_work")
      .set({ lease: this.#lease, lease_expires_at: until })
      .where("job_id", "=", this.#jobId)
      .where((eb) => eb.or([eb("lease", "is", null), eb("lease_expires_at", "<=", at)]))
      .returning("job_id")
      .executeTakeFirst();
    if (taken) return { ok: true };
    const held = await this.#db.query
      .selectFrom("core_agent_job_work")
      .select("lease_expires_at")
      .where("job_id", "=", this.#jobId)
      .executeTakeFirst();
    return { ok: false, until: held?.lease_expires_at ?? null };
  }

  async #release(): Promise<void> {
    await this.#db.query
      .updateTable("core_agent_job_work")
      .set({ lease: null, lease_expires_at: null })
      .where("job_id", "=", this.#jobId)
      .where("lease", "=", this.#lease)
      .execute();
  }

  /** What the wake-up asked for: a slice of work, or the reminder while changes wait. */
  async run(reason: SlicePayload["reason"]): Promise<void> {
    const job = await this.#db.query
      .selectFrom("core_agent_job")
      .select("state")
      .where("id", "=", this.#jobId)
      .executeTakeFirst();
    if (!job) return;
    let work = await this.#work();
    if (!work) {
      // Started (or nudged) for the first time; a job that is no longer running has nothing left.
      if (job.state !== "running") return;
      await this.#seed();
      work = await this.#work();
      if (!work) return;
    }
    if (work.phase === "finished") return;
    if (work.phase === "reviewing" && reason !== "remind") return;
    if (work.phase === "running" && reason === "remind") return;
    const taken = await this.#take();
    if (!taken.ok) {
      // Another slice is working: it wakes the next. Should its process have died, this one runs
      // again once its lease has passed.
      if (work.phase === "running" && taken.until) {
        await wakeSlice(this.#db, this.#scope, this.#jobId, { at: new Date(taken.until) });
      }
      return;
    }
    try {
      if (work.phase === "reviewing") return await this.#remind();
      // The watchdog: should this process die mid-slice, the job runs again after the lease.
      await wakeSlice(this.#db, this.#scope, this.#jobId, {
        at: new Date(Date.now() + SLICE_LEASE_MS),
      });
      try {
        await this.#slice();
      } catch (error) {
        // Provider text may carry a key: redacted before it is logged or stored (redact.ts).
        const redact = redactorForEnv(this.#env);
        console.error("agent slice failed", redact(errorForLog(error)));
        await this.#finish("failed", {
          error: error instanceof Error ? redact(error.message).slice(0, 500) : "The agent failed",
        });
      }
    } finally {
      await this.#release();
    }
  }

  /** Reads the job's row, once, and writes what the agent is told. Never the thread. */
  async #seed(): Promise<void> {
    const env = this.#env;
    const db = env.DB;
    const row = await db.query
      .selectFrom("core_agent_job")
      .selectAll()
      .where("id", "=", this.#jobId)
      .executeTakeFirstOrThrow();
    const records = jsonColumn<JobSpec["records"]>(row.records);
    const spec: JobSpec = {
      id: row.id,
      userId: row.user_id,
      title: row.title,
      brief: row.brief,
      role: row.role,
      profile: row.profile,
      records,
      grant: jsonColumn<Grant>(row.access),
      reviewEverything: flag(row.review_everything),
      changeSetId: null,
    };
    // Memory and pending lines as they are now, read-only (ADR 0342): the line saved on the last
    // turn is here. The call passes no turn, so an agent can never write memory.
    const [only] = records.length === 1 ? records : [];
    const memory = await memoryForAgent(db.query, row.user_id, only);
    const lines = [
      `Your brief:\n${row.brief}`,
      records.length
        ? `The records you work on:\n${records.map((r) => `- ${r.object} ${r.id}`).join("\n")}`
        : "",
      memory ? `What the person has asked their assistant to remember:\n${memory}` : "",
    ].filter(Boolean);
    // A second slice that raced this one seeded it first: theirs stands.
    const seeded = await db.query
      .insertInto("core_agent_job_work")
      .values({
        job_id: this.#jobId,
        phase: "running" satisfies Phase,
        spec: JSON.stringify(spec),
        usage: JSON.stringify({ steps: 0, runningMs: 0, spentMicrousd: 0 } satisfies JobUsage),
        grant_usage: JSON.stringify(EMPTY_GRANT_USAGE),
        filled: 0,
        updated_at: new Date().toISOString(),
      })
      .onConflict((oc) => oc.column("job_id").doNothing())
      .returning("job_id")
      .executeTakeFirst();
    if (seeded) await this.#append([{ role: "user", content: lines.join("\n\n") }]);
  }

  // -------------------------------------------------------------------------------------------
  // The work

  async #user(userId: string): Promise<ActingUser> {
    const user = await activeUser(this.#env.DB, userId);
    if (!user) throw new Error("This person's account is closed");
    return user;
  }

  /**
   * Invocation context for this job: the agent's actor, its session and its guard. A slice passes
   * its own db and AI context, so its AI settings are read once.
   */
  #context(
    user: ActingUser,
    spec: JobSpec,
    guard?: InvocationContext["grantGuard"],
    slice?: { db: CrmDb; ai: ReturnType<typeof aiContextFor> },
  ) {
    const env = this.#env;
    const db = slice?.db ?? env.DB;
    const extensionHost = extensionHostFor(env);
    const integrations = integrationRuntimeFor(env);
    const blobs = blobStoreFor(env);
    const context: InvocationContext = {
      ...(integrations ? { integrations } : {}),
      ...(blobs ? { blobs } : {}),
      actor: "assistant",
      user,
      origin: { surface: "assistant", sessionId: jobSession(spec.id), jobId: spec.id },
      db,
      floor: parseFloor(env.APPROVAL_FLOOR),
      approvalExpiryDays: approvalExpiryDays(env.APPROVAL_EXPIRY_DAYS),
      ...(extensionHost ? { extensionHost } : {}),
      ...automationWiring(env),
      ...(slice?.ai ?? aiContextFor(env, db)),
      ...(guard ? { grantGuard: guard } : {}),
    };
    return context;
  }

  /** The tools: the granted operations, and `call_operation` for anything else (it comes back). */
  #tools(mcp: AssistantMcp, spec: JobSpec): AssistantTool[] {
    const allowed = new Set(
      [...spec.grant.operations, ...BASE_OPERATIONS].flatMap((name) => {
        const op = coreRegistry.get(name);
        return op ? [curatedToolName(op)] : [];
      }),
    );
    const kept = mcp.tools.filter(
      (t) => allowed.has(t.name) || t.name === "call_operation" || t.name === "describe_operations",
    );
    // A change outside the grant comes back as its own card, at once.
    return kept.map((tool) => ({
      ...tool,
      call: async (args) => {
        const result = await tool.call(args);
        const pending = result.isError ? undefined : pendingOf(parseToolOutput(result.text));
        if (pending && pending.changeSetId !== spec.changeSetId) {
          await this.#outsideCard(spec, pending.changeSetId, pending.actionId);
          return {
            ...result,
            modelText:
              "That was outside your grant, so it was set aside for the person as its own card. Carry on with the rest.",
          };
        }
        return result;
      },
    }));
  }

  /**
   * The person's thread, to tell of cards and changes. Still the AssistantAgent object until the
   * thread is rows (stage 72 step 3); where it is not bound (the Node host until then) nothing is
   * told, and the person sees the job's card when they look.
   */
  async #parent(userId: string): Promise<DurableObjectStub<AssistantAgent> | null> {
    const namespace = this.#env.ASSISTANT;
    if (!namespace) return null;
    try {
      return await threadStub(namespace, userId);
    } catch {
      return null;
    }
  }

  /** Calls the thread, never failing the agent's work for it. */
  async #tellParent(
    userId: string,
    call: (parent: DurableObjectStub<AssistantAgent>) => Promise<unknown>,
  ): Promise<void> {
    try {
      const parent = await this.#parent(userId);
      if (parent) await call(parent);
    } catch (error) {
      console.warn("agent: could not reach the thread", errorForLog(error));
    }
  }

  async #outsideCard(spec: JobSpec, changeSetId: string, actionId: string) {
    const part: A2uiPart = prepareCard(
      {
        a2ui: 1,
        root: {
          type: "approval",
          changeSetId,
          actionIds: [actionId],
          title: `Outside what you allowed: ${spec.title}`,
        },
      },
      { source: "host", text: `${spec.title} wants to do something outside what you allowed.` },
    );
    // Not awaited inline: the parent may be in a turn, and the work must not wait for it.
    processHeld().waitUntil(
      this.#tellParent(spec.userId, (parent) => parent.postCard(spec.userId, part, "agent")),
    );
  }

  /** The job's change set, titled, so the person reviews it as one. */
  async #openChangeSet(user: ActingUser, spec: JobSpec): Promise<JobSpec> {
    if (spec.changeSetId) return spec;
    const out = (await invokeByName(
      "changeset.begin",
      { title: spec.title },
      this.#context(user, spec),
    )) as { changeSetId: string };
    const next = { ...spec, changeSetId: out.changeSetId };
    await this.#save({ spec: next });
    return next;
  }

  async #report(
    spec: JobSpec,
    user: ActingUser,
    extra: {
      end?: { state: "done" | "failed" | "stopped" | "paused"; result?: string; error?: string };
      refs?: string[];
      remind?: string;
    } = {},
  ): Promise<string> {
    const work = (await this.#work()) as WorkRow;
    const usage = work.usage;
    const env = this.#env;
    const agentJobs = agentJobsFor(env);
    const out = (await invokeByName(
      "agent.report",
      {
        jobId: spec.id,
        steps: usage.steps,
        spentMicrousd: usage.spentMicrousd,
        fieldsFilled: work.filled,
        ...extra,
      },
      {
        actor: "human",
        user,
        origin: { surface: "system", jobId: spec.id },
        db: env.DB,
        ...(agentJobs ? { agentJobs } : {}),
      },
    )) as { state: string };
    return out.state;
  }

  async #slice(): Promise<void> {
    const env = this.#env;
    const db = env.DB;
    const work = (await this.#work()) as WorkRow;
    let spec = work.spec;
    const row = await db.query
      .selectFrom("core_agent_job")
      .select(["state", "budget"])
      .where("id", "=", spec.id)
      .executeTakeFirst();
    if (!row) return this.#cleanUp();
    // `agent.stop` says so in the database first.
    if (row.state === "stopped" || row.state === "cancelled") return this.#finish("stopped", {});
    if (row.state !== "running") return;
    const budget = jsonColumn<JobBudget>(row.budget);
    const user = await this.#user(spec.userId);
    spec = await this.#openChangeSet(user, spec);

    const ai = aiContextFor(env, db);
    const models = ai.models?.chatModels
      ? await ai.models.chatModels(spec.role as "assistant.subagent")
      : [];
    if (!models.length) throw new Error("AI is not configured for this deployment");

    const usage = work.usage;
    let filledSoFar = work.filled;
    // Each step's bookkeeping, written in order: a later write never lands before an earlier one.
    let saving: Promise<void> = Promise.resolve();
    const save = (changes: WorkChanges) => {
      saving = saving.then(() => this.#save(changes)).catch(() => {});
    };
    const guard = grantGuard({
      jobId: spec.id,
      grant: spec.grant,
      reviewEverything: spec.reviewEverything,
      used: work.grantUsage ?? EMPTY_GRANT_USAGE,
      onApplied: (used, filled) => {
        filledSoFar += filled;
        save({ grantUsage: used, filled: filledSoFar });
      },
    });
    const caller: McpCaller = {
      context: this.#context(user, spec, guard, { db, ai }),
      async consumeWrite() {
        const writes = await rateLimit(env.MCP_WRITE_RATE_LIMIT, `job:${spec.id}`);
        if (!writes.ok) {
          throw new RateLimitedError(
            `Rate limit: too many changes this minute. Retry in ${writes.retryAfterSeconds}s.`,
            { retryAfterSeconds: writes.retryAfterSeconds },
          );
        }
      },
    };
    const mcp = await connectAssistantMcp(caller);
    const started = Date.now();
    const abort = new AbortController();
    // `agent.stop` says so in the row; the slice stops after its current step.
    const stopWatch = setInterval(() => {
      db.query
        .selectFrom("core_agent_job")
        .select("state")
        .where("id", "=", spec.id)
        .executeTakeFirst()
        .then((now) => {
          if (now?.state === "stopped" || now?.state === "cancelled") abort.abort();
        })
        .catch(() => {});
    }, STOP_POLL_MS);
    const running = () => ({ ...usage, runningMs: usage.runningMs + Date.now() - started });
    let lastReport = Date.now();
    let result: Awaited<ReturnType<typeof runTurn>>;
    try {
      const settings = await loadGeneralSettings(db.query);
      const profile = spec.profile ? agentProfiles.get(spec.profile) : undefined;
      result = await runTurn({
        models,
        system: agentInstructions({
          name: settings.assistantName,
          user: { name: user.name, role: user.role },
          orgName: settings.orgName,
          title: spec.title,
          instructions: profile?.instructions,
          grant: spec.grant,
          reviewEverything: spec.reviewEverything,
          serverInstructions: mcp.instructions,
        }),
        messages: trimJobMessages(await this.#messages()),
        tools: this.#tools(mcp, spec),
        emit: () => {},
        maxSteps: SLICE_STEPS,
        signal: abort.signal,
        onStep: (step) => {
          usage.steps += 1;
          const model = models.find((m: ChatModel) => m.modelId === step.modelId);
          usage.spentMicrousd += stepCostMicrousd(step, model?.pricing);
          save({ usage: running() });
          if (Date.now() - lastReport >= REPORT_EVERY_MS) {
            lastReport = Date.now();
            processHeld().waitUntil(this.#tell(spec));
          }
        },
        stopAfterStep: () => reachedLimit(budget, running()) !== null,
      });
    } finally {
      clearInterval(stopWatch);
      await mcp.close();
      await saving;
    }
    usage.runningMs += Date.now() - started;
    await this.#save({ usage });
    await this.#append(result.response);

    if (result.status === "error") {
      return this.#finish("failed", { error: (result.error ?? "The model failed").slice(0, 500) });
    }
    const messages = await this.#messages();
    if (result.status === "stopped") return this.#finish("stopped", {});
    if (finishedJob(messages)) return this.#finish("done", { result: jobResult(messages) });
    const limit = reachedLimit(budget, usage);
    if (limit === "spend") return this.#pause(spec, user);
    if (limit) {
      return this.#finish("stopped", {
        error:
          limit === "steps"
            ? `It reached its limit of ${budget.steps} steps.`
            : `It reached its limit of ${budget.minutes} minutes.`,
      });
    }
    const state = await this.#report(spec, user, { refs: await this.#refs() });
    await this.#tell(spec);
    if (state === "stopped" || state === "cancelled") return this.#finish("stopped", {});
    // The next slice, at once (it replaces this slice's watchdog).
    await wakeSlice(db, this.#scope, this.#jobId);
  }

  /** The records and emails it has seen, for erase (ADR 0320). */
  async #refs(): Promise<string[]> {
    return (await conversationRefs(await this.#messages())).slice(0, 100);
  }

  /** Tells the open chats to read the job again. */
  async #tell(spec: JobSpec): Promise<void> {
    await this.#tellParent(spec.userId, (parent) => parent.jobChanged(spec.userId, spec.id));
  }

  async #pause(spec: JobSpec, user: ActingUser): Promise<void> {
    await this.#report(spec, user, { end: { state: "paused" }, refs: await this.#refs() });
    await this.#tell(spec);
    // Nothing runs until "Allow $X more" puts it back in line and `begin` is called.
    await this.#cancelWakeUp("work");
  }

  async #finish(
    state: "done" | "failed" | "stopped",
    outcome: { result?: string; error?: string },
  ): Promise<void> {
    const work = (await this.#work()) as WorkRow;
    const spec = work.spec;
    const env = this.#env;
    const db = env.DB;
    const user = await this.#user(spec.userId);
    const result = outcome.result ?? (jobResult(await this.#messages()) || undefined);
    await this.#report(spec, user, {
      end: {
        state,
        ...(result ? { result: result.slice(0, 40_000) } : {}),
        ...(outcome.error ? { error: outcome.error } : {}),
      },
      refs: await this.#refs(),
    });
    const row = await db.query
      .selectFrom("core_agent_job")
      .select(["mode", "state"])
      .where("id", "=", spec.id)
      .executeTakeFirst();
    const toReview = await this.#pendingCount(spec);
    await this.#save({ phase: toReview ? "reviewing" : "finished" });
    // An awaited job's words go back through the tool call that waits for it (`wait`, which reads
    // the row). Telling the parent now would wait for that same turn.
    const waited = work.awaitedUntil !== null && Date.parse(work.awaitedUntil) > Date.now();
    if (row?.mode === "background" && !waited) {
      await this.#tellParent(spec.userId, (parent) =>
        parent.jobFinished(spec.userId, {
          jobId: spec.id,
          title: spec.title,
          state: row.state,
          text: result ?? outcome.error ?? `${spec.title} has finished.`,
          changeSetId: toReview ? spec.changeSetId : null,
          toReview,
        }),
      );
    }
    await this.#cancelWakeUp("work");
    if (toReview) {
      // Only the reminder stays: what the agent read and said is gone.
      await db.query
        .deleteFrom("core_agent_job_message")
        .where("job_id", "=", this.#jobId)
        .execute();
      await this.#scheduleReminder();
      return;
    }
    await this.#cleanUp();
  }

  /** Cancels the job's waiting wake-up of `reason` (a slice's watchdog, or the reminder). */
  async #cancelWakeUp(reason: SlicePayload["reason"]): Promise<void> {
    await this.#db.batch([
      cancelWakeUpStatement(this.#db, AGENT_SLICE.name, sliceKey(this.#jobId, reason)),
    ]);
  }

  async #pendingCount(spec: Pick<JobSpec, "id">): Promise<number> {
    const db = this.#env.DB;
    const now = new Date().toISOString();
    const row = await db.query
      .selectFrom("core_pending_action as p")
      .innerJoin("core_change_set as c", "c.id", "p.change_set_id")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where("c.session_id", "=", jobSession(spec.id))
      .where("p.status", "=", "pending")
      .where("p.expires_at", ">", now)
      .executeTakeFirst();
    return Number(row?.n ?? 0);
  }

  async #scheduleReminder(): Promise<void> {
    const settings = await loadAgentSettings(this.#env.DB.query);
    await wakeSlice(this.#db, this.#scope, this.#jobId, {
      reason: "remind",
      at: new Date(Date.now() + settings.reminderHours * 3_600_000),
    });
  }

  /** Changes still waiting: say so, and come back. None: nothing is left to keep. */
  async #remind(): Promise<void> {
    const { spec } = (await this.#work()) as WorkRow;
    if (!(await this.#pendingCount(spec))) return this.#cleanUp();
    const user = await this.#user(spec.userId);
    await this.#report(spec, user, spec.changeSetId ? { remind: spec.changeSetId } : {});
    await this.#scheduleReminder();
  }

  /** Nothing is left to keep: the working rows and any waiting wake-up go. */
  async #cleanUp(): Promise<void> {
    const db = this.#db;
    await db.batch([
      cancelWakeUpStatement(db, AGENT_SLICE.name, sliceKey(this.#jobId, "work")),
      cancelWakeUpStatement(db, AGENT_SLICE.name, sliceKey(this.#jobId, "remind")),
      db.query.deleteFrom("core_agent_job_message").where("job_id", "=", this.#jobId),
      db.query.deleteFrom("core_agent_job_work").where("job_id", "=", this.#jobId),
    ]);
  }
}
