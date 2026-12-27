// Bookings to sort (stage 164; the mock-up .kim/mockups/gym/classes, `sort` and `sort-off`): the
// late cancels and no-shows of the last days with what each cost, and "Let off". A day's-work
// screen. The drawing's Waitlists beside it belongs to the waitlist's own piece.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { missedClass, missKind } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { MissRows } from "./miss-rows.tsx";

const DAYS = [7, 30, 90] as const;

export function BookingsToSort({
  bookings,
}: {
  bookings: Pick<BookingsHooks, "useMissed" | "useLetOff">;
}) {
  const [days, setDays] = useState<number>(DAYS[0]);
  const read = bookings.useMissed({ days });
  const items = read.data?.items ?? [];
  return (
    <div>
      <PageHeader
        title={t("gym.misses.title")}
        count={false}
        actions={
          <Select value={String(days)} onValueChange={(value) => setDays(Number(value))}>
            <SelectTrigger className="max-md:h-11" aria-label={t("gym.misses.daysLabel")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DAYS.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {t("gym.misses.lastDays", { days: String(n) })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      <div className="px-4 py-4 sm:px-6">
        {read.error ? (
          <FieldError>{t("gym.misses.notLoaded")}</FieldError>
        ) : !read.data ? (
          <PageSkeleton inPage shape="table" />
        ) : (
          <>
            {items.length === 0 ? (
              <EmptyState title={t("gym.misses.none")} description={t("gym.misses.none.says")} />
            ) : (
              <MissRows
                bookings={bookings}
                label={t("gym.misses.section")}
                currency={read.data.currency}
                rows={items.flatMap((item) =>
                  item.miss
                    ? [
                        {
                          bookingId: item.bookingId,
                          person: item.name ?? "No name",
                          title: item.name ?? "No name",
                          line: `${missKind(item.miss)} · ${missedClass(item)}`,
                          miss: item.miss,
                        },
                      ]
                    : [],
                )}
                onChanged={() => void read.refetch?.()}
              />
            )}
            {read.data.more ? (
              <p className="pt-3 text-sm text-muted-foreground">{t("gym.misses.more")}</p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
