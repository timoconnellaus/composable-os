// TanStack Query over operations. Every read goes through `useOp` (keyed by operation name and
// input) and every write through `useOpMutation`, so cache invalidation is by operation name:
// `invalidateOps(client, "person.")` refetches every person.* query after a write.
import type { CoreInput, CoreOperationName, CoreOutput } from "@composable-os/core";
import {
  QueryClient,
  type QueryKey,
  type UseQueryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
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

/** Runs a read operation as a query. */
export function useOp<N extends CoreOperationName>(
  name: N,
  input: CoreInput<N>,
  options: Omit<UseQueryOptions<CoreOutput<N>, Error>, "queryKey" | "queryFn"> = {},
) {
  return useQuery<CoreOutput<N>, Error>({
    queryKey: opKey(name, input),
    queryFn: () => callOp(name, input),
    ...options,
  });
}

/** What a cursor-paged read answers: a page, and the cursor of the next one. */
type Paged = { nextCursor?: string | null };

/** Runs a cursor-paged read as an infinite query, under the same key as `useOp` would use. */
// Any operation's name, not a union of the paged ones worked out over every operation: that
// union grew past the compiler's limit at about 630 operations (stage 79 step 12). A read that
// does not page answers no `nextCursor`, so it is one page.
export function useInfiniteOp<N extends CoreOperationName>(
  name: N,
  input: CoreInput<N>,
  options: { staleTime?: number } = {},
) {
  return useInfiniteQuery({
    queryKey: opKey(name, input),
    queryFn: ({ pageParam }) =>
      // The cursor is the one field every paged input has.
      callOp(name, { ...input, ...(pageParam ? { cursor: pageParam } : {}) } as CoreInput<N>),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page: CoreOutput<N>) => (page as Paged).nextCursor ?? undefined,
    ...options,
  });
}

/**
 * Reads every write can change besides its own object: the audit log and History tabs, timelines
 * (system activities for tracked fields, job changes, task completion), Trash, and search.
 */
export const WRITE_SIDE_EFFECTS = ["audit.", "activity.", "trash.", "search."] as const;

/** Refetches what any write may have changed: its object's queries plus WRITE_SIDE_EFFECTS. */
export function invalidateAfterWrite(
  client: QueryClient,
  name: string,
  extra: readonly string[] = [],
): Promise<void> {
  const object = `${name.split(".")[0]}.`;
  const prefixes = new Set([object, ...WRITE_SIDE_EFFECTS, ...extra]);
  return Promise.all([...prefixes].map((prefix) => invalidateOps(client, prefix))).then(
    () => undefined,
  );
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
