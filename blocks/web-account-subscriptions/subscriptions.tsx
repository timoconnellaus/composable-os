// The subscriptions part of My account (stage 48), for the web: the subscriptions the signed-in
// customer pays, each with its state in words, the price per period and the next charge or when it
// ends, and what they can do: cancel at the period's end, keep a cancelled one going, confirm a
// payment that waits for them. One part for every pack's section (Memberships, Courses): a section
// passes its own hooks over the same operations (or the account's with `only` for its plans), and
// where its pack offers more, `about` (lines of its own, such as a plan change waiting) and
// `change` (buttons of its own, such as a change of plan). The card is the Payment method
// section's (web-account-payment), once for every subscription: no section has a card button.
//
// Every action is the host's operation on the customer's own subscription (subscription.*): the
// host refuses what does not apply, and the subscription changes once the provider confirms.
// Web only: the app shows a subscription and opens the website for the rest (ADR 0714).
import {
  type AccountSubscription,
  askErrorWords,
  askedWords,
  canCancel,
  canResume,
  isLive,
  type SubscriptionsPartHooks,
  say,
  subscriptionPrice,
  subscriptionStatus,
} from "@composable-os/client";
import { type ReactNode, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

/** The words a section may give its buttons (a membership's, a course subscription's). */
export interface SubscriptionsPartWords {
  cancel?: string;
  resume?: string;
  /** Said once they have kept it going. */
  resumed?: string;
  /** Asked before cancelling. */
  confirmCancel?: string;
  /** Under the title, in place of the price per period. */
  description?: (sub: AccountSubscription) => string;
}

export function MySubscriptions<S extends AccountSubscription>({
  account,
  only,
  about,
  change,
  cancellable,
  resumable,
  onCancel,
  title = (sub) => sub.planTitle,
  status = subscriptionStatus,
  words = {},
  empty = "You have no subscription.",
  label = "Your subscriptions",
}: {
  account: SubscriptionsPartHooks<S>;
  /** Which of their subscriptions this section shows (a pack's plans). Default: every one. */
  only?: (sub: S) => boolean;
  /** A pack's own lines for one subscription (a plan change or a cooling off), above its buttons. */
  about?: (sub: S) => ReactNode;
  /** A pack's own buttons for one subscription (a change of plan), where it offers them. */
  change?: (sub: S) => ReactNode;
  /** Whether Cancel shows, beyond the host's answer that it does not already end. */
  cancellable?: (sub: S) => boolean;
  /** Whether the section keeps one going, where the host's own mark does not say it is ending. */
  resumable?: (sub: S) => boolean;
  /**
   * Opens the pack's own cancel screen, which says the last day and what is still to pay first
   * (stage 161). Left out, it asks here and ends with the period.
   */
  onCancel?: (sub: S) => void;
  /** What one is called: the plan's name, or a pack's own words ("Kids for Leo"). */
  title?: (sub: S) => string;
  /** A subscription's state in words (a pack's own, which knows its pauses). */
  status?: (sub: S) => string;
  words?: SubscriptionsPartWords;
  /** What to say when there is none; null says nothing. */
  empty?: string | null;
  label?: string;
}) {
  const subscriptions = account.useSubscriptions();
  const cancel = account.useCancelSubscription();
  const resume = account.useResumeSubscription();
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (subscriptions.isPending)
    return <PageSkeleton inPage shape="stack" label="your subscriptions" />;
  if (subscriptions.error || !subscriptions.data) {
    return <FieldError>We could not load your subscriptions.</FieldError>;
  }
  const live = subscriptions.data.items.filter((sub) => isLive(sub) && (!only || only(sub)));
  if (!live.length) {
    return empty === null ? null : <p className="text-muted-foreground text-sm">{empty}</p>;
  }

  async function act(what: "cancel" | "resume", run: () => Promise<unknown>, done?: string) {
    setProblem(null);
    setSaid(null);
    try {
      const answer = await run();
      // A pack's own words are for one that went through; the others say what happens now.
      const { asked } = (answer ?? {}) as { asked?: unknown };
      const through = !asked || asked === "sent";
      setSaid(through && done ? done : askedWords(what, answer));
      subscriptions.refetch?.();
    } catch (e) {
      setProblem(askErrorWords(what, e));
    }
  }

  const busy = cancel.isPending || resume.isPending;
  return (
    <section className="grid gap-3" aria-label={label}>
      {live.map((sub) => (
        <Card key={sub.id} data-subscription={sub.id} data-state={sub.state}>
          <CardHeader>
            <CardTitle>{title(sub)}</CardTitle>
            <CardDescription>
              {words.description ? words.description(sub) : subscriptionPrice(sub)}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <p data-testid="subscription-status">{status(sub)}</p>
            {about ? about(sub) : null}
            <div className="flex flex-wrap gap-2">
              {sub.actionUrl ? (
                <Button onClick={() => window.location.assign(sub.actionUrl ?? "")}>
                  Confirm your payment
                </Button>
              ) : null}
              {canResume(sub) || resumable?.(sub) ? (
                <Button
                  disabled={busy}
                  onClick={() =>
                    void act("resume", () => resume.mutateAsync({ id: sub.id }), words.resumed)
                  }
                >
                  {words.resume ?? "Keep it going"}
                </Button>
              ) : null}
              {canCancel(sub) && (!cancellable || cancellable(sub)) ? (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    if (onCancel) {
                      onCancel(sub);
                      return;
                    }
                    if (
                      !window.confirm(
                        words.confirmCancel ?? "Cancel? It stays yours until the period ends.",
                      )
                    ) {
                      return;
                    }
                    void act("cancel", () =>
                      cancel.mutateAsync({
                        id: sub.id,
                        reason: say("Cancelled by the {term:customer}"),
                      }),
                    );
                  }}
                >
                  {words.cancel ?? "Cancel"}
                </Button>
              ) : null}
              {change ? change(sub) : null}
            </div>
          </CardContent>
        </Card>
      ))}
      {said ? <p role="status">{said}</p> : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
    </section>
  );
}
