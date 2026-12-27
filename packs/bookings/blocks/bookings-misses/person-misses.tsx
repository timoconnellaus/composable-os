// "Missed and late, last 30 days" on a person's page (stage 164; the mock-up
// .kim/mockups/gym/classes, `person`): each with its class and what it came to, and "Let off".
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { missedClass, missKind } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { MissRows } from "./miss-rows.tsx";

const DAYS = 30;

export function PersonMisses({
  bookings,
  personId,
}: {
  bookings: Pick<BookingsHooks, "useMissed" | "useLetOff">;
  personId: string;
}) {
  const read = bookings.useMissed({ personId, days: DAYS });
  if (read.error) return <FieldError>{t("gym.misses.notLoaded")}</FieldError>;
  if (!read.data) return <PageSkeleton inPage shape="list" />;
  const days = { days: String(DAYS) };
  if (read.data.items.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("gym.misses.none.person", days)}</p>;
  }
  return (
    <MissRows
      bookings={bookings}
      label={t("gym.misses.person", days)}
      currency={read.data.currency}
      rows={read.data.items.flatMap((item) =>
        item.miss
          ? [
              {
                bookingId: item.bookingId,
                person: item.name ?? "No name",
                title: missKind(item.miss),
                line: missedClass(item),
                miss: item.miss,
              },
            ]
          : [],
      )}
      onChanged={() => void read.refetch?.()}
    />
  );
}
