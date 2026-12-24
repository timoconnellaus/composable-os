import { t } from "@composable-os/pack-programs/messages";
import { Button } from "@composable-os/ui/components/button";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps } from "react";
import { LevelMeter } from "../../../../packs/programs/blocks/programs-parts/level-meter";

export interface LibraryCardProps extends Omit<ComponentProps<"div">, "children"> {
  kind?: "progression" | "exercise";
  state?: "rest" | "dragging";
  name: string;
  meta?: string;
  levels?: string;
  detail?: string;
  gymProgramsAddPress?: Partial<ComponentProps<typeof Button>>;
  className?: string;
}

export function LibraryCard({
  kind = "progression",
  state = "rest",
  name,
  meta,
  levels,
  detail,
  gymProgramsAddPress,
  className,
  ...props
}: LibraryCardProps) {
  return (
    <div
      className={cn(
        "flex",
        kind === "progression" && "flex-col gap-1 p-3 items-start",
        ((kind === "progression" && state === "rest") ||
          (kind === "progression" && state === "dragging") ||
          (kind === "exercise" && state === "dragging")) &&
          "bg-card rounded-md",
        kind === "progression" && state === "rest" && "border",
        state === "rest" && "border-border",
        state === "dragging" && "border-[1.5px] border-ring",
        kind === "exercise" && "gap-2 px-3 py-2 items-center",
        kind === "exercise" && state === "rest" && "border-b",
        className,
      )}
      {...props}
    >
      {kind === "exercise" && (
        <div className="flex flex-col gap-0.5 items-start min-w-0 flex-1">
          <span className="self-stretch text-[13px] leading-4.5 text-foreground">{name}</span>
          <span className="self-stretch text-xs text-muted-foreground">{detail}</span>
        </div>
      )}
      {kind === "exercise" && (
        <Button
          variant="link"
          size="inline"
          className="phone:-my-2 phone:-mr-3 phone:h-11 phone:min-w-11 phone:px-3"
          {...gymProgramsAddPress}
        >
          {t("gym.programs.add")}
        </Button>
      )}
      {kind === "progression" && (
        <div className="flex gap-2 items-center self-stretch">
          <LevelMeter levels="5" />
          <span className="min-w-0 flex-1 text-[13px] leading-4.5 font-medium text-foreground">
            {name}
          </span>
        </div>
      )}
      {kind === "progression" && (
        <span className="self-stretch text-xs text-muted-foreground">{meta}</span>
      )}
      {kind === "progression" && (
        <span className="self-stretch text-xs text-foreground">{levels}</span>
      )}
    </div>
  );
}
