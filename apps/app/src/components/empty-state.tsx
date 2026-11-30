// Empty and error states: an icon, a title, a line of text and an optional action. Every list and
// panel uses these, so "nothing here" and "could not load" look the same everywhere. Both are the
// shared part (`EmptyState`, @composable-os/ui/components/empty-state), the one the blocks use too.
import { Button } from "@composable-os/ui/components/button";
import { EmptyState as EmptyStatePart } from "@composable-os/ui/components/empty-state";
import { cn } from "@composable-os/ui/lib/utils";
import { CircleAlertIcon, type LucideIcon, RotateCwIcon } from "lucide-react";
import type { ReactNode } from "react";
import { errorMessage } from "#/lib/query";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState(props: EmptyStateProps) {
  return <EmptyStatePart data-testid="empty-state" {...props} />;
}

export interface ErrorStateProps {
  title: string;
  error: unknown;
  /** Shows a "Try again" button. */
  onRetry?: () => void;
  className?: string;
}

/** A load failure: what failed, the error, and "Try again". Announced to screen readers. */
export function ErrorState({ title, error, onRetry, className }: ErrorStateProps) {
  return (
    <EmptyStatePart
      role="alert"
      data-testid="error-state"
      icon={CircleAlertIcon}
      title={title}
      description={errorMessage(error)}
      action={
        onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RotateCwIcon />
            Try again
          </Button>
        ) : undefined
      }
      className={cn("border-solid border-destructive/30 bg-destructive/5", className)}
    />
  );
}
