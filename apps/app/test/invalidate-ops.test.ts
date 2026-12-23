// A write's invalidation refetches what it changed, even a first load still on its way: a read
// sent before the write must not be taken as the answer after it (the record page's tasks, read as
// the page opened, missed a task added before that read came back).
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { invalidateAfterWrite, invalidateOps } from "../src/lib/query.ts";

describe("invalidateOps", () => {
  it("refetches a first load that was in flight when the write landed", async () => {
    const client = new QueryClient();
    const answers: ((value: string[]) => void)[] = [];
    const observer = new QueryObserver<string[]>(client, {
      queryKey: ["op", "task.list", { linkedRecordId: "per_1" }],
      queryFn: () => new Promise<string[]>((resolve) => answers.push(resolve)),
    });
    const unsubscribe = observer.subscribe(() => {});
    // The page's first read is on its way, with nothing cached yet.
    expect(answers).toHaveLength(1);

    // The write lands, and its invalidation runs before that read comes back.
    const invalidated = invalidateOps(client, "task.");
    // A new read is sent after the write.
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    // The read sent before the write answers late, without the new task; the new one's is kept.
    answers[0]?.([]);
    answers[1]?.(["tsk_new"]);
    await invalidated;
    expect(client.getQueryData(["op", "task.list", { linkedRecordId: "per_1" }])).toEqual([
      "tsk_new",
    ]);
    unsubscribe();
  });

  it("leaves reads under other prefixes alone", async () => {
    const client = new QueryClient();
    let calls = 0;
    const observer = new QueryObserver<number>(client, {
      queryKey: ["op", "person.get", { id: "per_1" }],
      queryFn: async () => ++calls,
      staleTime: Number.POSITIVE_INFINITY,
    });
    const unsubscribe = observer.subscribe(() => {});
    await observer.refetch();
    const before = calls;
    await invalidateOps(client, "task.");
    expect(calls).toBe(before);
    unsubscribe();
  });
});

describe("invalidateAfterWrite", () => {
  it("reads the packs' open screens again: a job's quote after its customer is changed", async () => {
    const client = new QueryClient();
    let calls = 0;
    const stop = new QueryObserver<number>(client, {
      queryKey: ["screen", "jobs/quote", "x.jobs.quoteFor", { jobId: "job_1" }],
      queryFn: async () => ++calls,
      staleTime: Number.POSITIVE_INFINITY,
    }).subscribe(() => {});
    await vi.waitFor(() => expect(calls).toBe(1));
    await invalidateAfterWrite(client, "record.update");
    expect(calls).toBe(2);
    stop();
  });
});
