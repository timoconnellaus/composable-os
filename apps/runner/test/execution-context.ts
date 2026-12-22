// An execution context for constructing the runner's entry in a test (stage 68 step 11), as the
// Node host makes one (apps/app/src/node/host.ts, `runnerContext`): work handed to `waitUntil` is
// kept, and `settled()` waits for it, in place of cloudflare:test's createExecutionContext and
// waitOnExecutionContext.
export interface TestContext extends ExecutionContext {
  /** Waits for every piece of work handed to `waitUntil` so far. */
  settled(): Promise<void>;
}

export function executionContext(props: Record<string, unknown> = {}): TestContext {
  const pending: Promise<unknown>[] = [];
  return {
    waitUntil(work: Promise<unknown>) {
      pending.push(work);
    },
    passThroughOnException() {},
    props,
    async settled() {
      await Promise.allSettled(pending);
    },
  } as unknown as TestContext;
}
