import { Button } from "../../../blocks/ui-button/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../blocks/ui-dropdown-menu/dropdown-menu.tsx";

export const width = 320;
// The picture is the menu, open.
export const click = { role: "button", name: "Row actions" };

export default function Preview() {
  return (
    <div className="grid h-60 content-start p-4">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="w-fit">
            Row actions
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem>Duplicate</DropdownMenuItem>
          <DropdownMenuItem>Move up</DropdownMenuItem>
          <DropdownMenuItem>Move down</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">Remove</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
