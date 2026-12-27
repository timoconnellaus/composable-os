// What the host refused of a layout, where it is. Pure: no React.

/**
 * The faults the host reported for a layout, by path: `weeks.0.sessions.1.day` → "At most 7". The
 * builder shows each beside the part it names, and a part's own faults and those inside it
 * (`faultsUnder`). The host's document check reports every fault with its path (ADR 0445); a ref
 * to a missing exercise reports its path in `details.path`.
 */
export function faultsOf(error: unknown, field = "layout"): Map<string, string> {
  const out = new Map<string, string>();
  const details = (error as { details?: unknown } | null)?.details as
    | {
        field?: string;
        issues?: { path?: (string | number)[]; message?: string }[];
        path?: (string | number)[];
      }
    | undefined;
  if (!details || (details.field && details.field !== field)) return out;
  for (const issue of details.issues ?? []) {
    out.set((issue.path ?? []).join("."), issue.message ?? "Not allowed here");
  }
  if (details.path) {
    const message = (error as { message?: string }).message ?? "Not found";
    out.set(details.path.join("."), message.replace(/^[^:]*:\s*/, ""));
  }
  return out;
}

/** The faults at `path` and inside it. */
export function faultsUnder(faults: ReadonlyMap<string, string>, path: string): string[] {
  return [...faults].filter(([p]) => p === path || p.startsWith(`${path}.`)).map(([, m]) => m);
}
