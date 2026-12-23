// A person or company with a part in a record: their role, name and details, with what can be
// done about them.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface PartyCardProps extends Omit<ComponentProps<"div">, "children"> {
  frame?: "plain" | "card";
  partyRole: string;
  name: string;
  hasDetail?: boolean;
  detail?: string;
  hasNote?: boolean;
  note?: string;
  hasActions?: boolean;
  actions?: ReactNode;
  className?: string;
}

export function PartyCard({
  frame = "plain",
  partyRole,
  name,
  hasDetail = true,
  detail,
  hasNote = false,
  note,
  hasActions = true,
  actions,
  className,
  ...props
}: PartyCardProps) {
  return (
    <div
      className={cn(
        "flex gap-3 items-start",
        frame === "card" && "px-3.5 py-3 bg-card border border-border rounded-md",
        className,
      )}
      {...props}
    >
      <div className="flex flex-col gap-0.5 items-start min-w-0 flex-1">
        <span className="text-xs text-muted-foreground">{partyRole}</span>
        <span className="self-stretch text-sm font-medium text-foreground">{name}</span>
        {hasDetail && (
          <span className="self-stretch text-[13px] leading-4.5 text-muted-foreground">
            {detail}
          </span>
        )}
        {hasNote && <span className="self-stretch text-xs text-muted-foreground">{note}</span>}
      </div>
      {hasActions && (
        <div className="flex items-start shrink-0">
          <div className="flex gap-1 items-start shrink-0">{actions}</div>
        </div>
      )}
    </div>
  );
}
