// TanStack Query over operations. Every read goes through `useOp` (keyed by operation name and
// input) and every write through `useOpMutation`, so cache invalidation is by operation name:
// `invalidateOps(client, "person.")` refetches every person.* query after a write.
import type { CoreInput, CoreOperationName, CoreOutput } from "@composable-os/core";
import {
  type EnsureQueryDataOptions,
  type FetchInfiniteQueryOptions,
  type InfiniteData,
  infiniteQueryOptions,
  QueryClient,
  type QueryKey,
  queryOptions,
  type UseQueryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { callOp, OperationCallError } from "./operations.ts";

/** A read refused while the host still installs its packs is retried this often, this many times. */
const INSTALLING_RETRY_MS = 5_000;
const INSTALLING_RETRIES = 6;

/** Whether an operation was refused because the host is still installing its packs. */
export function installing(error: unknown): boolean {
  return (
    error instanceof OperationCallError &&
    (error.details as { installing?: unknown } | undefined)?.installing === true
  );
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        refetchOnWindowFocus: false,
        // Typed operation errors (forbidden, not_found, ...) will not fix themselves on retry,
        // except "still installing its packs" (issue #558): asked again every few seconds for
        // up to 30 s. Writes are never retried.
        retry: (failures, error) =>
          installing(error)
            ? failures < INSTALLING_RETRIES
            : !(error instanceof OperationCallError) && failures < 2,
        retryDelay: (failures, error) =>
          installing(error) ? INSTALLING_RETRY_MS : Math.min(1000 * 2 ** failures, 30_000),
      },
    },
  });
}

/** Query key for an operation call: `["op", name, input]`. */
export function opKey<N extends CoreOperationName>(name: N, input?: CoreInput<N>): QueryKey {
  return input === undefined ? ["op", name] : ["op", name, input];
}

/**
 * Refetches every cached query whose operation name starts with `prefix` (e.g. "person.").
 *
 * A read still on its way is cancelled first. TanStack Query cancels an in-flight fetch for a
 * refetch only when the query already holds data: a first load sent before a write would
 * otherwise be taken as the answer after it (a record page's tasks, still loading, missed the task
 * just added there).
 */
export async function invalidateOps(client: QueryClient, prefix: string): Promise<void> {
  const filters = {
    predicate: (query: { queryKey: QueryKey }) =>
      query.queryKey[0] === "op" &&
      typeof query.queryKey[1] === "string" &&
      query.queryKey[1].startsWith(prefix),
  };
  await client.cancelQueries(filters);
  await client.invalidateQueries(filters);
}

/**
 * One read operation's query options: the key and the call, shared by a route's `loader` (which
 * warms the cache, on hover with intent preloading) and the components that read it (`useOp`,
 * `useSuspenseOp`), so both name the same entry (ADR 1250).
 */
export function opQueryOptions<N extends CoreOperationName>(
  name: N,
  input: CoreInput<N>,
  { staleTime }: { staleTime?: number } = {},
) {
  return queryOptions<CoreOutput<N>, Error>({
    queryKey: opKey(name, input),
    queryFn: () => callOp(name, input),
    ...(staleTime !== undefined ? { staleTime } : {}),
  });
}

/** Runs a read operation as a query. */
export function useOp<N extends CoreOperationName>(
  name: N,
  input: CoreInput<N>,
  options: Omit<UseQueryOptions<CoreOutput<N>, Error>, "queryKey" | "queryFn"> = {},
) {
  return useQuery<CoreOutput<N>, Error>({
    ...opQueryOptions(name, input),
    ...options,
  });
}

/**
 * Reads an operation its route's loader has already put in the cache (`preloadOp` awaited): the
 * component renders with the data, never a loading state of its own. The route renders on the
 * client only (`ssr: false`): the server render reads no data (ADR 1250).
 */
export function useSuspenseOp<N extends CoreOperationName>(
  name: N,
  input: CoreInput<N>,
  options: { staleTime?: number } = {},
) {
  return useSuspenseQuery(opQueryOptions(name, input, options));
}

/** Whether this runs in the browser: loaders warm the cache there only, never in the server render. */
export const inBrowser = () => typeof window !== "undefined";

/**
 * A route guard's or loader's read: the cached answer at once when there is one (asked again in
 * the background once stale), else the call. One a write has marked invalid (invalidateAfterWrite)
 * is asked for again and waited on: the next page must not be decided by the answer from before
 * the write.
 */
export function readCached<TQueryFnData, TQueryKey extends QueryKey>(
  client: QueryClient,
  options: EnsureQueryDataOptions<TQueryFnData, Error, TQueryFnData, TQueryKey>,
): Promise<TQueryFnData> {
  if (client.getQueryState(options.queryKey)?.isInvalidated) {
    return client.fetchQuery({ ...options, staleTime: 0 });
  }
  return client.ensureQueryData({ ...options, revalidateIfStale: true });
}

/** The same for a list's first page: rows a write has since changed are read again, not shown. */
export function readCachedList<T, K extends QueryKey, P>(
  client: QueryClient,
  options: FetchInfiniteQueryOptions<T, Error, T, K, P>,
): Promise<InfiniteData<T, P>> {
  return client.getQueryState(options.queryKey)?.isInvalidated
    ? client.fetchInfiniteQuery({ ...options, staleTime: 0 } as typeof options)
    : client.ensureInfiniteQueryData(options as never);
}

