// The parts the programs screens share: the program document's rows and set grid, the exercise
// picker, the phases and weeks strip, exercise levels, and progress and history rows.
import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { InsertPoint } from "../ui-inline-edit/inline-edit.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface AddRowProps extends Omit<ComponentProps<"div">, "children"> {
  kind?: "sets" | "rounds";
  exercisePress?: Partial<ComponentProps<typeof InsertPoint>>;
  roundsPress?: Partial<ComponentProps<typeof InsertPoint>>;
  className?: string;
}

export function AddRow({
  kind = "sets",
  exercisePress,
  roundsPress,
  className,
  ...props
}: AddRowProps) {
  return (
    <div className={cn("flex gap-2 pt-1.5 items-start w-fit", className)} {...props}>
      <InsertPoint label={t("gym.programs.exercise")} {...exercisePress} />
      {kind === "sets" && <InsertPoint label={t("gym.programs.makeItRounds")} {...roundsPress} />}
    </div>
  );
}
