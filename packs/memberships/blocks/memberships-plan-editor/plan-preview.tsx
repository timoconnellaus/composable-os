// What members see of a plan, beside the editor and live as it is typed (stage 151): its name, what
// it gives, each price as a choice, what they pay and the button. The words are the ones the
// member's own plan page uses (the pack's client), so the two cannot say different things.
// Drawn from the mock-up .kim/mockups/gym/plan-prices/gym.html, "New plan".
import {
  formatMajor,
  forWords,
  pickedWords,
  priceWords,
  type WhoPick,
} from "@composable-os/client";
import {
  afterFormWords,
  agesOfForm,
  allowsWords,
  everyOf,
  feesWith,
  hidesPrices,
  lengthWords,
  type PlanForm,
  priceOf,
  shownPrice,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { cn } from "../ui-utils/utils.ts";
import { noticeLabel } from "./cancelling.tsx";
import type { WhoChoices } from "./price-row.tsx";

/** What a plan gives, in a line, from what is typed. */
export const givesWords = (form: PlanForm): string =>
  form.summary.trim() ||
  allowsWords({
    uses: /^\d+$/.test(form.uses) ? Number(form.uses) : null,
    per: form.per,
    weekdays: [],
    fromMinute: null,
    untilMinute: null,
    covers: [
      ...(form.classes || !form.sessions ? ["classes"] : []),
      ...(form.sessions ? ["sessions"] : []),
    ],
  });

export function PlanPreview({
  form,
  currency,
  who,
  leavingOn,
}: {
  form: PlanForm;
  currency: string | null;
  who: WhoChoices;
  /** Notice is asked for: while it is off, members do not see it. */
  leavingOn: boolean;
}) {
  const named = (choices: WhoChoices["plans"]) => new Map(choices.map((c) => [c.value, c.label]));
  const names = { proofs: named(who.proofs), plans: named(who.plans) };
  /** "For new people"; null: anyone. */
  const forOf = (pick: WhoPick) => forWords({ words: pickedWords(pick, names) });
  const hidden = hidesPrices(form);
  const prices = form.prices.flatMap((p) => {
    const price = p.shown ? priceOf(p) : null;
    return price ? [{ form: p, price }] : [];
  });
  const first = prices[0];
  const fees = first ? feesWith(form, first.form.key) : [];
  const trial = /^\d+$/.test(form.trialDays) ? Number(form.trialDays) : 0;
  return (
    <section
      className="flex flex-col gap-2"
      aria-label={t("gym.memberships.plans.membersSee")}
      data-cos="part:memberships.plan.preview"
    >
      <span className="text-xs text-muted-foreground">{t("gym.memberships.plans.membersSee")}</span>
      <div className="dark flex min-h-72 flex-col gap-3 rounded-2xl border border-border bg-background p-4 text-foreground">
        <div className="flex flex-col gap-0.5">
          <span
            className={cn(
              "font-heading text-xl tracking-tight break-words",
              !form.title.trim() && "text-muted-foreground",
            )}
          >
            {form.title.trim() || t("gym.memberships.plans.name")}
          </span>
          <span className="text-sm text-muted-foreground">
            {[givesWords(form), forOf(form.who), agesOfForm(form)].filter(Boolean).join(" · ")}
          </span>
        </div>
        {hidden ? (
          <span className="text-sm font-medium">{t("gym.memberships.plans.contactUs")}</span>
        ) : null}
        {prices.length ? (
          <ul className="flex flex-col gap-2">
            {prices.map(({ form: p, price }, at) => {
              const shown = shownPrice(price, currency, form.showAs);
              return (
                <li
                  key={p.key}
                  className={cn(
                    "flex items-start justify-between gap-3 rounded-xl border bg-card px-3 py-2.5",
                    at === 0 ? "border-primary" : "border-border",
                  )}
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="text-sm font-medium">{lengthWords(price)}</span>
                    <span className="text-xs text-muted-foreground">
                      {[forOf(p.who), afterFormWords(form, p, currency, leavingOn)]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end">
                    <span className="text-sm font-semibold">{shown.amount}</span>
                    <span className="text-xs text-muted-foreground">{shown.per}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}
        {first ? (
          <>
            <div className="flex flex-col gap-2 rounded-xl bg-card px-3 py-2.5 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="shrink-0">{t("gym.memberships.plans.youPay")}</span>
                <span className="text-right font-medium">
                  {priceWords(first.price.amount, currency, everyOf(first.price))}
                </span>
              </div>
              {fees.map((fee, at) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: two fees may share a name while typed.
                <div key={at} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 break-words">{fee.name}</span>
                  <span className="text-right font-medium">
                    {formatMajor(fee.amount, currency)}
                  </span>
                </div>
              ))}
              {leavingOn && form.noticeCount ? (
                <div className="flex items-baseline justify-between gap-3">
                  <span className="shrink-0">{t("gym.memberships.plans.previewNotice")}</span>
                  <span className="text-right font-medium">{noticeLabel(form)}</span>
                </div>
              ) : null}
            </div>
            <div className="mt-auto rounded-full bg-primary px-4 py-2.5 text-center text-sm font-medium text-primary-foreground">
              {trial > 0
                ? t("gym.memberships.plans.startTrial", { count: trial })
                : t("gym.memberships.plans.joinToday", {
                    // Nothing is saved yet, so there is no total from the host: the parts are shown.
                    amount: [first.price, ...fees]
                      .map((part) => formatMajor(part.amount, currency))
                      .join(" + "),
                  })}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
