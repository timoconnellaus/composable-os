// The Inbox's tabs: its conversations by email and chat in three views, and Texts (stage 98).
// One row on both pages, so the Inbox reads as one place.
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { useNavigate } from "@tanstack/react-router";
import { useTextsAccess } from "./access.tsx";

export type InboxTab = "mine" | "unassigned" | "all" | "texts";

export function InboxTabs({ value }: { value: InboxTab }) {
  const navigate = useNavigate();
  const { reads } = useTextsAccess();
  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        if (next === "texts") void navigate({ to: "/inbox/texts" });
        else
          void navigate({
            to: "/inbox",
            search: next === "all" ? {} : { view: next as "mine" | "unassigned" },
            replace: value !== "texts",
          });
      }}
    >
      <TabsList>
        <TabsTrigger value="mine">Mine</TabsTrigger>
        <TabsTrigger value="unassigned">Unassigned</TabsTrigger>
        <TabsTrigger value="all">All</TabsTrigger>
        {reads && <TabsTrigger value="texts">Texts</TabsTrigger>}
      </TabsList>
    </Tabs>
  );
}
