// What a pack's screen reads is found by drawing it in memory (ADR 2900, src/lib/screen-reads.ts),
// and is held and forgotten by src/lib/open-screens.ts.
import {
  QueryClient,
  type QueryKey,
  skipToken,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import { createElement, type ReactElement, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AHEAD_EVERY_MS, OpenScreens } from "../src/lib/open-screens.ts";
import { fetchReads, HOLD_MS } from "../src/lib/screen-reads.ts";

const client = () =>
  new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 2, retryDelay: 1 } } });

/** A read that notes when it is sent. */
function reader(sent: string[]) {
  return (name: string, answer: unknown = name) => ({
    queryKey: ["screen", "gym/board", name],
    queryFn: async () => {
      sent.push(name);
      return answer;
    },
    gcTime: 0,
  });
}

type Reads = ReturnType<typeof reader>;

/** A board, then the person its answer names. */
function BoardAndOwner({ read }: { read: Reads }) {
  const board = useQuery(read("board", { owner: "ana" }));
  const owner = (board.data as { owner: string } | undefined)?.owner;
  useQuery({ ...read(`person ${owner}`), enabled: Boolean(owner) });
  return null;
}

function NothingToRead({ read, ran }: { read: Reads; ran: () => void }) {
  useQuery({ ...read("off"), enabled: false });
  useQuery({ ...read("none"), queryFn: skipToken });
  useEffect(() => ran());
  return null;
}

function Pages() {
  useInfiniteQuery({
    queryKey: ["screen", "gym/list"],
    queryFn: async ({ pageParam }) => `page ${pageParam}`,
    initialPageParam: 1,
    getNextPageParam: () => undefined,
  });
  return null;
}

function Refused({ asked }: { asked: () => void }) {
  useQuery({
    queryKey: ["screen", "gym/board"],
    queryFn: async () => {
      asked();
      throw new Error("refused");
    },
  });
  return null;
}

function Stops({ read }: { read: Reads }): never {
  useQuery(read("board"));
  throw new Error("needs the page");
}

/** Fetches a screen's reads, and the names of those it found. */
async function found(queryClient: QueryClient, screen: ReactElement) {
  const keys: QueryKey[] = [];
  await fetchReads(queryClient, screen, (key) => keys.push(key));
  return keys;
}

