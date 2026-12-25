// A subscription's state as a badge (stage 32a): the label for people, the raw state in
// `data-state` for tests. The state is the host's mirror of the payment provider's.
import type { CoreOutput } from "@composable-os/core";
import { Badge } from "@composable-os/ui/components/badge";

export type SubscriptionStateName = CoreOutput<"subscription.get">["state"];

export const SUBSCRIPTION_STATE_LABELS: Record<SubscriptionStateName, string> = {
  incomplete: "Incomplete",
  expired: "Expired",
  trialing: "Trial",
  active: "Active",
  past_due: "Past due",
  unpaid: "Unpaid",
  paused: "Paused",
  ended: "Ended",
};

const VARIANTS: Record<SubscriptionStateName, "default" | "secondary" | "outline" | "destructive"> =
  {
    incomplete: "outline",
    expired: "outline",
    trialing: "secondary",
    active: "default",
    past_due: "destructive",
    unpaid: "destructive",
    paused: "outline",
    ended: "outline",
  };

/** A first payment that has no day yet: the host says so by giving a trial no end. */
export const notStarted = (s: {
  state: SubscriptionStateName;
  trialEnd: string | null;
  currentPeriodEnd: string | null;
}) => s.state === "trialing" && !s.trialEnd && !s.currentPeriodEnd;

export function SubscriptionStateBadge({
  subscription,
  testId,
}: {
  subscription: Parameters<typeof notStarted>[0];
  testId?: string;
}) {
  const { state } = subscription;
  const waits = notStarted(subscription);
  return (
    <Badge variant={waits ? "outline" : VARIANTS[state]} data-state={state} data-testid={testId}>
      {waits ? "Not started" : SUBSCRIPTION_STATE_LABELS[state]}
    </Badge>
  );
}
