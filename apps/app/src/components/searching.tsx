// The rows a picker's or a search box's list shows while its first answers are on their way
// (docs/ui-rules.md U54): drawn, and said only to a screen reader.
import { Skeleton } from "@composable-os/ui/components/skeleton";

export function Searching() {
  return (
    <div role="status" aria-busy="true" aria-label="Searching" className="grid gap-3 px-4 py-3">
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-2/5" />
    </div>
  );
}
