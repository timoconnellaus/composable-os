// The late cancels and no-shows of one class, under its list (stage 164): who, what each came to,
// and "Let off". Only for the desk: a coach who may not see them is shown nothing.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { missKind } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { MissRows } from "./miss-rows.tsx";

export type ClassMissHooks = Pick<BookingsHooks, "useClassMisses" | "useLetOff">;

export function ClassMisses({ bookings, classId }: { bookings: ClassMissHooks; classId: string }) {
  const read = bookings.useClassMisses(classId);
  if (!read.data?.items.length) return null;
  return (
    <MissRows
      bookings={bookings}
      label={t("gym.misses.section")}
      currency={read.data.currency}
      rows={read.data.items.flatMap((item) =>
        item.miss
          ? [
              {
                bookingId: item.bookingId,
                person: item.name ?? "No name",
                title: item.name ?? "No name",
                line: missKind(item.miss),
                miss: item.miss,
              },
            ]
          : [],
      )}
      onChanged={() => void read.refetch?.()}
    />
  );
}
