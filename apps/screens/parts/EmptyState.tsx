// The parts checks' drawing of EmptyState (stage 95): its title, its line and the design's action.
import { Button } from "@composable-os/ui/components/button";
import { EmptyState } from "@composable-os/ui/components/empty-state";

export default function EmptyStatePreview({
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <EmptyState
      title={texts.title}
      description={texts.description}
      action={<Button variant="outline">Show the next fortnight</Button>}
    />
  );
}
