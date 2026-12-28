// A ticket opened from the member's Calendar tab (stages 142 and 183): the event's own page, with
// everybody they booked, "Add to phone calendar" and "Can't make it". The app gives it to the
// calendar:
//
//   calendarTab({ …, openers: { ...eventOpener({ ticketing, pay, agreements }) } })
import type { TicketingHooks } from "@composable-os/pack-ticketing/client";
import { t } from "@composable-os/pack-ticketing/messages";
import { useEffect } from "react";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import {
  type EntryOpeners,
  type OpenedEntry,
  useAddToPhone,
} from "../native-calendar/calendar-screen.tsx";
import { EventPage, type EventPageProps } from "./event-page.tsx";

type OpenerProps = Omit<EventPageProps, "ticketing"> & {
  ticketing: EventPageProps["ticketing"] & Pick<TicketingHooks, "useMyTickets">;
};

/** The calendar's page for a ticket, by the object it is a record of. */
export const eventOpener = (props: OpenerProps): EntryOpeners => ({
  "ticketing.ticket": (opened) => <TicketEntry {...props} opened={opened} />,
});

function TicketEntry({ opened, ...props }: OpenerProps & { opened: OpenedEntry }) {
  const { ticketing } = props;
  const mine = ticketing.useMyTickets({ id: opened.id, limit: 1 });
  const ticket = mine.data?.items[0];
  const sales = ticketing.useEventsOnSale({ event: ticket?.event ?? "none" });
  const phone = useAddToPhone(opened.entry, opened.addToPhone);
  const missing = Boolean(mine.data) && !ticket?.event;
  const { onBack } = opened;
  // Not theirs, or no longer there: the calendar, which has what there is.
  useEffect(() => {
    if (missing) onBack();
  }, [missing, onBack]);
  if (missing) return null;
  if (!ticket?.event || sales.isPending) {
    return (
      <Screen>
        <BackHeader back={opened.back} onBack={onBack} title={opened.entry?.title ?? ""} />
        {mine.error ? (
          <>
            <Text tone="muted">{t("event.notLoaded")}</Text>
            <Button quiet label={t("event.tryAgain")} onPress={() => void mine.refetch?.()} />
          </>
        ) : (
          <PageSkeleton shape="record" label={opened.entry?.title ?? t("event.who")} />
        )}
      </Screen>
    );
  }
  const sale = sales.data?.events[0] ?? null;
  return (
    <EventPage
      {...props}
      back={opened.back}
      onBack={onBack}
      facts={
        sale ?? {
          id: ticket.event,
          name: ticket.eventName,
          startsAt: ticket.startsAt,
          endsAt: ticket.endsAt,
          timeZone: ticket.timeZone,
          venue: ticket.venue,
          image: ticket.image,
          know: ticket.know,
          friend: ticket.friend,
        }
      }
      sale={sale}
      toPhone={phone.rows[0] ?? null}
      onChanged={opened.refresh}
    />
  );
}
