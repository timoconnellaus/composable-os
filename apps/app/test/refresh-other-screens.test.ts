// A record's page may show several packs' sections, each a screen with its own answers: a write by
// one reads the others again (a quote sent from its job, and where its card is), and leaves its own
// to its pack's hooks.
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { refreshOtherScreens } from "../src/lib/staff-client.ts";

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
