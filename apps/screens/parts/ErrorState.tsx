// What a list shows when it could not load, as the design draws it.
import { Button } from "@composable-os/ui/components/button";
import { ErrorState } from "@composable-os/ui/components/error-state";

export default function ErrorStatePreview() {
  return (
    <ErrorState
      title="Could not load your tasks"
      emptyStateDescription="The connection dropped. Check it and try again."
      emptyStateAction={<Button variant="outline">Try again</Button>}
    />
  );
}
