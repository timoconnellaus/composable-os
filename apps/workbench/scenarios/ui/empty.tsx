import { Button } from "@composable-os/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@composable-os/ui/components/empty";
import { UsersIcon } from "lucide-react";
import { definePart } from "../../src/define.ts";

export default definePart({
  name: "Empty",
  source: "packages/ui/src/components/empty.tsx",
  category: "Layout and data",
  scenarios: {
    "Every part": () => (
      <div className="p-4">
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersIcon />
            </EmptyMedia>
            <EmptyTitle>No members yet</EmptyTitle>
            <EmptyDescription>Members you add or who sign up online appear here.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button>Add a member</Button>
          </EmptyContent>
        </Empty>
      </div>
    ),
    "Title only, no border": () => (
      <div className="p-4">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No notes on this member</EmptyTitle>
          </EmptyHeader>
        </Empty>
      </div>
    ),
  },
});
