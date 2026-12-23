import { EmptyState } from "@composable-os/ui/components/empty-state";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps } from "react";

export interface ErrorStateProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  title: string;
  emptyStateAction?: ComponentProps<typeof EmptyState>["action"];
  emptyStateDescription?: ComponentProps<typeof EmptyState>["description"];
  emptyStateIcon?: ComponentProps<typeof EmptyState>["icon"];
  className?: string;
}

export function ErrorState({
  title,
  emptyStateAction,
  emptyStateDescription,
  emptyStateIcon,
  className,
  ...props
}: ErrorStateProps) {
  return (
    <div role="alert" className={cn("flex flex-col items-start", className)} {...props}>
      <EmptyState
        className="self-stretch bg-destructive/5 border-destructive/30 border-solid"
        title={title}
        icon={emptyStateIcon}
        description={emptyStateDescription}
        action={emptyStateAction}
      />
    </div>
  );
}
