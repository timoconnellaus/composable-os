// Agents and approvals end to end (ADR 0344, ADR 0345, stage 17 acceptance criteria 7, 8 and the
// spoken approval of 12): the person's thread (rows, stage 72 step 3), agent jobs on the queue,
// the in-process tools and the scripted model, over real Postgres. The stand-in judge answers
// `grant.leastPrivilege` and `approval.intent` (AI_FAKE_MODEL).
import type { Principal } from "@composable-os/auth";
import {
  type AssistantEvent,
  type CoreOutput,
  devJudge,
  EMPTY_GRANT_USAGE,
  fakeStandIn,
  grantGuard,
  invokeByName,
  purgeAgentJobs,
  resolveActingUser,
  routineAgentStarter,
} from "@composable-os/core";
import { runDue } from "@composable-os/core/queue";
import { env } from "@composable-os/db/testing/env";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { AssistantHttpEnv } from "../src/server/assistant/http.ts";
import { type AgentJobEnv, runAgentSlice } from "../src/server/assistant/job.ts";
import { AGENT_SLICE, type SlicePayload } from "../src/server/assistant/job-host.ts";
import { assistantThread } from "../src/server/assistant/thread.ts";
import { agentJobsFor, type OperationsEnv } from "../src/server/operations.ts";
import { runInClientEnv } from "../src/server/request-env.ts";
import { threadState as state, turn } from "./assistant-helpers.ts";
import { rawSql } from "./database.ts";

const appEnv = env as unknown as AssistantHttpEnv;
const opsEnv = env as unknown as OperationsEnv;
const db = env.DB;

let n = 0;
async function member(role: "member" | "admin" = "member") {
  n += 1;
  const principal: Principal = {
    userId: `auth-agent-${Date.now()}-${n}`,
    email: `agents-${Date.now()}-${n}@example.com`,
    name: `Agent tester ${n}`,
    roles: [],
  };
  const user = await resolveActingUser(db, principal);
  await rawSql.run("UPDATE core_user SET role = ? WHERE id = ?", role, user.id);
  return { principal, user: { ...user, role } };
}
type Member = Awaited<ReturnType<typeof member>>;

const human = (user: Member["user"]) => {
  const agentJobs = agentJobsFor(opsEnv);
  return {
    actor: "human" as const,
    user,
    origin: { surface: "ui" as const },
    db,
    ...(agentJobs ? { agentJobs } : {}),
  };
};

const decision = (events: AssistantEvent[]) => {
  const result = events.find((e) => e.type === "tool-result" && e.tool === "decide_approval");
  if (result?.type !== "tool-result") throw new Error("no decision");
  return result.output as CoreOutput<"approval.decide">;
};

const orgIn = async (m: Member, name: string, website?: string) =>
  (await invokeByName(
    "organisation.create",
    { name, ...(website ? { website } : {}) },
    human(m.user),
  )) as { id: string };

const orgOf = async (m: Member, id: string) =>
  (await invokeByName("organisation.get", { id }, human(m.user))) as {
    website: string | null;
    name: string;
  };

const status = async (m: Member, jobId: string) => {
  const out = (await invokeByName(
    "agent.status",
    { jobId },
    human(m.user),
  )) as CoreOutput<"agent.status">;
  const [job] = out.jobs;
  if (!job) throw new Error("no job");
  return job;
};

const started = (events: AssistantEvent[]) => {
  const result = events.find((e) => e.type === "tool-result" && e.tool === "start_agent");
  if (result?.type !== "tool-result") throw new Error("no agent started");
  return result.output as { jobId: string; state: string; status: string };
};

const finished = (m: Member, jobId: string) =>
  vi.waitFor(
    async () => {
      const job = await status(m, jobId);
      expect(["done", "failed", "stopped"]).toContain(job.state);
      return job;
    },
    { timeout: 15_000, interval: 50 },
  );

const research = (m: Member, ids: string[]) =>
  turn(m.principal, {
    text: `Research these ${ids.length} accounts`,
    context: {
      path: "/organisations",
      selection: { object: "organisation", ids },
    },
  });

