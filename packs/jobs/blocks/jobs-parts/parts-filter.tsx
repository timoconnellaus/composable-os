import { t } from "@composable-os/pack-jobs/messages";
import type { ComponentProps, ReactNode } from "react";
import { Input } from "../ui-input/input.tsx";
import { Select, SelectContent, SelectTrigger, SelectValue } from "../ui-select/select.tsx";
import { Toggle } from "../ui-toggle/toggle.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface PartsFilterProps extends Omit<ComponentProps<"div">, "children"> {
  count: number;
  selectTriggerChildren?: ReactNode;
  className?: string;
}

export function PartsFilter({
  count,
  selectTriggerChildren,
  className,
  ...props
}: PartsFilterProps) {
  return (
    <div className={cn("flex gap-2 items-center", className)} {...props}>
      <Input className="w-70 shrink-0 h-9" placeholder={t("trade.stock.search")} />
      <Select defaultValue={t("trade.stock.filter.place")}>
        <SelectTrigger className="w-37.5 shrink-0 h-8" size="sm">
          <SelectValue>{t("trade.stock.filter.place")}</SelectValue>
        </SelectTrigger>
        <SelectContent>{selectTriggerChildren}</SelectContent>
      </Select>
      <Toggle className="h-8 min-w-8" variant="outline" size="sm">
        {t("trade.stock.filter.belowMinimum", { count })}
      </Toggle>
    </div>
  );
}
