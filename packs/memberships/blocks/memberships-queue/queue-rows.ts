// The memberships queue's rows (stage 96 step 9), from the subscriptions the host lists and the
// people who hold them: the groups the generated view (queue-view.tsx) draws. Display only: which
// state a membership is in is the payment provider's, mirrored by the host; nothing here works out
// a date or an amount.
import { formatDay, formatMinor } from "@composable-os/client";
import type { MembershipSubscription } from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";

/** One person's row, as the view's rows take it. */
export interface QueueRow {
  id: string;
  title: string;
  line: string;
  fact1: string;
  fact2: string;
  divider: boolean;
}

/** The four groups the queue shows, each in the order the host gave them. */
export interface QueueGroups {
  failed: QueueRow[];
  waiting: QueueRow[];
  leaving: QueueRow[];
  paused: QueueRow[];
}

const day = (iso: string | null | undefined) => formatDay(iso, { weekday: "short", year: false });

/** "$65 a week": one period's price, as the host gave it. */
export function priceWords(sub: MembershipSubscription): string {
  return t("gym.memberships.queue.price", {
    price: formatMinor(sub.amount, sub.currency),
    interval: sub.interval,
  });
}

/** Which group a membership is in, or none when nothing about it needs anyone. */
export function groupOf(sub: MembershipSubscription): keyof QueueGroups | null {
  if (sub.state === "past_due" || sub.state === "unpaid") return "failed";
  if (sub.state === "incomplete") return "waiting";
  if (sub.state === "paused") return "paused";
  if (
    (sub.state === "active" || sub.state === "trialing") &&
    (sub.cancelAtPeriodEnd || sub.cancelAt)
  )
    return "leaving";
  return null;
}

/** What has happened to it, in words: when it failed, when it ends, when it is back. */
export function lineOf(sub: MembershipSubscription): string {
  switch (groupOf(sub)) {
    case "failed":
      if (sub.actionUrl) return t("gym.memberships.queue.askedToConfirm");
      if (sub.state === "unpaid") return t("gym.memberships.queue.stoppedTrying");
      return sub.failingSince
        ? t("gym.memberships.queue.failedSince", { day: day(sub.failingSince) })
        : t("gym.memberships.queue.failed");
    case "waiting":
      return t("gym.memberships.queue.signedUpNotPaid", { day: day(sub.createdAt) });
    case "leaving":
      return t("gym.memberships.queue.lastDay", {
        day: day(sub.cancelAt ?? sub.currentPeriodEnd),
      });
    case "paused": {
      const back = sub.change?.kind === "pause" ? sub.change.pauseUntil : null;
      return back
        ? t("gym.memberships.queue.pausedBack", { day: day(back) })
        : t("gym.memberships.queue.paused");
    }
    default:
      return "";
  }
}

/**
 * The groups, each row named by its holder (or its payer), with a rule above every row but the
 * first, as the design draws them.
 */
export function queueGroups(
  subs: readonly MembershipSubscription[],
  names: ReadonlyMap<string, string>,
): QueueGroups {
  const groups: QueueGroups = { failed: [], waiting: [], leaving: [], paused: [] };
  for (const sub of subs) {
    const group = groupOf(sub);
    if (!group) continue;
    const who = sub.holderPersonId ?? sub.payerPersonId;
    const rows = groups[group];
    rows.push({
      id: sub.id,
      title: (who && names.get(who)) || sub.planTitle,
      line: lineOf(sub),
      fact1: sub.planTitle,
      fact2: priceWords(sub),
      divider: rows.length > 0,
    });
  }
  return groups;
}
