// A stand-in for the runner in the app's Node suite (stage 68 step 11), as the Workers suite's
// RUNNER_STUB Worker was (vitest.config.ts): the real runner is tested in apps/runner and end to
// end. The Node host calls the runner as an object in process (src/node/host.ts), so this is one.
export const runnerStub = {
  async ping() {
    return { ok: true, worker: "cos-runner", time: new Date().toISOString() };
  },
  async installShipped() {
    return [];
  },
  async shipped() {
    return [];
  },
  async listWorkspace() {
    return [];
  },
  /** Echoes extension tool calls (the real runtime is tested in apps/runner). */
  async runTool(input: { tool: string; input: unknown; caller: { actor: unknown } }) {
    return {
      ok: true,
      value: { tool: input.tool, input: input.input, caller: input.caller.actor },
      runId: "xrn_stub",
    };
  },
  /** A saved card (the real run is tested in apps/runner). */
  async runProducer(input: { ref: unknown }) {
    if (String(input.ref).startsWith("briefing.")) {
      return {
        ok: true,
        durationMs: 1,
        value: { a2ui: 1, root: { type: "emptyState", title: "Nothing on today" } },
      };
    }
    const record = { object: "person", id: "per_01KA8ZQ7Y2V3N4M5P6R7S8T9W0", label: "Ada" };
    return {
      ok: true,
      durationMs: 1,
      value: {
        a2ui: 1,
        root: {
          type: "taskList",
          title: "From the stub runner",
          tasks: [{ id: "tsk_1", title: "Call Ada", record }],
        },
      },
    };
  },
};