afterEach(() => {
  fakeStandIn.holdAgent = null;
});

// The worker process's part (stage 72 step 4): agents' slices are jobs on the client's queue, run
// here every 50 ms. Each slice starts and the queue lets go, as the worker's kind does.
let pumping: ReturnType<typeof setInterval> | null = null;
beforeAll(() => {
  let running = false;
  const kind = {
    ...AGENT_SLICE,
    async handle(batch: { jobs: readonly { payload: SlicePayload; ack(): void }[] }) {
      for (const job of batch.jobs) {
        void runAgentSlice(env as unknown as AgentJobEnv, job.payload.jobId, job.payload.reason);
        job.ack();
      }
    },
  };
  pumping = setInterval(() => {
    if (running) return;
    running = true;
    runDue({ db, kinds: [kind as never] })
      .catch(() => {})
      .finally(() => {
        running = false;
      });
  }, 50);
});
afterAll(() => {
  if (pumping) clearInterval(pumping);
});

/** The job's working rows, and its waiting wake-ups (a slice's or the reminder). */
const stored = async (jobId: string) => {
  const work = await rawSql.first<{ n: number }>(
    "SELECT count(*) AS n FROM core_agent_job_work WHERE job_id = ?",
    jobId,
  );
  const messages = await rawSql.first<{ n: number }>(
    "SELECT count(*) AS n FROM core_agent_job_message WHERE job_id = ?",
    jobId,
  );
  const reminder = await rawSql.first<{ due_at: string }>(
    "SELECT due_at FROM core_jobs WHERE kind = 'agent-slice' AND key = ? AND state = 'waiting'",
    `${jobId}:remind`,
  );
  return {
    rows: Number(work?.n ?? 0) + Number(messages?.n ?? 0),
    messages: Number(messages?.n ?? 0),
    reminder: reminder?.due_at ?? null,
  };
};

