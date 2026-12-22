import { Skeleton } from "@composable-os/ui/components/skeleton";

// The parts of a page's head (the design library's App shell page). PageCount moved here from the
// app (stage 95): parts in packages/ui draw it too (ToCheck's count of what is left).

/**
 * The live total next to a title: "6,000", "10,000+" when capped, a fixed-width skeleton while
 * counting (so the header does not shift), and nothing on error.
 */
export function PageCount({
  value,
  capped,
  isPending,
  noun,
}: {
  value: number | undefined;
  capped?: boolean | undefined;
  isPending?: boolean;
  /** For screen readers: "6,000 people". */
  noun?: string;
}) {
  if (isPending && value === undefined) {
    return <Skeleton className="h-5 w-12 rounded-full" data-testid="page-count-pending" />;
  }
  if (value === undefined) return null;
  const text = `${value.toLocaleString()}${capped ? "+" : ""}`;
  return (
    <span
      data-slot="page-count"
      className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums"
      data-testid="page-count"
    >
      {text}
      {noun && <span className="sr-only"> {noun}</span>}
    </span>
  );
}
