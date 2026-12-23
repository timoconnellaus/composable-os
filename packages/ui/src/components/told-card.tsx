// Whether someone has been told about a change: who, how, and the words they were sent.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps } from "react";

export interface ToldCardProps extends Omit<ComponentProps<"div">, "children"> {
  told?: boolean;
  who: string;
  how: string;
  words?: string;
  className?: string;
}

export function ToldCard({ told = true, who, how, words, className, ...props }: ToldCardProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 p-3 items-start bg-card border border-border rounded-md",
        className,
      )}
      {...props}
    >
      <div className="flex flex-col gap-px items-start self-stretch">
        <span className="self-stretch text-sm font-medium text-foreground">{who}</span>
        <span className="self-stretch text-xs text-muted-foreground">{how}</span>
      </div>
      {told && (
        <div className="flex flex-col gap-2 px-2.5 py-2 items-start self-stretch bg-muted rounded-sm">
          <span className="self-stretch text-[13px] leading-4.5 text-foreground">{words}</span>
        </div>
      )}
    </div>
  );
}
