// What a list shows when it could not load, as the design draws it.
import { Button } from "@composable-os/ui/components/button";
import { ErrorState } from "@composable-os/ui/components/error-state";
import { CircleAlertIcon, RotateCwIcon } from "lucide-react";

export default function ErrorStatePreview() {
  return (
    <ErrorState
      title="Could not load your tasks"
      emptyStateIcon={CircleAlertIcon}
      emptyStateDescription="The connection dropped. Check it and try again."
      emptyStateAction={
        <Button variant="outline" size="sm">
          <RotateCwIcon />
          Try again
        </Button>
      }
    />
  );
}
