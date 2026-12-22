// The parts checks' drawing of SidebarGroupAction (stage 95): the group's add button, in the
// corner of a group's head 240 wide, where it sits.
import { SidebarGroupAction } from "@composable-os/ui/components/sidebar";
import { PlusIcon } from "lucide-react";

export default function SidebarGroupActionPreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <div className="relative h-12 w-60">
      <SidebarGroupAction aria-label="Add a project">
        <PlusIcon />
      </SidebarGroupAction>
    </div>
  );
}
