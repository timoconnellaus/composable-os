// What each of the app's own pages reads as it opens (docs/ui-rules.md U54, ADR 2900). A page says
// it once, on its route, with the input it gives `useOp`:
//
//   staticData: { pageWidth: "narrow", skeleton: "list" },
//   loader: (page) => opensWith(page, [read("approval.list", { status: "all", limit: 100 })]),
//
// A hover or focus fetches it ahead. Opened, the page's frame draws its own title, tabs and actions
// at once and its body as the skeleton until everything named here has come, then all of it
// together: never part by part, and never an empty page. What the page reads later (another tab, a
// longer list) is its own to show.
//
// Name only what this person may read (`page.context.isAdmin`, `navPermissions`), as the page does.
// `pnpm lint` refuses a page that says neither this nor its skeleton (scripts/rules/pages.mjs), and
// e2e/pages-open.spec.ts one that opens without something it should have named.
import type { CoreInput, CoreOperationName, CoreOutput } from "@composable-os/core";
import {
  type EnsureQueryDataOptions,
  type FetchInfiniteQueryOptions,
  notifyManager,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { useMatch, useRouter } from "@tanstack/react-router";
import { type ReactElement, useEffect, useRef, useSyncExternalStore } from "react";
import { openScreens } from "./open-screens.ts";
import {
  inBrowser,
  opInfiniteQueryOptions,
  opQueryOptions,
  readCached,
  readCachedList,
} from "./query.ts";
import { fetchReads } from "./screen-reads.ts";

/** One thing a page reads: fetched into the cache, or already there. */
export type PageRead<T = unknown> = (client: QueryClient) => Promise<T>;

/** An operation the page reads with `useOp`. */
export function read<N extends CoreOperationName>(
  name: N,
  input: CoreInput<N>,
  options: { staleTime?: number } = {},
): PageRead<CoreOutput<N>> {
  return (client) => readCached(client, opQueryOptions(name, input, options));
}

/** The first page of a list the page reads with `useInfiniteOp`. */
export function readFirst<N extends CoreOperationName>(
  name: N,
  input: CoreInput<N>,
  options: { staleTime?: number } = {},
): PageRead {
  return (client) => readCachedList(client, opInfiniteQueryOptions(name, input, options));
}

/** Any other query the page reads. */
export function readQuery<T, K extends QueryKey>(
  options: EnsureQueryDataOptions<T, Error, T, K>,
): PageRead {
  return (client) => readCached(client, options);
}

/** The first page of any other list. */
export function readList<T, K extends QueryKey, P>(
  options: FetchInfiniteQueryOptions<T, Error, T, K, P>,
): PageRead {
  return (client) => readCachedList(client, options);
}

/** What a part shared with the packs reads, found by drawing it (lib/screen-reads.ts). */
export function readDrawn(part: () => ReactElement): PageRead {
  return (client) => fetchReads(client, part(), () => undefined);
}

/** This long, the page before stays: one that comes sooner opens finished, with no skeleton. */
const SETTLE_MS = 100;
/** A read that hangs never holds the page: it opens after this and shows its own waiting or error. */
const OPEN_AFTER_MS = 8_000;

/** A page's reads as it opens. */
export class PageReads {
  private done = false;
  private readonly told = new Set<() => void>();
  readonly coming: Promise<void>;

  constructor(client: QueryClient, reads: readonly PageRead[]) {
    let late: ReturnType<typeof setTimeout>;
    // One that fails is the page's own to show, with its Try again.
    const all = Promise.allSettled(reads.map((one) => one(client)));
    const limit = new Promise<void>((resolve) => {
      late = setTimeout(resolve, OPEN_AFTER_MS);
    });
    this.coming = Promise.race([all, limit]).then(() => {
      clearTimeout(late);
      // Told in the queue that brings each part its answer, so after them: told at once, the page
      // would draw a part that has not heard yet, still waiting, for a frame.
      return new Promise((resolve) => {
        notifyManager.schedule(() => {
          this.done = true;
          for (const tell of this.told) tell();
          resolve();
        });
      });
    });
  }

  readonly isDone = () => this.done;
  readonly subscribe = (tell: () => void) => {
    this.told.add(tell);
    return () => this.told.delete(tell);
  };
}

/**
 * What a loader answers when it has not opened the page: on the server, which reads no data (ADR
 * 1250), and on a hover. A link pressed while its hover's loader still runs opens with the hover's
 * answer, and its reads are not being waited for by anyone. The page then opens itself.
 */
const NOT_OPENED = "not opened";

/** What `opensWith` needs of a loader's own argument. */
interface OpeningPage {
  context: { queryClient: QueryClient };
  cause: "preload" | "enter" | "stay";
  location: { pathname: string; href: string };
}

/** The page open now, by its address: another filter or tab on it does not open it again. */
const openPage = new WeakMap<QueryClient, { pathname: string; reads: PageReads }>();

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * A page's loader: fetches what the page reads. On a hover it returns at once, and hovering along a
 * menu fetches one page at a time (lib/open-screens.ts). What it answers is for `usePageComing`.
 */
export async function opensWith(
  page: OpeningPage,
  reads: readonly (PageRead | false | null | undefined)[],
): Promise<void> {
  // Only `usePageComing` reads the answer: a route's own data stays "none".
  return opening(
    page,
    reads.filter((one): one is PageRead => Boolean(one)),
  ) as Promise<void>;
}

async function opening(page: OpeningPage, reads: PageRead[]): Promise<unknown> {
  if (!inBrowser()) return NOT_OPENED;
  const client = page.context.queryClient;
  const { pathname, href } = page.location;
  if (page.cause === "preload") {
    openScreens(client).fetchAhead(href, () => new PageReads(client, reads).coming);
    return NOT_OPENED;
  }
  const open = openPage.get(client);
  if (page.cause === "stay" && open?.pathname === pathname) {
    // The same page with another filter: warmed, and the page shows its own part of it changing.
    void new PageReads(client, reads);
    return open.reads;
  }
  openScreens(client).dropAhead();
  const now = new PageReads(client, reads);
  openPage.set(client, { pathname, reads: now });
  await Promise.race([now.coming, wait(SETTLE_MS)]);
  return now;
}

/** A page that reads nothing as it opens, and why (`pnpm lint` asks for the reason). */
export function readsNothing(_why: string): () => void {
  return () => undefined;
}

const never = () => () => undefined;
const yes = () => true;

/**
 * Whether what the page opens with is still on its way. The page frame (PageLayout) asks, and draws
 * the page's skeleton; a page drawn without that frame asks for itself.
 */
export function usePageComing(): boolean {
  const router = useRouter();
  const id = useMatch({ strict: false, select: (match) => match.id });
  const reads: unknown = useMatch({ strict: false, select: (match) => match.loaderData });
  const pathname = useMatch({ strict: false, select: (match) => match.pathname });
  const notOpened = reads === NOT_OPENED;
  const here = reads instanceof PageReads ? reads : null;
  const done = useSyncExternalStore(here?.subscribe ?? never, here?.isDone ?? yes, yes);
  // The path of the page showing now; none while a skeleton is. A filter or view of that page,
  // pressed while its hover still asked, leaves it on screen.
  const last = useRef<string | null>(null);
  const stays = notOpened && last.current === pathname;
  // Its loader runs again, here and now, and this time opens it.
  useEffect(() => {
    if (!notOpened) {
      last.current = done ? pathname : null;
      return;
    }
    // It runs as a page that stays, so the last page opened must not be taken for a new one.
    if (!stays) openPage.delete(router.options.context.queryClient);
    void router.invalidate({ filter: (match) => match.id === id });
  }, [notOpened, done, stays, pathname, router, id]);
  return (notOpened && !stays) || !done;
}
