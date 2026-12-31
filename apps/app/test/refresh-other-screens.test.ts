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

  it("lets a screen's first load on a hover come, and reads it again as the screen opens", async () => {
    const client = new QueryClient();
    const queryKey = ["screen", "programs/updates", "x.programs.updates", {}];
    let answer = (_: string) => {};
    const queryFn = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          answer = resolve;
        }),
    );
    const options = { queryKey, queryFn, staleTime: Number.POSITIVE_INFINITY };
    const hover = client.prefetchQuery(options);
    await refreshOtherScreens(client, "programs/online");
    answer("before the write");
    await hover;
    expect(client.getQueryData(queryKey)).toBe("before the write");
    await vi.waitFor(() => expect(client.getQueryState(queryKey)?.isInvalidated).toBe(true));
    const close = new QueryObserver(client, options).subscribe(() => {});
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2));
    answer("after it");
    await vi.waitFor(() => expect(client.getQueryData(queryKey)).toBe("after it"));
    close();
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

describe("a screen's one call", () => {
  // The programs builder saves with it: without it nothing a coach writes is saved.
  type Calls = {
    call(name: string, input: unknown, options?: { idempotencyKey?: string }): Promise<unknown>;
  };
  const client = (onForbidden?: () => void, onWritten?: () => void) =>
    staffClient<Calls>({ useX: ["record.update"] }, "programs/program", onForbidden, onWritten);

  it("sends the key it is given, answers the data and says it wrote", async () => {
    const fetched = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => Response.json({ data: { id: "pgm_1" } }));
    const written = vi.fn();
    const answer = await client(undefined, written).call(
      "record.update",
      { id: "pgm_1" },
      { idempotencyKey: "key-1" },
    );
    expect(answer).toEqual({ id: "pgm_1" });
    const [url, init] = fetched.mock.calls[0] ?? [];
    expect(url).toBe("/api/v1/op/record.update");
    expect(new Headers(init?.headers).get("idempotency-key")).toBe("key-1");
    expect(init?.body).toBe(JSON.stringify({ id: "pgm_1" }));
    expect(written).toHaveBeenCalledTimes(1);
    await client().call("record.update", {});
    expect(new Headers(fetched.mock.calls[1]?.[1]?.headers).get("idempotency-key")).toBeTruthy();
    fetched.mockRestore();
  });

  it("tells of a right taken away, and not of a write", async () => {
    const fetched = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () =>
        Response.json({ error: { code: "forbidden", message: "No" } }, { status: 403 }),
      );
    const forbidden = vi.fn();
    const written = vi.fn();
    await expect(client(forbidden, written).call("record.update", {})).rejects.toMatchObject({
      code: "forbidden",
    });
    expect(forbidden).toHaveBeenCalledTimes(1);
    expect(written).not.toHaveBeenCalled();
    fetched.mockRestore();
  });
});
