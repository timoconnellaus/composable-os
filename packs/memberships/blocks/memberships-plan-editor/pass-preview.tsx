// The member's own pass, beside the pass editor and live as it is typed (stage 182): what is left,
// its last day or what starts its days, and what it costs. The words are the ones the member's
// screens use (the pack's client), so the two cannot say different things.
// Drawn from the mock-up .kim/mockups/gym/passes/gym.html, "My pass".
import { addDays, formatDay, formatMajor, todayIn } from "@composable-os/client";
import {
  allowsWords,
  amountOf,
  lastsWords,
  type PassForm,
  startsWords,
  waitsWords,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { cn } from "../ui-utils/utils.ts";

const whole = (text: string) => (/^\d+$/.test(text) && Number(text) > 0 ? Number(text) : null);

export function PassPreview({ form, currency }: { form: PassForm; currency: string | null }) {
  const uses = form.endless ? null : whole(form.uses);
  const days = whole(form.days);
  const later = form.starts === null || form.starts === "bought" ? null : form.starts;
  const price = amountOf(form.price);
  const last = days ? formatDay(addDays(todayIn(), days - 1), { weekday: "short" }) : null;
  return (
    <section
      className="flex flex-col gap-2"
      aria-label={t("gym.memberships.plans.membersSee")}
      data-cos="part:memberships.pass.preview"
    >
      <span className="text-xs text-muted-foreground">{t("gym.memberships.plans.membersSee")}</span>
      <div className="dark flex min-h-72 flex-col gap-3 rounded-2xl border border-border bg-background p-4 text-foreground">
        <span className="font-heading text-xl tracking-tight">
          {t("gym.memberships.passes.myPass")}
        </span>
        <div className="flex flex-col gap-1 rounded-xl bg-card px-3 py-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <span
              className={cn(
                "min-w-0 text-sm font-medium break-words",
                !form.title.trim() && "text-muted-foreground",
              )}
            >
              {form.title.trim() || t("gym.memberships.passes.yourPass")}
            </span>
            {uses ? (
              <span className="shrink-0 text-sm font-semibold">
                {t("gym.memberships.passes.leftN", { count: uses })}
              </span>
            ) : null}
          </div>
          <span className="text-xs text-muted-foreground">
            {later && days
              ? waitsWords({ waits: later, days, startBy: null })
              : last
                ? t("gym.memberships.passes.useBy", { day: last })
                : t("gym.memberships.passes.noLastDay")}
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-xl bg-card px-3 py-2.5 text-sm">
          <span>
            {allowsWords({
              uses,
              covers: [
                ...(form.classes ? ["classes"] : []),
                ...(form.sessions ? ["sessions"] : []),
                ...(form.rooms ? ["rooms"] : []),
              ],
              weekdays: form.weekdays,
              fromMinute: form.fromMinute,
              untilMinute: form.untilMinute,
            })}
          </span>
          <span className="text-xs text-muted-foreground">
            {[
              lastsWords({ uses, validDays: days }),
              days
                ? startsWords({
                    starts: form.starts,
                    startWithinMonths: later ? whole(form.startWithin) : null,
                  })
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
        {price !== null ? (
          <div className="mt-auto rounded-full bg-primary px-4 py-2.5 text-center text-sm font-medium text-primary-foreground">
            {t("gym.memberships.passes.buyFor", { amount: formatMajor(price, currency) })}
          </div>
        ) : null}
      </div>
    </section>
  );
}