describe("agents", () => {
  it("runs in the background: fills what is empty, stages what is not, and Approve all applies it", async () => {
    const m = await member();
    const empty = await orgIn(m, "Bluegum Analytics");
    const filled = await orgIn(m, "Cobalt Dental", "https://cobalt.example.com");
    let release = () => {};
    fakeStandIn.holdAgent = new Promise<void>((resolve) => {
      release = resolve;
    });
    const events = await research(m, [empty.id, filled.id]);
    const start = started(events);
    expect(start.status).toBe("a2ui_card");
    const card = events.find((e) => e.type === "tool-result" && e.card);
    expect(card?.type === "tool-result" && card.card?.document?.root.type).toBe("agentJob");

    // The person keeps chatting while it works.
    const chat = await turn(m.principal, { text: "hello" });
    expect(chat.at(-1)).toMatchObject({ type: "turn-end", status: "done" });

    release();
    const job = await finished(m, start.jobId);
    expect(job.state).toBe("done");
    expect(job.fieldsFilled).toBe(1);
    expect(job.toReview).toBe(1);
    expect((await orgOf(m, empty.id)).website).toContain("found-");
    expect((await orgOf(m, filled.id)).website).toBe("https://cobalt.example.com");

    // Its report is in the thread, with one review.
    const thread = await vi.waitFor(
      async () => {
        const s = await state(m.principal);
        expect(JSON.stringify(s.items)).toContain("changeReview");
        return s;
      },
      { timeout: 5_000, interval: 50 },
    );
    expect(JSON.stringify(thread.items)).toContain("Researched 2 organisations");

    const applied = (await invokeByName(
      "approval.decide",
      { changeSetId: job.changeSetId, decision: "approve", via: "tap" },
      human(m.user),
    )) as CoreOutput<"approval.decide">;
    expect(applied.status).toBe("decided");
    expect((await orgOf(m, filled.id)).website).toContain("moved-");
    expect((await status(m, job.id)).toReview).toBe(0);
  });

  it("stops when asked, keeping what it did", async () => {
    const m = await member();
    const org = await orgIn(m, "Stopped Ltd");
    fakeStandIn.holdAgent = new Promise<void>(() => {});
    const start = started(await research(m, [org.id]));
    const out = (await invokeByName("agent.stop", { jobId: start.jobId }, human(m.user))) as {
      state: string;
    };
    expect(out.state).toBe("stopped");
    fakeStandIn.holdAgent = null;
    expect((await status(m, start.jobId)).state).toBe("stopped");
  });

  it("queues a fifth job, and starts it when a slot frees up", async () => {
    const m = await member();
    const org = await orgIn(m, "Busy Pty");
    fakeStandIn.holdAgent = new Promise<void>(() => {});
    const jobs: string[] = [];
    for (let i = 0; i < 5; i += 1) jobs.push(started(await research(m, [org.id])).jobId);
    const fifth = jobs.at(-1) as string;
    const queued = await status(m, fifth);
    expect(queued.state).toBe("queued");
    expect(queued.placeLabel).toBe("1st in line");
    await invokeByName("agent.stop", { jobId: jobs[0] as string }, human(m.user));
    expect((await status(m, fifth)).state).toBe("running");
    for (const id of jobs.slice(1)) await invokeByName("agent.stop", { jobId: id }, human(m.user));
    fakeStandIn.holdAgent = null;
  });

  it("refuses a grant wider than its starter in code, whatever the judge says", async () => {
    const m = await member();
    const org = await orgIn(m, "Wide Ltd");
    const assistant = { ...human(m.user), actor: "assistant" as const };
    await expect(
      invokeByName(
        "agent.start",
        {
          title: "Too much",
          brief: "Do a thing that needs a lot of access to the workspace.",
          records: [{ object: "organisation", id: org.id }],
          operations: ["organisation.get", "person.erase"],
        },
        assistant,
      ),
    ).rejects.toThrow(/person\.erase/);
    await expect(
      invokeByName(
        "agent.start",
        {
          title: "Memory",
          brief: "Save a line to memory for the person, please and thanks.",
          records: [{ object: "organisation", id: org.id }],
          operations: ["memory.propose"],
        },
        assistant,
      ),
    ).rejects.toThrow(/cannot be granted/);
  });

  it("stores a pack's agent as started by `extension`, within what the pack declared", async () => {
    const m = await member();
    const org = await orgIn(m, "Pack Started Ltd");
    // A pack's own code (actor extension) that may read organisations, and nothing else.
    const pack = {
      ...human(m.user),
      actor: "extension" as const,
      extension: {
        id: "packagent",
        permissions: {
          read: ["organisation"],
          write: [],
          operations: ["agent.start"],
          modules: ["ops"],
        } as never,
      },
    };
    const brief = {
      title: "Look them up",
      brief: "Read this organisation and report what its record says about it.",
      records: [{ object: "organisation", id: org.id }],
    };
    await expect(
      invokeByName(
        "agent.start",
        { ...brief, operations: ["organisation.get", "organisation.update"] },
        pack,
      ),
    ).rejects.toThrow(/organisation\.update.*may not write organisation/);
    const start = (await invokeByName(
      "agent.start",
      { ...brief, operations: ["organisation.get"] },
      pack,
    )) as { jobId: string };
    const row = await rawSql.first<{ starter_kind: string; starter_id: string }>(
      "SELECT starter_kind, starter_id FROM core_agent_job WHERE id = ?",
      start.jobId,
    );
    expect(row).toEqual({ starter_kind: "extension", starter_id: "packagent" });
    expect((await status(m, start.jobId)).startedBy).toEqual({
      kind: "extension",
      id: "packagent",
    });
    await invokeByName("agent.stop", { jobId: start.jobId }, human(m.user)).catch(() => {});
  });
});