/**
 * For what is asked again each time its page opens: the page's loader and the page itself read it
 * within a moment of each other, and that is one opening.
 */
export const EACH_OPENING_MS = 2_000;

/**
 * A loader's read: the cached answer when there is one (asked again in the background once
 * stale), else the call. In the browser only; on the server it resolves at once.
 */
export async function preloadOp<N extends CoreOperationName>(
  client: QueryClient,
  name: N,
  input: CoreInput<N>,
  options: { staleTime?: number } = {},
): Promise<void> {
  if (!inBrowser()) return;
  await readCached(client, opQueryOptions(name, input, options));
}

/** What a cursor-paged read answers: a page, and the cursor of the next one. */
type Paged = { nextCursor?: string | null };

/** Runs a cursor-paged read as an infinite query, under the same key as `useOp` would use. */
// Any operation's name, not a union of the paged ones worked out over every operation: that
// union grew past the compiler's limit at about 630 operations (stage 79 step 12). A read that
// does not page answers no `nextCursor`, so it is one page.
export function opInfiniteQueryOptions<N extends CoreOperationName>(
  name: N,
  input: CoreInput<N>,
  { staleTime }: { staleTime?: number } = {},
) {
  return infiniteQueryOptions({
    queryKey: opKey(name, input),
    queryFn: ({ pageParam }) =>
      // The cursor is the one field every paged input has.
      callOp(name, { ...input, ...(pageParam ? { cursor: pageParam } : {}) } as CoreInput<N>),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page: CoreOutput<N>) => (page as Paged).nextCursor ?? undefined,
    ...(staleTime !== undefined ? { staleTime } : {}),
  });
}

export function useInfiniteOp<N extends CoreOperationName>(
  name: N,
  input: CoreInput<N>,
  options: { staleTime?: number } = {},
) {
  return useInfiniteQuery(opInfiniteQueryOptions(name, input, options));
}

/** A loader's warming of a paged read's first page (browser only; never awaited by the page). */
export function preloadInfiniteOp<N extends CoreOperationName>(
  client: QueryClient,
  name: N,
  input: CoreInput<N>,
  options: { staleTime?: number } = {},
): void {
  if (!inBrowser()) return;
  void client.ensureInfiniteQueryData(opInfiniteQueryOptions(name, input, options));
}

/**
 * Reads every write can change besides its own object: the audit log and History tabs, timelines
 * (system activities for tracked fields, job changes, task completion), Trash, and search.
 */
export const WRITE_SIDE_EFFECTS = ["audit.", "activity.", "trash.", "search."] as const;

/**
 * The signed-in session (`getSession`), cached for the shell's route guard (lib/session.ts). Not
 * an operation, so it has a key of its own.
 */
export const SESSION_KEY = ["session"] as const;

/**
 * Writes that can change the shell: who the person is and what they may open (their role, pack
 * role and permissions, the setup wizard) and what is installed. After one, the session, the menu
 * (`places.mine`), the screens (`screens.mine`) and the objects (`schema.objects`) are asked
 * again; they are otherwise cached for minutes (ADR 1250).
 */
export const SHELL_WRITES = ["user.", "setup.", "extension.", "screens.", "sample."] as const;
export const SHELL_READS = ["places.", "screens.", "schema.", "extension."] as const;

/** Whether a write can change the shell (SHELL_WRITES). */
export function changesShell(name: string): boolean {
  return SHELL_WRITES.some((prefix) => name.startsWith(prefix));
}

/**
 * Refetches what any write may have changed: its object's queries, WRITE_SIDE_EFFECTS and what the
 * packs' open screens have read.
 */
export function invalidateAfterWrite(
  client: QueryClient,
  name: string,
  extra: readonly string[] = [],
): Promise<void> {
  const object = `${name.split(".")[0]}.`;
  const shell = changesShell(name);
  const prefixes = new Set([object, ...WRITE_SIDE_EFFECTS, ...extra]);
  // The shell's reads are marked invalid (what is shown is asked again now): a route guard or
  // loader reading one next (readCached) waits for a new answer rather than take the one from
  // before the write.
  // A pack's sections on the page (a job's quote) read the same record with a client of their own.
  const sections = { queryKey: ["screen"] };
  return Promise.all([
    ...[...prefixes, ...(shell ? SHELL_READS : [])].map((prefix) => invalidateOps(client, prefix)),
    client.cancelQueries(sections).then(() => client.invalidateQueries(sections)),
    ...(shell ? [client.invalidateQueries({ queryKey: SESSION_KEY })] : []),
  ]).then(() => undefined);
}

/**
 * Runs a write operation as a mutation. On success it invalidates queries for the operation's
 * object (`person.update` → every `person.*` query), the side effects every write may have
 * (audit, timelines, Trash, search) and any extra `invalidates` prefixes.
 */
export function useOpMutation<N extends CoreOperationName>(
  name: N,
  { invalidates = [] }: { invalidates?: string[] } = {},
) {
  const client = useQueryClient();
  return useMutation<CoreOutput<N>, Error, CoreInput<N>>({
    mutationFn: (input) => callOp(name, input),
    onSuccess: () => invalidateAfterWrite(client, name, invalidates),
  });
}

/** A short, user-facing message for any error from an operation call. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Something went wrong";
}
