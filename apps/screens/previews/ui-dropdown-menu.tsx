import { Button } from "../../../blocks/ui-button/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../blocks/ui-dropdown-menu/dropdown-menu.tsx";

export const width = 480;
export const click = { role: "button", name: "More" };

export default function Preview() {
  return (
    <div className="h-56">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">More</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem>With tracking…</DropdownMenuItem>
          <DropdownMenuItem>Print a label</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">Cancel the order</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
