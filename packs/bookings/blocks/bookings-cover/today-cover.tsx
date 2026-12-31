// On Today: coaches who are away while people are booked with them (stage 174), each opening the
// cover screen. Nobody to cover, or somebody who may not read time off, sees nothing.
import type { ScreenLinks } from "@composable-os/client";
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { NeededRows } from "./cover.tsx";

export function TodayCover({
  bookings,
  links,
}: {
  bookings: Pick<BookingsHooks, "useCoverNeeded">;
  links?: ScreenLinks;
}) {
  const staffMembers = bookings.useCoverNeeded().data?.staffMembers ?? [];
  if (!staffMembers.length) return null;
  return (
    <section aria-label={t("gym.cover.title")} className="px-6 pt-4">
      <NeededRows
        staffMembers={staffMembers}
        onOpen={(who) => links?.go(links.screen("cover", who.id))}
      />
    </section>
  );
}
