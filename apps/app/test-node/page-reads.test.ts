// One of the app's own pages fetches what its route says it reads (ADR 2900,
// src/lib/page-reads.ts): on a hover one page at a time, and opened, all of it together.
import {
  defaultScheduler,
  notifyManager,
  QueryClient,
  QueryObserver,
  useQuery,
} from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, Link } from "@tanstack/react-router";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AHEAD_EVERY_MS } from "../src/lib/open-screens.ts";
import { opensWith, type PageRead, PageReads, readDrawn, readList } from "../src/lib/page-reads.ts";
import { drawWithRouter } from "../src/lib/screen-reads.ts";

/** Reads that note when they are sent, and answer when told to. */
function reads() {
  const sent: string[] = [];
  const answers = new Map<string, () => void>();
  const read =
    (name: string): PageRead =>
    () => {
      sent.push(name);
      return new Promise<void>((resolve) => answers.set(name, resolve));
    };
  return { sent, read, answer: (name: string) => answers.get(name)?.() };
}

const page = (
  queryClient: QueryClient,
  pathname: string,
  cause: "preload" | "enter" | "stay",
  search = "",
) => ({ context: { queryClient }, cause, location: { pathname, href: pathname + search } });

/** What the loader hands the page: `usePageComing` reads it. */
const opened = async (loading: Promise<void>) => (await loading) as unknown as PageReads;

function Rows({ sent }: { sent: string[] }) {
  useQuery({
    queryKey: ["rows"],
    queryFn: () => {
      sent.push("rows");
      return [];
    },
  });
  return null;
}

/** The link is drawn first: without a router it stops the drawing before the rows. */
function LinkThenRows({ sent }: { sent: string[] }) {
  return createElement(
    "div",
    null,
    createElement(Link, { to: "/" } as never, "All"),
    createElement(Rows, { sent }),
  );
}

