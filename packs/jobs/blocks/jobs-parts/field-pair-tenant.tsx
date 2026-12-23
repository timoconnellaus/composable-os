import { t } from "@composable-os/pack-jobs/messages";
import type { ComponentProps, ReactNode } from "react";
import { Field, FieldDescription, FieldLabel } from "../ui-field/field.tsx";
import { Select, SelectContent, SelectTrigger, SelectValue } from "../ui-select/select.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface FieldPairTenantProps extends Omit<ComponentProps<"div">, "children"> {
  value?: string;
  hasDescription: ReactNode;
  description?: string;
  value2?: string;
  selectTriggerChildren?: ReactNode;
  className?: string;
}

export function FieldPairTenant({
  value,
  hasDescription,
  description,
  value2,
  selectTriggerChildren,
  className,
  ...props
}: FieldPairTenantProps) {
  return (
    <div className={cn("flex gap-3 items-start", className)} {...props}>
      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
        {
          <>
            <FieldLabel>{t("trade.bookVisit.window")}</FieldLabel>
            <Select defaultValue={value}>
              <SelectTrigger className="h-9 self-stretch" size="default">
                <SelectValue>{value}</SelectValue>
              </SelectTrigger>
              <SelectContent>{selectTriggerChildren}</SelectContent>
            </Select>
            {hasDescription && (
              <FieldDescription className="self-stretch">{description}</FieldDescription>
            )}
          </>
        }
      </Field>
      <Field className="w-28 shrink-0 gap-1.5" orientation="vertical">
        {
          <>
            <FieldLabel>{t("trade.bookVisit.length")}</FieldLabel>
            <Select defaultValue={value2}>
              <SelectTrigger className="h-9 self-stretch" size="default">
                <SelectValue>{value2}</SelectValue>
              </SelectTrigger>
              <SelectContent>{selectTriggerChildren}</SelectContent>
            </Select>
          </>
        }
      </Field>
    </div>
  );
}
