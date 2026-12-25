// The one to one being set up, as a member's phone shows it, while it is typed.
import { extraLabel, type OneToOneSetup, shortPrice } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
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
          {late
            ? t("gym.setUp.freeBefore", { before: howLong(late) })
            : t("gym.setUp.freeUntilStart")}
        </p>
      </div>
    </aside>
  );
}
