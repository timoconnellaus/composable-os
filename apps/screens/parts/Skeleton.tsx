// The parts checks' drawing of Skeleton, as its code link's template draws it: a line of words to come (stage 95).
import { Skeleton } from "@composable-os/ui/components/skeleton";

export default function SkeletonPreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return <Skeleton className="h-4 w-60" />;
}
