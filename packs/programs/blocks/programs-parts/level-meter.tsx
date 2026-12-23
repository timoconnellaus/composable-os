import type { ComponentProps } from "react";
import { cn } from "../ui-utils/utils.ts";
import { LevelBar } from "./level-bar.tsx";

export interface LevelMeterProps extends Omit<ComponentProps<"div">, "children"> {
  levels?: "3" | "4" | "5" | "6";
  className?: string;
}

export function LevelMeter({ levels = "3", className, ...props }: LevelMeterProps) {
  return (
    <div className={cn("flex gap-0.5 items-end w-fit", className)} {...props}>
      <LevelBar step="1" on />
      <LevelBar step="2" on />
      <LevelBar step="3" on />
      {levels !== "3" && <LevelBar step="4" on />}
      {(levels === "5" || levels === "6") && <LevelBar step="5" on />}
      {levels === "6" && <LevelBar step="6" on />}
    </div>
  );
}