describe("what an agent is told and may do", () => {
  it("reads the person's memory at start, and never the chat", async () => {
    const m = await member();
    await turn(m.principal, { text: "remember I prefer calls before 10" });
    await turn(m.principal, { text: "a private remark about lunch" });
    const org = await orgIn(m, "Memory Ltd");
    fakeStandIn.requests = [];
    const start = started(await research(m, [org.id]));
    await finished(m, start.jobId);
    const sent = JSON.stringify(
      fakeStandIn.requests.filter((r) =>
        JSON.stringify(r.messages).includes("You are an agent of"),
      ),
    );
    fakeStandIn.requests = null;
    expect(sent).toContain("I prefer calls before 10");
    expect(sent).not.toContain("a private remark about lunch");
    expect(sent).not.toContain("memory_propose");
  });

  it("deletes its rows when done, and keeps a reminder while changes wait", async () => {
    const m = await member();
    const clean = await orgIn(m, "Clean Ltd");
    const staged = await orgIn(m, "Staged Ltd", "https://staged.example.com");
    const done = started(await research(m, [clean.id]));
    await finished(m, done.jobId);
    await vi.waitFor(async () => expect((await stored(done.jobId)).rows).toBe(0), {
      timeout: 5_000,
    });
    const waiting = started(await research(m, [staged.id]));
    await finished(m, waiting.jobId);
    await vi.waitFor(async () => expect((await stored(waiting.jobId)).reminder).not.toBeNull(), {
      timeout: 5_000,
    });
    // What the agent read and said is gone; only the work row stays for the reminder.
    expect((await stored(waiting.jobId)).messages).toBe(0);
    const pendings = (await invokeByName(
      "approval.list",
      { status: "awaiting_review" },
      human(m.user),
    )) as CoreOutput<"approval.list">;
    expect(pendings.pendingCount).toBeGreaterThan(0);

    // The reminder: the person hears about it, and it comes back while changes wait.
    await runAgentSlice(env as unknown as AgentJobEnv, waiting.jobId, "remind");
    const notice = await rawSql.first<{ title: string }>(
      "SELECT title FROM core_notifications WHERE user_id = ? AND type = 'approval.pending' AND title LIKE '%has changes waiting%'",
      m.user.id,
    );
    expect(notice?.title).toContain("Account research");
    expect((await stored(waiting.jobId)).reminder).not.toBeNull();

    // Once decided, nothing is left: the next reminder deletes the rest.
    const job = await status(m, waiting.jobId);
    await invokeByName(
      "approval.decide",
      { changeSetId: job.changeSetId, decision: "reject", via: "tap" },
      human(m.user),
    );
    await runAgentSlice(env as unknown as AgentJobEnv, waiting.jobId, "remind");
    expect(await stored(waiting.jobId)).toEqual({ rows: 0, messages: 0, reminder: null });
  });

  it("a slice cut off is run again once its lease has passed, and carries on from its rows", async () => {
    const m = await member();
    const org = await orgIn(m, "Crashed Ltd");
    // The first slice never comes back, as if its process had died mid-step.
    fakeStandIn.holdAgent = new Promise<void>(() => {});
    const start = started(await research(m, [org.id]));
    // The slice is working (it holds the lease): a second slice for it leaves it alone.
    await vi.waitFor(
      async () => {
        const row = await rawSql.first<{ lease: string | null }>(
          "SELECT lease FROM core_agent_job_work WHERE job_id = ?",
          start.jobId,
        );
        expect(row?.lease).toBeTruthy();
      },
      { timeout: 5_000, interval: 50 },
    );
    await runAgentSlice(env as unknown as AgentJobEnv, start.jobId);
    // Its process died: the lease is past, and the watchdog wake-up is due.
    await rawSql.run(
      "UPDATE core_agent_job_work SET lease = 'a-dead-process', lease_expires_at = now() - interval '1 second' WHERE job_id = ?",
      start.jobId,
    );
    await rawSql.run(
      "UPDATE core_jobs SET due_at = now() WHERE kind = 'agent-slice' AND key = ? AND state = 'waiting'",
      start.jobId,
    );
    fakeStandIn.holdAgent = null;
    const job = await finished(m, start.jobId);
    expect(job.state).toBe("done");
    // The second slice did the work from the stored brief; the cut-off one did nothing more.
    await vi.waitFor(async () => expect((await stored(start.jobId)).messages).toBe(0), {
      timeout: 5_000,
    });
  });

  it("an awaited agent answers inside the reply, with no card", async () => {
    const m = await member();
    const org = await orgIn(m, "Awaited Ltd");
    const out = (await invokeByName(
      "agent.start",
      {
        title: "Quick look",
        brief: "Find the website of this organisation and fill it in.",
        records: [{ object: "organisation", id: org.id }],
        profile: "researcher",
        mode: "awaited",
      },
      { ...human(m.user), actor: "assistant", judge: devJudge },
    )) as { status: string; result: string };
    expect(out.status).toBe("done");
    expect(out.result).toContain("Researched 1");
  });

  it("an awaited agent past the limit moves to the background with a card", async () => {
    const m = await member("admin");
    const org = await orgIn(m, "Slow Ltd");
    const before = (await invokeByName(
      "agent.settings",
      {},
      human(m.user),
    )) as CoreOutput<"agent.settings">;
    const { defaults: _defaults, ...settings } = before;
    await invokeByName("agent.updateSettings", { ...settings, awaitSeconds: 1 }, human(m.user));
    let release = () => {};
    fakeStandIn.holdAgent = new Promise<void>((resolve) => {
      release = resolve;
    });
    try {
      const out = (await invokeByName(
        "agent.start",
        {
          title: "Slow look",
          brief: "Find the website of this organisation and fill it in.",
          records: [{ object: "organisation", id: org.id }],
          profile: "researcher",
          mode: "awaited",
        },
        { ...human(m.user), actor: "assistant", judge: devJudge },
      )) as { status: string; jobId: string };
      expect(out.status).toBe("a2ui_card");
      expect((await status(m, out.jobId)).mode).toBe("background");
      release();
      await finished(m, out.jobId);
      await vi.waitFor(
        async () =>
          expect(JSON.stringify((await state(m.principal)).items)).toContain("Researched"),
        { timeout: 5_000 },
      );
    } finally {
      release();
      await invokeByName("agent.updateSettings", settings, human(m.user));
    }
  });

  it("a person cannot rewrite their own job's report; only its object can", async () => {
    const m = await member();
    const org = await orgIn(m, "Honest Ltd");
    const start = started(await research(m, [org.id]));
    await finished(m, start.jobId);
    await expect(
      invokeByName(
        "agent.report",
        { jobId: start.jobId, steps: 0, spentMicrousd: 0, fieldsFilled: 99 },
        human(m.user),
      ),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect((await status(m, start.jobId)).fieldsFilled).toBe(1);
  });

  it("a routine's step starts an agent as the routine, with nothing applying unreviewed", async () => {
    const m = await member();
    const start = routineAgentStarter();
    if (!start) throw new Error("the starter is not registered");
    // Delivery calls it inside the client's scope, as the routine-delivery job runs.
    const out = await runInClientEnv(env as unknown as Env, () =>
      start({ userId: m.user.id, brief: "Check the renewals due this month." }),
    );
    expect(out.text).toBeTruthy();
    const { jobs } = (await invokeByName(
      "agent.status",
      {},
      human(m.user),
    )) as CoreOutput<"agent.status">;
    expect(jobs[0]).toMatchObject({
      profile: "analyst",
      mode: "background",
      startedBy: { kind: "routine", id: "routine" },
      grant: { target: { ids: [] } },
    });
  });

  it("purges finished jobs past their retention and keeps live ones", async () => {
    const m = await member();
    const org = await orgIn(m, "Old Ltd");
    const done = started(await research(m, [org.id]));
    await finished(m, done.jobId);
    fakeStandIn.holdAgent = new Promise<void>(() => {});
    const live = started(await research(m, [org.id]));
    const future = new Date(Date.now() + 181 * 86_400_000).toISOString();
    await purgeAgentJobs(db.query, future);
    await expect(status(m, done.jobId)).rejects.toThrow();
    expect((await status(m, live.jobId)).state).toBe("running");
    await invokeByName("agent.stop", { jobId: live.jobId }, human(m.user));
    fakeStandIn.holdAgent = null;
  });

  it("cannot reach bookkeeping outside its grant", async () => {
    const m = await member();
    const guard = grantGuard({
      jobId: "job_x",
      grant: {
        operations: ["organisation.get"],
        target: { ids: ["org_x"] },
        caps: { changes: 0, notes: 0, tasks: 0 },
        expiresAt: "2099-01-01T00:00:00.000Z",
      },
      reviewEverything: false,
      used: EMPTY_GRANT_USAGE,
    });
    await expect(
      invokeByName(
        "changeset.begin",
        { title: "Mine now" },
        {
          ...human(m.user),
          actor: "assistant",
          origin: { surface: "assistant", sessionId: "job:job_x", jobId: "job_x" },
          grantGuard: guard,
        },
      ),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("brings something outside the grant back as its own card, and carries on", async () => {
    const m = await member();
    const org = await orgIn(m, "Outside Ltd");
    const task = (await invokeByName("task.create", { title: "Keep me" }, human(m.user))) as {
      id: string;
    };
    const assistant = {
      ...human(m.user),
      actor: "assistant" as const,
      judge: devJudge,
    };
    const start = (await invokeByName(
      "agent.start",
      {
        title: "Wider",
        brief: `Find the website. Also change the owner. Then delete ${task.id}.`,
        records: [{ object: "organisation", id: org.id }],
        profile: "researcher",
      },
      assistant,
    )) as { jobId: string };
    await finished(m, start.jobId);
    await vi.waitFor(
      async () => {
        const s = await state(m.principal);
        expect(JSON.stringify(s.items)).toContain("Outside what you allowed");
      },
      { timeout: 5_000 },
    );
  });

  it("shows the grant first when the judge is off, then pauses at its spend limit", async () => {
    const m = await member();
    const org = await orgIn(m, "Spend Ltd");
    const out = (await invokeByName(
      "agent.start",
      {
        title: "Spender",
        brief: "Find the website of this organisation and fill it in.",
        records: [{ object: "organisation", id: org.id }],
        profile: "researcher",
        budget: { spendUsd: 0.000_001 },
      },
      human(m.user),
    )) as { jobId: string; state: string; status: string };
    expect(out).toMatchObject({ status: "a2ui_card", state: "awaiting_confirm" });
    fakeStandIn.pricing = {
      input: 10,
      cacheWrite: 10,
      cachedInput: 10,
      output: 10,
      cacheKnown: true,
      cacheLifetimeSeconds: null,
    };
    try {
      await invokeByName(
        "agent.confirmGrant",
        { jobId: out.jobId, decision: "start" },
        human(m.user),
      );
      await vi.waitFor(async () => expect((await status(m, out.jobId)).state).toBe("paused"), {
        timeout: 10_000,
      });
      fakeStandIn.pricing = null;
      await invokeByName("agent.allowSpend", { jobId: out.jobId, usd: 5 }, human(m.user));
      const job = await finished(m, out.jobId);
      expect(job.state).toBe("done");
      expect(job.budget.spendUsd).toBeGreaterThan(4);
    } finally {
      fakeStandIn.pricing = null;
    }
  });

  it("refuses a grant the judge finds too wide, once with a justification, then for good", async () => {
    const m = await member();
    const org = await orgIn(m, "Judged Ltd");
    const assistant = { ...human(m.user), actor: "assistant" as const, judge: devJudge };
    const input = {
      title: "Wide",
      brief: "Tidy up this organisation's notes for the person.",
      records: [{ object: "organisation", id: org.id }],
      operations: ["organisation.get", "organisation.delete"],
    };
    expect(await invokeByName("agent.start", input, assistant)).toMatchObject({
      status: "refused",
      canResubmit: true,
    });
    expect(await invokeByName("agent.start", input, assistant)).toMatchObject({
      status: "refused",
      canResubmit: true,
    });
    expect(
      await invokeByName("agent.start", { ...input, justification: "It really must." }, assistant),
    ).toMatchObject({ status: "refused", canResubmit: false });
    expect(await invokeByName("agent.start", input, assistant)).toMatchObject({
      status: "refused",
      canResubmit: false,
    });
  });

  it("an erase reaches its row, its refs and what a running object holds", async () => {
    const m = await member("admin");
    const person = (await invokeByName(
      "person.create",
      { givenName: "Erin", familyName: `Eraseme${Date.now()}` },
      human(m.user),
    )) as { id: string; displayName: string };
    const job = (await invokeByName(
      "agent.start",
      {
        title: `About ${person.displayName}`,
        brief: `Find out where ${person.displayName} works now.`,
        records: [{ object: "person", id: person.id }],
        profile: "researcher",
      },
      human(m.user),
    )) as { jobId: string };
    await invokeByName("person.erase", { id: person.id }, human(m.user));
    const row = await rawSql.first<{ title: string; brief: string; records: string }>(
      "SELECT title, brief, records FROM core_agent_job WHERE id = ?",
      job.jobId,
    );
    expect(JSON.stringify(row)).not.toContain(person.displayName);
    expect(JSON.stringify(row)).not.toContain(person.id);
    const refs = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_agent_job_refs WHERE ref = ?",
      person.id,
    );
    expect(refs?.n).toBe(0);
  });
});

describe("approvals in the chat", () => {
  /** A change waiting for the person that is not high risk: a note on a record. */
  const pendingNote = async (m: Member) => {
    const person = (await invokeByName(
      "person.create",
      { givenName: "Ade", familyName: `Okafor${Date.now()}${Math.random()}` },
      human(m.user),
    )) as { id: string };
    const events = await turn(m.principal, {
      text: "remember Ade is leaving Brightwater in March",
      context: { path: `/people/${person.id}`, record: { object: "person", id: person.id } },
    });
    const result = events.find((e) => e.type === "tool-result" && e.pending);
    if (result?.type !== "tool-result" || !result.pending) throw new Error("not pending");
    return result.pending;
  };

  const actionStatus = async (m: Member, actionId: string) => {
    const out = (await invokeByName(
      "approval.status",
      { actionId },
      human(m.user),
    )) as CoreOutput<"approval.status">;
    return out.changeSets[0]?.actions[0];
  };

  it("a typed yes approves the one thing waiting; a hedge does not", async () => {
    const m = await member();
    const pending = await pendingNote(m);
    const hedged = decision(await turn(m.principal, { text: "maybe after lunch" }));
    expect(hedged).toMatchObject({ status: "asked", reason: "unclear" });
    expect((await actionStatus(m, pending.actionId))?.status).toBe("pending");
    const yes = decision(await turn(m.principal, { text: "yes do it" }));
    expect(yes.status).toBe("decided");
    expect(await actionStatus(m, pending.actionId)).toMatchObject({
      status: "applied",
      decidedVia: "typed",
    });
  });

  it("an ambiguous yes with two items waiting asks which", async () => {
    const m = await member();
    const first = await pendingNote(m);
    const second = await pendingNote(m);
    const asked = decision(await turn(m.principal, { text: "yes do it" }));
    expect(asked).toMatchObject({ status: "asked", reason: "which" });
    expect(asked.status === "asked" && asked.items).toHaveLength(2);
    expect((await actionStatus(m, first.actionId))?.status).toBe("pending");
    expect((await actionStatus(m, second.actionId))?.status).toBe("pending");
  });

  it("a spoken approval goes through the same check, as spoken", async () => {
    const m = await member();
    const pending = await pendingNote(m);
    // A spoken message reaches the thread as voice does (stage 72 step 6 brings the call back).
    const start = await assistantThread(appEnv, m.user.id).startTurn({
      text: "yeah do it",
      via: "voice",
    });
    if (!start.ok) throw new Error(start.message);
    await new Response(start.stream).text();
    expect(await actionStatus(m, pending.actionId)).toMatchObject({
      status: "applied",
      decidedVia: "spoken",
    });
  });

  it("with the judge off, typed approval is off and a tap still works", async () => {
    const m = await member();
    const pending = await pendingNote(m);
    const out = (await invokeByName(
      "approval.decide",
      { actionIds: [pending.actionId], decision: "approve", via: "typed", words: "yes do it" },
      human(m.user),
    )) as CoreOutput<"approval.decide">;
    expect(out).toMatchObject({ status: "asked", reason: "tap" });
    const tap = (await invokeByName(
      "approval.decide",
      { actionIds: [pending.actionId], decision: "approve", via: "tap" },
      human(m.user),
    )) as CoreOutput<"approval.decide">;
    expect(tap.status).toBe("decided");
  });

  const pendingDelete = async (m: Member, name: string) => {
    const org = await orgIn(m, name);
    const events = await turn(m.principal, {
      text: "Delete this one please",
      context: {
        path: `/organisations/${org.id}`,
        record: { object: "organisation", id: org.id, label: name },
      },
    });
    const result = events.find((e) => e.type === "tool-result" && e.pending);
    if (result?.type !== "tool-result" || !result.pending) throw new Error("not pending");
    return { org, pending: result.pending };
  };

  it("takes a high-risk item only with the exact phrase, typed or spoken", async () => {
    const m = await member();
    const { org, pending } = await pendingDelete(m, "Kestrel Energy");
    const refused = decision(await turn(m.principal, { text: "yes do it" }));
    expect(refused).toMatchObject({ status: "asked", reason: "phrase" });
    const phrase = refused.status === "asked" ? refused.phrase : null;
    expect(phrase).toContain("Kestrel Energy");
    const applied = decision(await turn(m.principal, { text: phrase ?? "" }));
    expect(applied.status).toBe("decided");
    const action = (await invokeByName(
      "approval.status",
      { actionId: pending.actionId },
      human(m.user),
    )) as CoreOutput<"approval.status">;
    expect(action.changeSets[0]?.actions[0]).toMatchObject({
      status: "applied",
      decidedVia: "typed",
    });
    await expect(orgOf(m, org.id)).rejects.toThrow();
  });

  it("refuses a direct approval of a high-risk item without its second step", async () => {
    const m = await member();
    const { pending } = await pendingDelete(m, "Direct Ltd");
    await expect(
      invokeByName("approval.approve", { actionIds: [pending.actionId] }, human(m.user)),
    ).rejects.toMatchObject({ code: "second_step_required" });
    const out = (await invokeByName(
      "approval.approve",
      { actionIds: [pending.actionId], confirm: "Confirm: delete Direct Ltd" },
      human(m.user),
    )) as CoreOutput<"approval.approve">;
    expect(out.results[0]?.status).toBe("applied");
  });

  it("applies once when two approvals arrive together", async () => {
    const m = await member();
    const { pending } = await pendingDelete(m, "Twice Ltd");
    const input = {
      actionIds: [pending.actionId],
      decision: "approve",
      via: "tap",
      confirm: "Confirm: delete Twice Ltd",
    };
    const [one, two] = (await Promise.all([
      invokeByName("approval.decide", input, human(m.user)),
      invokeByName("approval.decide", input, human(m.user)),
    ])) as CoreOutput<"approval.decide">[];
    expect(one?.status).toBe("decided");
    expect(two?.status).toBe("decided");
    const audit = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_audit WHERE pending_action_id = ? AND operation = 'organisation.delete' AND outcome = 'ok'",
      pending.actionId,
    );
    expect(audit?.n).toBe(1);
  });

  it("an agent's call cannot approve anything", async () => {
    const m = await member();
    const { pending } = await pendingDelete(m, "Agent Ltd");
    await expect(
      invokeByName(
        "approval.decide",
        { actionIds: [pending.actionId], decision: "approve" },
        {
          ...human(m.user),
          actor: "assistant",
          origin: { surface: "assistant", sessionId: "job:job_x", jobId: "job_x" },
        },
      ),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});
