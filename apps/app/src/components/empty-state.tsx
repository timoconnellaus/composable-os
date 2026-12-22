// Empty and error states: an icon, a title, a line of text and an optional action. Every list and
// panel uses these, so "nothing here" and "could not load" look the same everywhere. Both are the
// shared parts (`EmptyState` and `ErrorState` of @composable-os/ui), the ones the blocks use too:
// this file gives them the app's words for an error and its "Try again".
import { Button } from "@composable-os/ui/components/button";
import { EmptyState as EmptyStatePart } from "@composable-os/ui/components/empty-state";
import { ErrorState as ErrorStatePart } from "@composable-os/ui/components/error-state";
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
    <ErrorStatePart
      data-testid="error-state"
      title={title}
      emptyStateIcon={CircleAlertIcon}
      emptyStateDescription={errorMessage(error)}
      emptyStateAction={
        onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RotateCwIcon />
            Try again
          </Button>
        ) : undefined
      }
      className={className}
    />
  );
}
