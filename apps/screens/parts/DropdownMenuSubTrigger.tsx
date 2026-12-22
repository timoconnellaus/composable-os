// The parts checks' drawing of DropdownMenuSubTrigger: in an open menu; state=open is its sub-menu open (stage 95).
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { UsersIcon } from "lucide-react";

export default function DropdownMenuSubTriggerPreview({
  values,
}: {
  values: Record<string, string>;
}) {
  return (
    <DropdownMenu open>
      <DropdownMenuTrigger />
      {/* 216 inside its padding and border, as the library draws an item. */}
      <DropdownMenuContent className="w-[226px]">
        <DropdownMenuSub open={values.state === "open"}>
          <DropdownMenuSubTrigger>
            <UsersIcon />
            Invite people
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem>By email</DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
