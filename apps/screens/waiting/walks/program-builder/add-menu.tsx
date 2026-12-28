// The plus under the last block, or after the last workout: an empty one, or a saved one.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { PlusIcon } from "lucide-react";
import { useRef } from "react";
import type { SavedKind } from "./saved.ts";

export function AddMenu({
  what,
  onEmpty,
  onSaved,
}: {
  what: SavedKind;
  onEmpty: () => void;
  onSaved: () => void;
}) {
  const toLibrary = useRef(false);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">
          <PlusIcon aria-hidden />
          Add {what}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        onCloseAutoFocus={(e) => {
          // The library's search has the keys now.
          if (toLibrary.current) e.preventDefault();
          toLibrary.current = false;
        }}
      >
        <DropdownMenuItem onSelect={onEmpty}>Empty {what}</DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            toLibrary.current = true;
            // Once this menu has gone, so the two don’t fight over the keys.
            setTimeout(onSaved);
          }}
        >
          Saved {what}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
