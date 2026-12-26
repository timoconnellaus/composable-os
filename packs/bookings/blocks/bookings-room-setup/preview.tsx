// The room being set up, as a member's phone shows it, while it is typed.
import { agesLine, roomFits, shortPrice } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { ImageIcon } from "lucide-react";
import { amountOf, type Draft } from "./draft.ts";

export function Preview({
  draft,
  currency,
  plans,
  mediaUrl,
}: {
  draft: Draft;
  currency: string | null;
  /** The names of the plans it is free with. */
  plans: readonly string[];
  mediaUrl?: ((id: string, width: number) => string) | undefined;
}) {
  const free = plans[0];
  const first = draft.lengths[0];
  const price = first ? amountOf(first.price) : null;
  const cost = free
    ? t("gym.room.freeWith", { plan: free })
    : price === 0
      ? t("gym.room.noCost")
      : shortPrice(price ?? null, currency);
  return (
    <aside
      aria-label={t("gym.roomSetUp.membersSee")}
      className="grid w-full shrink-0 content-start gap-2 lg:sticky lg:top-4 lg:w-80 lg:self-start"
    >
      <p className="text-muted-foreground text-sm">{t("gym.roomSetUp.membersSee")}</p>
      <div className="dark grid min-h-72 content-start gap-4 overflow-hidden rounded-3xl border bg-background pb-5 text-foreground">
        {draft.photo && mediaUrl ? (
          <img src={mediaUrl(draft.photo, 640)} alt="" className="h-36 w-full object-cover" />
        ) : (
          <div className="grid h-24 place-items-center bg-muted">
            <ImageIcon aria-hidden className="size-6 text-muted-foreground" />
          </div>
        )}
        <div className="grid gap-4 px-4">
          <div className="grid gap-1">
            <p className="min-h-7 font-bold text-xl">{draft.name.trim()}</p>
            <p className="text-muted-foreground text-sm">
              {draft.bookable
                ? [
                    roomFits({ byPlace: draft.byPlace, most: draft.most }),
                    draft.ages && (draft.ages.from !== null || draft.ages.to !== null)
                      ? agesLine(draft.ages)
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : t("gym.roomSetUp.notOpen")}
            </p>
            {draft.about.trim() ? <p className="text-sm">{draft.about.trim()}</p> : null}
          </div>
          {draft.bookable && draft.lengths.length ? (
            <>
              <div className="grid gap-2">
                <p className="font-medium text-sm">{t("gym.oneToOne.howLong")}</p>
                <ul className="flex flex-wrap gap-2">
                  {draft.lengths.map((l, i) => (
                    <li
                      key={l.minutes}
                      className={`flex-1 rounded-lg border px-3 py-2 text-center font-semibold text-sm ${i ? "" : "border-foreground"}`}
                    >
                      {t("gym.roomSetUp.min", { count: l.minutes })}
                    </li>
                  ))}
                </ul>
              </div>
              {cost ? <p className="text-sm">{cost}</p> : null}
              <p className="rounded-full bg-primary py-3 text-center font-semibold text-primary-foreground text-sm">
                {t("gym.room.checkAndBook")}
              </p>
            </>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
