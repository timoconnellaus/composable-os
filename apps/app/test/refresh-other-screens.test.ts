// A record's page may show several packs' sections, each a screen with its own answers: a write by
// one reads the others again (a quote sent from its job, and where its card is), and leaves its own
// to its pack's hooks.
import { MutationObserver, onlineManager, QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { refreshOtherScreens, staffClient } from "../src/lib/staff-client.ts";

describe("refreshOtherScreens", () => {
  it("reads every other open screen again, and nothing else", async () => {
    const client = new QueryClient();
    const calls: Record<string, number> = { quote: 0, pipelines: 0, op: 0 };
    const open = (key: string, queryKey: unknown[]) =>
      new QueryObserver<number>(client, {
        queryKey,
        queryFn: async () => {
          calls[key] = (calls[key] ?? 0) + 1;
          return calls[key] as number;
        },
        staleTime: Number.POSITIVE_INFINITY,
      }).subscribe(() => {});
    const close = [
      open("quote", ["screen", "jobs/quote", "x.jobs.jobQuote", {}]),
      open("pipelines", ["screen", "jobs/pipelines", "x.pipelines.cardsAbout", {}]),
      open("op", ["op", "person.get", {}]),
    ];
    await vi.waitFor(() => expect(calls).toEqual({ quote: 1, pipelines: 1, op: 1 }));
    await refreshOtherScreens(client, "jobs/quote");
    expect(calls).toEqual({ quote: 1, pipelines: 2, op: 1 });
    for (const stop of close) stop();
  });
});

describe("a screen's write", () => {
  const mutation = () => {
    const calls = { useSendQuote: ["quote.send"] };
    const client = staffClient<{ mutation(name: string): object }>(calls, "jobs/header");
    return new MutationObserver<unknown, Error, unknown>(new QueryClient(), {
      ...client.mutation("quote.send"),
    });
  };

  it("fails at once while offline, and is not kept back to go later by itself", async () => {
    const fetched = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));
    onlineManager.setOnline(false);
    try {
      await expect(mutation().mutate({ id: "qte_1", version: 1 })).rejects.toMatchObject({
        name: "NetworkError",
      });
    } finally {
      onlineManager.setOnline(true);
    }
    expect(fetched).toHaveBeenCalledTimes(1);
    fetched.mockRestore();
  });

  it("keeps one key for one input, and takes another for another", async () => {
    const fetched = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => Response.json({ data: {} }));
    const send = mutation();
    const input = { id: "qte_1", version: 1 };
    await send.mutate(input);
    await send.mutate(input);
    await send.mutate({ ...input });
    const keys = fetched.mock.calls.map(([, init]) =>
      new Headers(init?.headers).get("idempotency-key"),
    );
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
    fetched.mockRestore();
  });
});
