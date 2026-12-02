import { Button } from "@composable-os/ui/components/button";
import { InboxIcon, UsersIcon } from "lucide-react";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { OperationCallError } from "#/lib/operations";
import { definePart } from "../../src/define.ts";

export default definePart({
  name: "EmptyState / ErrorState",
  source: "apps/app/src/components/empty-state.tsx",
  category: "States",
  scenarios: {
    "Empty, title only": () => (
      <div className="p-4">
        <EmptyState title="No tasks yet" />
      </div>
    ),
    "Empty with an action": () => (
      <div className="p-4">
        <EmptyState
          icon={UsersIcon}
          title="No people yet"
          description="People you add, import or who book online appear here."
          action={<Button>Add a person</Button>}
        />
      </div>
    ),
    "Empty, long description and two actions": () => (
      <div className="p-4">
        <EmptyState
          icon={InboxIcon}
          title="Nothing in your inbox that needs a reply from you or anyone on your team today"
          description="When a member writes to the gym, replies to an email or leaves a message through the website, it lands here so whoever is on the desk can answer it. Connect your email to start."
          action={
            <div className="flex flex-wrap gap-2">
              <Button>Connect email</Button>
              <Button variant="outline">Learn how the inbox works</Button>
            </div>
          }
        />
      </div>
    ),
    "Error with retry": () => (
      <div className="p-4">
        <ErrorState
          title="Couldn't load people"
          error={
            new OperationCallError({
              code: "internal",
              message: "D1_ERROR: no such column: given_name",
            })
          }
          onRetry={() => {}}
        />
      </div>
    ),
    "Error without retry": () => (
      <div className="p-4">
        <ErrorState
          title="Couldn't load this list"
          error={
            new OperationCallError({
              code: "forbidden",
              message: "You don't have permission to see bookings.",
            })
          }
        />
      </div>
    ),
  },
});
