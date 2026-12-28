// The one to one being set up, as a member's phone shows it, while it is typed.
import { formatMinuteOfDay } from "@composable-os/client";
import { extraLabel, type OneToOneSetup, shortPrice } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type CancelDraft, costWords, whenWords } from "./cancel-draft.ts";
import { amountOf, type Draft, howLong, minutesOf } from "./draft.ts";

export function Preview({
  draft,
  setup,
  currency,
}: {
  draft: Draft;
  setup: OneToOneSetup;
  currency: string | null;
}) {
  const lengths = draft.lengths.flatMap((l) => {
    const minutes = minutesOf(l.minutes);
    return minutes
      ? [
          {
            key: l.key,
            label: `${minutes} min`,
            price: shortPrice(amountOf(l.price) ?? null, currency),
          },
        ]
      : [];
  });
  const staff = draft.staff.flatMap((s) => {
    const who = setup.staffMembers.find((m) => m.id === s.id);
    return who ? [{ ...who, extra: extraLabel(amountOf(s.extra) ?? 0, currency) }] : [];
  });
  const late = draft.lateMinutes ?? setup.defaults.lateMinutes;
  return (
    <aside
      aria-label={t("gym.setUp.inTheApp")}
      className="grid w-full shrink-0 content-start gap-2 lg:w-80"
    >
      <p className="text-muted-foreground text-sm">{t("gym.setUp.inTheApp")}</p>
      <div className="dark grid min-h-72 content-start gap-4 rounded-3xl border bg-background px-4 py-5 text-foreground">
        <p className="min-h-7 font-bold text-xl">{draft.title.trim()}</p>
        {draft.description.trim() ? (
          <p className="text-muted-foreground text-sm">{draft.description.trim()}</p>
        ) : null}
        {draft.forTwo === "may" ? (
          <div className="grid gap-2">
            <p className="font-medium text-sm">{t("gym.oneToOne.howMany")}</p>
            <ul className="flex gap-2 font-semibold text-center text-sm">
              {[1, 2].map((n) => (
                <li key={n} className="flex-1 rounded-lg border px-3 py-2 first:border-foreground">
                  {n}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {lengths.length ? (
          <div className="grid gap-2">
            <p className="font-medium text-sm">{t("gym.oneToOne.howLong")}</p>
            <ul className="flex flex-wrap gap-2">
              {lengths.map((l, i) => (
                <li
                  key={l.key}
                  className={`grid flex-1 rounded-lg border px-3 py-2 text-center text-sm ${i ? "" : "border-foreground"}`}
                >
                  <span className="font-semibold">{l.label}</span>
                  <span>{l.price}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {staff.length ? (
          <div className="grid gap-2">
            <p className="font-medium text-sm">{t("gym.bookings.coach")}</p>
            <ul className="divide-y rounded-lg border text-sm">
              {staff.map((s) => (
                <li key={s.id} className="flex min-h-12 items-center justify-between gap-3 px-3">
                  <span className="font-medium">{s.name}</span>
                  <span className="text-muted-foreground">{s.extra}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="text-muted-foreground text-sm">
          {terms(draft.cancel, late, (amount) => shortPrice(amountOf(amount) ?? null, currency))}
        </p>
      </div>
    </aside>
  );
}

/** "Free to cancel until 24 hours before. After that it costs 50%, from 4 hours before it uses…" */
function terms(cancel: CancelDraft, late: number, price: (amount: string) => string): string {
  if (cancel.at === null && !late) return t("gym.setUp.freeUntilStart");
  const words = {
    before: (minutes: number) =>
      minutes ? t("gym.setUp.before", { time: howLong(minutes) }) : t("gym.setUp.starts"),
    clock: formatMinuteOfDay,
  };
  const when = whenWords({ minutes: late, at: cancel.at, days: cancel.days }, words);
  const costs = [
    t("gym.setUp.termsAfter", { cost: costWords(cancel, price) }),
    ...cancel.steps.map((s) =>
      t("gym.setUp.termsFrom", { when: whenWords(s, words), cost: costWords(s, price) }),
    ),
  ];
  return `${t("gym.setUp.termsFree", { when })} ${costs.join(", ")}.`;
}
