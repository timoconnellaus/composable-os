import { Pressable, type PressProps } from "../ui-pressable/pressable.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface StartFromTileProps {
  state?: "rest" | "selected";
  rootPress?: PressProps;
  title: string;
  hasDetail?: boolean;
  detail?: string;
  className?: string;
}

export function StartFromTile({
  state = "rest",
  rootPress,
  title,
  hasDetail = true,
  detail,
  className,
}: StartFromTileProps) {
  return (
    <Pressable
      className={cn(
        "flex flex-col gap-0.5 px-3 py-2.5 items-start bg-card rounded-lg",
        state === "rest" && "inset-ring inset-ring-border",
        state === "selected" && "inset-ring-2 inset-ring-ring",
        className,
      )}
      press={rootPress}
    >
      <span className="self-stretch text-sm font-medium text-foreground">{title}</span>
      {hasDetail && <span className="self-stretch text-xs text-muted-foreground">{detail}</span>}
    </Pressable>
  );
}
