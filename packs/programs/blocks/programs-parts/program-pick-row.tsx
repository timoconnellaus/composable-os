import { t } from "@composable-os/pack-programs/messages";
import { Badge } from "../ui-badge/badge.tsx";
import { Pressable, type PressProps } from "../ui-pressable/pressable.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface ProgramPickRowProps {
  layout?: "row" | "stack";
  state?: "rest" | "selected";
  rootPress?: PressProps;
  inLibrary?: boolean;
  name: string;
  detail: string;
  className?: string;
}

export function ProgramPickRow({
  layout = "row",
  state = "rest",
  rootPress,
  inLibrary = false,
  name,
  detail,
  className,
}: ProgramPickRowProps) {
  return (
    <Pressable
      className={cn(
        "flex gap-2 px-2 py-1.5 items-center rounded-sm",
        state === "selected" && "bg-accent",
        className,
      )}
      press={rootPress}
    >
      {layout === "stack" && (
        <span className="flex flex-col gap-0.5 items-start min-w-0 flex-1">
          <span className="self-stretch text-sm font-medium text-foreground">{name}</span>
          <span className="self-stretch text-xs text-muted-foreground">{detail}</span>
        </span>
      )}
      {inLibrary && <Badge variant="outline">{t("gym.programs.library")}</Badge>}
      {layout === "row" && (
        <span className="min-w-0 flex-1 text-[13px] leading-4.5 font-medium text-foreground">
          {name}
        </span>
      )}
      {layout === "row" && <span className="shrink-0 text-xs text-muted-foreground">{detail}</span>}
    </Pressable>
  );
}
