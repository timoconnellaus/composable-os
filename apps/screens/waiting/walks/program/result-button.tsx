// A result's button: an icon, named by a tooltip as the mouse rests on it and as a finger holds it.
import { Button } from "@composable-os/ui/components/button";
import { Kbd } from "@composable-os/ui/components/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@composable-os/ui/components/tooltip";
import type { LucideIcon } from "lucide-react";
import { useRef, useState } from "react";

export function ResultButton({
  icon: Icon,
  says,
  keys,
  label,
  onPress,
}: {
  icon: LucideIcon;
  says: string;
  keys: string;
  label: string;
  onPress: () => void;
}) {
  const [open, setOpen] = useState(false);
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef(false);
  const letGo = () => {
    clearTimeout(hold.current);
    if (held.current) setTimeout(() => setOpen(false), 900);
  };
  return (
    <Tooltip open={open} onOpenChange={(o) => (held.current ? null : setOpen(o))}>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          // The keys do this from the search field; Tab goes on past the results.
          tabIndex={-1}
          className="touch-manipulation text-muted-foreground select-none [-webkit-touch-callout:none] hover:bg-foreground hover:text-background max-md:size-11"
          aria-label={label}
          onPointerDown={(e) => {
            held.current = false;
            if (e.pointerType === "mouse") return;
            hold.current = setTimeout(() => {
              held.current = true;
              setOpen(true);
            }, 450);
          }}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => {
            // A finger that held it was asking its name.
            if (held.current) held.current = false;
            else onPress();
          }}
        >
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4} className="flex items-center gap-2">
        {says}
        <Kbd className="bg-background/20 text-background max-md:hidden">{keys}</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}
