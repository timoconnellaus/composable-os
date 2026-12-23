import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface ProgramPageProps extends Omit<ComponentProps<"div">, "children"> {
  hasContents?: boolean;
  contents?: ReactNode;
  document?: ReactNode;
  panel?: ReactNode;
  className?: string;
}

export function ProgramPage({
  hasContents = true,
  contents,
  document,
  panel,
  className,
  ...props
}: ProgramPageProps) {
  return (
    <div className={cn("flex items-start h-160", className)} {...props}>
      {hasContents && (
        <div className="flex flex-col gap-1 px-3 pt-3 pb-4 items-start w-60 shrink-0 self-stretch border-r border-border">
          {contents}
        </div>
      )}
      <div className="flex flex-col gap-2 px-7 pt-5 pb-6 items-start min-w-0 flex-1 self-stretch overflow-hidden">
        {document}
      </div>
      <div className="flex items-start shrink-0 self-stretch">{panel}</div>
    </div>
  );
}
