import { Kbd } from "../ui-kbd/kbd.tsx";
import { Pressable, type PressProps } from "../ui-pressable/pressable.tsx";
import { cn } from "../ui-utils/utils.ts";
import { LevelMeter } from "./level-meter.tsx";

export interface PickerResultProps {
  kind?: "progression" | "exercise" | "add";
  state?: "rest" | "active";
  rootPress?: PressProps;
  name: string;
  levels?: string;
  meta?: string;
  hasDetail?: boolean;
  detail?: string;
  hasHint?: boolean;
  hint?: string;
  className?: string;
}

export function PickerResult({
  kind = "progression",
  state = "rest",
  rootPress,
  name,
  levels,
  meta,
  hasDetail = true,
  detail,
  hasHint = false,
  hint,
  className,
}: PickerResultProps) {
  return (
    <Pressable
      className={cn(
        "flex gap-3 px-2 py-1.5 items-center rounded-sm",
        state === "active" && "bg-accent",
        className,
      )}
      press={rootPress}
    >
      {kind === "exercise" && (
        <span className="flex flex-col gap-0.5 items-start min-w-0 flex-1">
          <span className="self-stretch text-[13px] leading-4.5 text-foreground">{name}</span>
          {hasDetail && (
            <span className="self-stretch text-xs text-muted-foreground">{detail}</span>
          )}
          {hasHint && <span className="self-stretch text-xs text-foreground">{hint}</span>}
        </span>
      )}
      {kind === "progression" && <LevelMeter levels="5" />}
      {kind !== "exercise" && (
        <span
          className={cn(
            "text-[13px] leading-4.5 text-foreground",
            kind === "progression" && "shrink-0 font-medium",
            kind === "add" && "min-w-0 flex-1",
          )}
        >
          {name}
        </span>
      )}
      {kind === "add" && <Kbd className="h-5 min-w-5">↵</Kbd>}
      {kind === "progression" && (
        <span className="min-w-0 flex-1 text-xs text-muted-foreground">{levels}</span>
      )}
      {kind !== "add" && <span className="shrink-0 text-xs text-muted-foreground">{meta}</span>}
    </Pressable>
  );
}