describe("finding what a screen reads", () => {
  it("fetches its reads, then the ones that need their answers", async () => {
    const sent: string[] = [];
    const queryClient = client();
    const keys = await found(queryClient, createElement(BoardAndOwner, { read: reader(sent) }));
    expect(sent).toEqual(["board", "person ana"]);
    expect(keys.map((key) => key[2])).toEqual(["board", "person ana"]);
    expect(queryClient.getQueryData(["screen", "gym/board", "board"])).toEqual({ owner: "ana" });
  });

  it("sends no read that is off, and runs no effect", async () => {
    const sent: string[] = [];
    const ran = vi.fn();
    expect(
      await found(client(), createElement(NothingToRead, { read: reader(sent), ran })),
    ).toEqual([]);
    expect(sent).toEqual([]);
    expect(ran).not.toHaveBeenCalled();
  });

  it("fetches the first page of a list read page by page", async () => {
    const queryClient = client();
    await found(queryClient, createElement(Pages));
    expect(queryClient.getQueryData(["screen", "gym/list"])).toEqual({
      pages: ["page 1"],
      pageParams: [1],
    });
  });

  it("leaves a read that fails to the screen, and asks once", async () => {
    const asked = vi.fn();
    await found(client(), createElement(Refused, { asked }));
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it("still fetches what a screen asked for before it stopped", async () => {
    const sent: string[] = [];
    await found(client(), createElement(Stops, { read: reader(sent) }));
    expect(sent).toEqual(["board"]);
  });
});

describe("holding what was read", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const SCOPE = "gym/board";
  /** A screen's reads, answered when the test says. */
  function slow(queryClient: QueryClient, name: string, sent: string[]) {
    let answer = () => {};
    const fetch = (note: (key: QueryKey) => void) => {
      sent.push(name);
      const key = ["screen", SCOPE, name];
      note(key);
      return new Promise<void>((resolve) => {
        answer = () => {
          queryClient.setQueryData(key, name);
          resolve();
        };
      });
    };
    return { fetch, answer: () => answer() };
  }
  const held = (queryClient: QueryClient, name: string) =>
    queryClient.getQueryData(["screen", SCOPE, name]);

  it("sends one screen's reads at a time along a menu, then only the last one's", async () => {
    const queryClient = client();
    const screens = new OpenScreens(queryClient);
    const sent: string[] = [];
    const reads = ["a", "b", "c", "d"].map((name) => slow(queryClient, name, sent));
    reads.forEach((read, i) => {
      screens.openAhead(String(i), SCOPE, read.fetch);
    });
    expect(sent).toEqual(["a"]);
    reads[0]?.answer();
    await vi.advanceTimersByTimeAsync(AHEAD_EVERY_MS);
    expect(sent).toEqual(["a", "d"]);
  });

  it("opens a screen at once while another's reads are fetched ahead", () => {
    const queryClient = client();
    const screens = new OpenScreens(queryClient);
    const sent: string[] = [];
    screens.openAhead("a", SCOPE, slow(queryClient, "a", sent).fetch);
    void screens.open("b", SCOPE, slow(queryClient, "b", sent).fetch);
    expect(sent).toEqual(["a", "b"]);
  });

  it("forgets a screen's data when it closes, and one never opened after a while", async () => {
    const queryClient = client();
    const screens = new OpenScreens(queryClient);
    const read = slow(queryClient, "a", []);
    void screens.open("a", SCOPE, read.fetch);
    read.answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(screens.ready("a")).toBe(true);
    const leave = screens.show("a", SCOPE);
    await vi.advanceTimersByTimeAsync(HOLD_MS * 2);
    expect(held(queryClient, "a")).toBe("a");
    leave();
    await vi.advanceTimersByTimeAsync(0);
    expect(held(queryClient, "a")).toBeUndefined();
    expect(screens.ready("a")).toBe(false);

    const again = slow(queryClient, "a", []);
    void screens.open("a", SCOPE, again.fetch);
    again.answer();
    await vi.advanceTimersByTimeAsync(HOLD_MS - 1);
    expect(held(queryClient, "a")).toBe("a");
    await vi.advanceTimersByTimeAsync(1);
    expect(held(queryClient, "a")).toBeUndefined();
  });

  it("keeps the next record's data when the same screen's last record closes", async () => {
    const queryClient = client();
    const screens = new OpenScreens(queryClient);
    const [one, two] = [slow(queryClient, "one", []), slow(queryClient, "two", [])];
    void screens.open("one", SCOPE, one.fetch);
    one.answer();
    await vi.advanceTimersByTimeAsync(0);
    const leave = screens.show("one", SCOPE);
    void screens.open("two", SCOPE, two.fetch);
    two.answer();
    await vi.advanceTimersByTimeAsync(0);
    leave();
    screens.show("two", SCOPE);
    await vi.advanceTimersByTimeAsync(0);
    expect(held(queryClient, "one")).toBeUndefined();
    expect(held(queryClient, "two")).toBe("two");
  });

  it("keeps the next record's first answers while the reads that need them are on their way", async () => {
    const queryClient = client();
    const screens = new OpenScreens(queryClient);
    const [one, two] = [slow(queryClient, "one", []), slow(queryClient, "two", [])];
    void screens.open("one", SCOPE, one.fetch);
    one.answer();
    await vi.advanceTimersByTimeAsync(0);
    const leave = screens.show("one", SCOPE);
    void screens.open("two", SCOPE, async (note) => {
      await two.fetch(note);
      // The reads that need the first answers.
      await new Promise(() => {});
    });
    two.answer();
    await vi.advanceTimersByTimeAsync(0);
    leave();
    await vi.advanceTimersByTimeAsync(0);
    expect(held(queryClient, "one")).toBeUndefined();
    expect(held(queryClient, "two")).toBe("two");
  });

  it("fetches for a screen that is on the page already, as part of another", async () => {
    const queryClient = client();
    const screens = new OpenScreens(queryClient);
    const sent: string[] = [];
    const read = slow(queryClient, "a", sent);
    const leave = screens.show("a", SCOPE);
    expect(screens.ready("a")).toBe(false);
    void screens.open("a", SCOPE, read.fetch);
    expect(sent).toEqual(["a"]);
    expect(screens.ready("a")).toBe(false);
    read.answer();
    await vi.advanceTimersByTimeAsync(HOLD_MS * 2);
    expect(screens.ready("a")).toBe(true);
    expect(held(queryClient, "a")).toBe("a");
    leave();
    await vi.advanceTimersByTimeAsync(0);
    expect(held(queryClient, "a")).toBeUndefined();
  });

  it("opens at once what a hover fetched, and sends nothing more for it", async () => {
    const queryClient = client();
    const screens = new OpenScreens(queryClient);
    const sent: string[] = [];
    const read = slow(queryClient, "a", sent);
    screens.openAhead("a", SCOPE, read.fetch);
    read.answer();
    await vi.advanceTimersByTimeAsync(HOLD_MS - 1);
    screens.openAhead("a", SCOPE, read.fetch);
    void screens.open("a", SCOPE, read.fetch);
    expect(screens.ready("a")).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(screens.ready("a")).toBe(true);
    expect(sent).toEqual(["a"]);
  });

  it("forgets what came after the screen closed", async () => {
    const queryClient = client();
    const screens = new OpenScreens(queryClient);
    const read = slow(queryClient, "a", []);
    const leave = screens.show("a", SCOPE);
    void screens.open("a", SCOPE, read.fetch);
    leave();
    await vi.advanceTimersByTimeAsync(0);
    read.answer();
    expect(held(queryClient, "a")).toBe("a");
    await vi.advanceTimersByTimeAsync(0);
    expect(held(queryClient, "a")).toBeUndefined();
  });

  it("sends nothing for a link hovered in passing once its screen has opened and closed", async () => {
    const queryClient = client();
    const screens = new OpenScreens(queryClient);
    const sent: string[] = [];
    const first = slow(queryClient, "a", sent);
    screens.openAhead("a", SCOPE, first.fetch);
    screens.openAhead("b", SCOPE, slow(queryClient, "b", sent).fetch);
    screens.show("b", SCOPE)();
    first.answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toEqual(["a"]);
  });

  it("holds nothing for a screen whose reads came just as it closed", async () => {
    const queryClient = client();
    const screens = new OpenScreens(queryClient);
    const read = slow(queryClient, "a", []);
    const leave = screens.show("a", SCOPE);
    const open = screens.open("a", SCOPE, read.fetch);
    leave();
    read.answer();
    await open;
    await vi.advanceTimersByTimeAsync(0);
    expect(held(queryClient, "a")).toBeUndefined();
  });

  it("opens a screen whose read never answers", async () => {
    const queryClient = client();
    const screens = new OpenScreens(queryClient);
    let open = false;
    void screens.open("a", SCOPE, slow(queryClient, "a", []).fetch).then(() => {
      open = true;
    });
    await vi.advanceTimersByTimeAsync(7_999);
    expect(open).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(open).toBe(true);
  });
});
