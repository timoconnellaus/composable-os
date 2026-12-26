// The coaches of a business on its website: everyone with a page, and each one's page. A page the
// site links to and a section of My account. A site that gives each coach an address of their own
// puts `CoachPageView` there, and gives the timetable `coachHref` so a class's coach links to it.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { CouldNotLoad, Loading } from "../bookings-one-to-one-parts/parts.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { ItemButton, ItemContent, ItemTitle } from "../ui-item/item.tsx";
import { type CoachPageProps, CoachPageView, Face } from "./coach-page.tsx";

export function CoachList({
  bookings,
  agreements,
  mediaUrl,
}: CoachPageProps & { bookings: Pick<BookingsHooks, "useCoachList"> }) {
  const read = bookings.useCoachList();
  const [opened, setOpened] = useState<string | null>(null);
  if (opened) {
    return (
      <CoachPageView
        key={opened}
        bookings={bookings}
        agreements={agreements}
        mediaUrl={mediaUrl}
        id={opened}
        back={t("gym.coachPage.title")}
        onBack={() => setOpened(null)}
      />
    );
  }
  const coaches = read.data?.coaches ?? [];
  return (
    <section className="grid max-w-xl gap-6" aria-label={t("gym.coachPage.title")}>
      {read.error ? (
        <CouldNotLoad onAgain={() => void read.refetch?.()} />
      ) : !read.data ? (
        <Loading />
      ) : coaches.length ? (
        <ul className="grid gap-2">
          {coaches.map((coach) => (
            <li key={coach.id}>
              <ItemButton className="flex-nowrap" onClick={() => setOpened(coach.id)}>
                <Face name={coach.name} photo={coach.photo} className="size-11" />
                <ItemContent>
                  <ItemTitle>{coach.name}</ItemTitle>
                </ItemContent>
                <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </ItemButton>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={t("gym.coachPage.none")} description={t("gym.coachPage.noneLine")} />
      )}
    </section>
  );
}
