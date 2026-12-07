// A record's History: its changes and the automation runs that touched it, as one list newest first
// (COS-16). Both are paged newest first, so while one list has more to load, what the other has
// that is older than its last loaded item waits: it would otherwise sit above items not yet shown.

export type HistoryRow<C, R> =
  | { kind: "change"; at: string; item: C }
  | { kind: "run"; at: string; item: R };

export function mergeHistory<C extends { at: string }, R extends { startedAt: string }>(
  changes: readonly C[],
  runs: readonly R[],
  { changesHaveMore, runsHaveMore }: { changesHaveMore: boolean; runsHaveMore: boolean },
): HistoryRow<C, R>[] {
  const oldest = (items: readonly { at: string }[]) =>
    items.length ? Math.min(...items.map((i) => Date.parse(i.at))) : Number.POSITIVE_INFINITY;
  const rows: HistoryRow<C, R>[] = [
    ...changes.map((item) => ({ kind: "change" as const, at: item.at, item })),
    ...runs.map((item) => ({ kind: "run" as const, at: item.startedAt, item })),
  ];
  const changeRows = rows.filter((r) => r.kind === "change");
  const runRows = rows.filter((r) => r.kind === "run");
  // Nothing older than what a list with more to come has loaded (when it has loaded nothing yet,
  // nothing from the other list waits on it: that list is shown as it is).
  let cutoff = Number.NEGATIVE_INFINITY;
  if (changesHaveMore && changeRows.length) cutoff = Math.max(cutoff, oldest(changeRows));
  if (runsHaveMore && runRows.length) cutoff = Math.max(cutoff, oldest(runRows));
  return rows
    .filter((r) => Date.parse(r.at) >= cutoff)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
