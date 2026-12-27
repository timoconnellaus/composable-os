// The events on sale, and one event's details, for a site's events page (stage 27). Built on the
// web base layer. What is on sale, the prices and the places left are the host's
// (`useEventsOnSale`); this lays them out.
import type { EventOnSale, TicketingHooks } from "@composable-os/pack-ticketing/client";
import { availabilityLabel, eventTime, formatPrice } from "@composable-os/pack-ticketing/client";
import type { ReactNode } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

// An event's times are shown in its own zone, with the zone said when it is not the viewer's.
const when = (event: EventOnSale, at: "startsAt" | "endsAt" = "startsAt") =>
  eventTime(event, { at }) || null;

/** Every event on sale, soonest first, each with a button to open it. */
export function EventList({
  ticketing,
  onOpen,
}: {
  ticketing: Pick<TicketingHooks, "useEventsOnSale">;
  onOpen: (event: EventOnSale) => void;
}) {
  const { data, isPending, error } = ticketing.useEventsOnSale();
  if (isPending) return <PageSkeleton inPage shape="cards" label="events" />;
  if (error) return <FieldError>We could not load the events. Try again in a moment.</FieldError>;
  if (!data?.events.length) return <EmptyState title="Nothing is on sale right now." />;
  return (
    <ul className="grid gap-4">
      {data.events.map((event) => (
        <li key={event.id}>
          <Card>
            <CardHeader>
              <CardTitle>{event.name}</CardTitle>
              <CardDescription>
                {[when(event), event.venue].filter(Boolean).join(" · ")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {availabilityLabel(event.availability) ? (
                <p>{availabilityLabel(event.availability)}</p>
              ) : null}
              <Button onClick={() => onOpen(event)}>Tickets</Button>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}

/**
 * One event's details and its ticket types, with room for the picker below. Prices show in the
 * currency the host gives with them.
 */
export function EventSection({ event, children }: { event: EventOnSale; children?: ReactNode }) {
  return (
    <section aria-labelledby={`event-${event.id}`} className="grid gap-4">
      {event.image ? <img src={event.image} alt="" className="w-full rounded-lg" /> : null}
      <h2 id={`event-${event.id}`} className="text-2xl font-semibold">
        {event.name}
      </h2>
      <p className="text-muted-foreground">
        {[when(event), when(event, "endsAt"), event.venue].filter(Boolean).join(" · ")}
      </p>
      {event.description ? <p className="whitespace-pre-line">{event.description}</p> : null}
      {event.know.length ? (
        <div className="grid gap-1">
          <h3 className="font-medium">Good to know</h3>
          <ul className="list-disc pl-5">
            {event.know.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <ul className="grid gap-2">
        {event.ticketTypes.map((type) => (
          <li key={type.id} className="flex justify-between gap-4">
            <span>{type.name}</span>
            <span>
              {formatPrice(type.price, type.currency)}
              {availabilityLabel(type.availability)
                ? ` · ${availabilityLabel(type.availability)}`
                : ""}
            </span>
          </li>
        ))}
      </ul>
      {children}
    </section>
  );
}