const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  // React Query's queue is a timer of its own: here it runs at once.
  notifyManager.setScheduler(queueMicrotask);
  vi.stubGlobal("window", {});
});
afterEach(() => {
  notifyManager.setScheduler(defaultScheduler);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("opening one of the app's pages", () => {
  it("opens finished when everything comes at once", async () => {
    const { read, answer } = reads();
    const loading = opensWith(page(new QueryClient(), "/tasks", "enter"), [read("tasks")]);
    answer("tasks");
    expect((await opened(loading)).isDone()).toBe(true);
  });

  it("opens as its skeleton after a moment, until all of it has come", async () => {
    const { read, answer } = reads();
    const loading = opensWith(page(new QueryClient(), "/tasks", "enter"), [
      read("tasks"),
      read("staff"),
    ]);
    await vi.advanceTimersByTimeAsync(100);
    const open = await opened(loading);
    const told = vi.fn();
    open.subscribe(told);
    answer("tasks");
    await settle();
    expect(open.isDone()).toBe(false);
    answer("staff");
    await settle();
    expect(open.isDone()).toBe(true);
    expect(told).toHaveBeenCalledOnce();
  });

  it("is not held by a read that fails, nor by one that never answers", async () => {
    const failing = new PageReads(new QueryClient(), [() => Promise.reject(new Error("no"))]);
    await settle();
    expect(failing.isDone()).toBe(true);
    const hanging = new PageReads(new QueryClient(), [() => new Promise(() => {})]);
    await vi.advanceTimersByTimeAsync(7_999);
    expect(hanging.isDone()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(hanging.isDone()).toBe(true);
  });

  it("stays open while another filter on it is read, and opens again for another record", async () => {
    const { read, answer, sent } = reads();
    const client = new QueryClient();
    const first = opensWith(page(client, "/people/1", "enter"), [read("one")]);
    answer("one");
    const open = await opened(first);
    const filtered = await opened(
      opensWith(page(client, "/people/1", "stay", "?tab=notes"), [read("notes")]),
    );
    expect(sent).toEqual(["one", "notes"]);
    expect(filtered).toBe(open);
    const next = opensWith(page(client, "/people/2", "stay"), [read("two")]);
    await vi.advanceTimersByTimeAsync(100);
    expect((await opened(next)).isDone()).toBe(false);
  });

  it("reads nothing on the server", async () => {
    vi.unstubAllGlobals();
    const { read, sent } = reads();
    await opensWith(page(new QueryClient(), "/tasks", "enter"), [read("tasks")]);
    expect(sent).toEqual([]);
  });
});

describe("hovering along a menu", () => {
  // A link pressed while its hover's loader runs opens with the hover's answer: e2e/pages-open.spec.ts
  // presses one. The router's own client half does not run in Node.
  it("says the page is not opened yet, as the server does", async () => {
    const hovered = await opensWith(page(new QueryClient(), "/tasks", "preload"), []);
    vi.unstubAllGlobals();
    expect(hovered).toBeDefined();
    expect(hovered).toBe(await opensWith(page(new QueryClient(), "/tasks", "enter"), []));
  });

  it("fetches one page at a time, then only the last one", async () => {
    const { read, answer, sent } = reads();
    const client = new QueryClient();
    for (const name of ["a", "b", "c"])
      await opensWith(page(client, `/${name}`, "preload"), [read(name)]);
    expect(sent).toEqual(["a"]);
    answer("a");
    await vi.advanceTimersByTimeAsync(AHEAD_EVERY_MS);
    expect(sent).toEqual(["a", "c"]);
  });

  it("goes down a list on a quick host without fetching every row", async () => {
    const { sent } = reads();
    const client = new QueryClient();
    for (const row of ["1", "2", "3", "4", "5"]) {
      await opensWith(page(client, `/people/${row}`, "preload"), [async () => sent.push(row)]);
      await vi.advanceTimersByTimeAsync(AHEAD_EVERY_MS / 3);
    }
    await vi.advanceTimersByTimeAsync(AHEAD_EVERY_MS);
    expect(sent).toEqual(["1", "3", "5"]);
  });

  it("does not fetch ahead a page that has opened meanwhile", async () => {
    const { read, answer, sent } = reads();
    const client = new QueryClient();
    await opensWith(page(client, "/a", "preload"), [read("a")]);
    await opensWith(page(client, "/b", "preload"), [read("b ahead")]);
    const opening = opensWith(page(client, "/b", "enter"), [read("b")]);
    answer("b");
    await opening;
    answer("a");
    await vi.advanceTimersByTimeAsync(AHEAD_EVERY_MS);
    expect(sent).toEqual(["a", "b"]);
  });

  it("forgets the link hovered on the way to the page that opened", async () => {
    const { read, answer, sent } = reads();
    const client = new QueryClient();
    await opensWith(page(client, "/a", "preload"), [read("a")]);
    await opensWith(page(client, "/passed", "preload"), [read("passed")]);
    const opening = opensWith(page(client, "/b", "enter"), [read("b")]);
    answer("b");
    await opening;
    answer("a");
    await vi.advanceTimersByTimeAsync(AHEAD_EVERY_MS);
    expect(sent).toEqual(["a", "b"]);
  });
});

describe("a list a write has changed since", () => {
  it("is read again before its page opens, not opened with the old rows", async () => {
    let rows = ["old"];
    const client = new QueryClient();
    const list = {
      queryKey: ["things"],
      queryFn: async () => rows,
      initialPageParam: 0,
      getNextPageParam: () => undefined,
      staleTime: 60_000,
    };
    await readList(list)(client);
    rows = ["new"];
    expect(await readList(list)(client)).toMatchObject({ pages: [["old"]] });
    await client.invalidateQueries({ queryKey: ["things"] });
    expect(await readList(list)(client)).toMatchObject({ pages: [["new"]] });
  });
});

describe("a page whose last read has come", () => {
  it("is told after the parts already on it, so none is drawn still waiting", async () => {
    vi.useRealTimers();
    notifyManager.setScheduler(defaultScheduler);
    const client = new QueryClient();
    const rows = { queryKey: ["rows"], queryFn: async () => ["a row"] };
    // The page's own useQuery, on it since its title was drawn: it hears as React's hook does.
    const part = new QueryObserver(client, rows);
    let drawn = part.getCurrentResult();
    const leave = part.subscribe(
      notifyManager.batchCalls((result) => {
        drawn = result;
      }),
    );
    const page = new PageReads(client, [(from) => from.fetchQuery(rows)]);
    const whenTold = await new Promise((resolve) => page.subscribe(() => resolve(drawn.data)));
    expect(whenTold).toEqual(["a row"]);
    leave();
  });
});

describe("a part whose reads are found by drawing it", () => {
  it("is drawn with the app's router, so a part with a link can be", async () => {
    vi.useRealTimers();
    const client = new QueryClient();
    const router = createRouter({
      routeTree: createRootRoute(),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    const sent: string[] = [];
    drawWithRouter(client, router);
    await readDrawn(() => createElement(LinkThenRows, { sent }))(client);
    expect(sent).toEqual(["rows"]);
  });
});
