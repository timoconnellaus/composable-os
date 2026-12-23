import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { Badge } from "../ui-badge/badge.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface HistoryRowProps extends Omit<ComponentProps<"div">, "children"> {
  date: string;
  what: string;
  value: string;
  hasBest?: boolean;
  className?: string;
}

export function HistoryRow({
  date,
  what,
  value,
  hasBest = false,
  className,
  ...props
}: HistoryRowProps) {
  return (
    <div className={cn("flex gap-3 items-center", className)} {...props}>
      <span className="w-11 shrink-0 text-xs tabular-nums text-muted-foreground">{date}</span>
      <span className="min-w-0 flex-1 text-xs tabular-nums text-foreground">{what}</span>
      <span className="shrink-0 text-xs tabular-nums text-foreground">{value}</span>
      {hasBest && <Badge variant="outline">{t("gym.programs.best")}</Badge>}
    </div>
  );
}
