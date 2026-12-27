// A signed-in customer's tickets, for a site (stage 27). Which tickets are theirs, and what of them
// they may see, is the host's (`useMyTickets` reads through the seam). One still to come can be given
// up here, for what the host says it gives back then (stage 183).
import type { MyTickets as Mine, TicketingHooks } from "@composable-os/pack-ticketing/client";
import { eventTime, ticketStateLabel } from "@composable-os/pack-ticketing/client";
import { t } from "@composable-os/pack-ticketing/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { PullOut } from "./pull-out.tsx";

type Ticket = Mine["items"][number];

export function MyTickets({
  ticketing,
  onShow,
}: {
  ticketing: Pick<TicketingHooks, "useMyTickets"> & Partial<Pick<TicketingHooks, "usePullOut">>;
  /** Opens one ticket with its code (a QR the app draws). */
  onShow?: (ticket: { id: string; code: string | null }) => void;
}) {
  const { data, isPending, error, refetch } = ticketing.useMyTickets();
  const [leaving, setLeaving] = useState<Ticket | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const { usePullOut } = ticketing;
  if (isPending) return <PageSkeleton inPage shape="list" label="your tickets" />;
  if (error) return <FieldError>We could not load your tickets.</FieldError>;
  if (!data?.items.length) return <p>You have no tickets yet.</p>;
  return (
    <div className="grid gap-3">
      {said ? <p role="status">{said}</p> : null}
      <ul className="grid gap-2" aria-label="Your tickets">
        {data.items.map((ticket) => (
          <li
            key={ticket.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3"
          >
            <div className="grid gap-1">
              <strong>{ticket.eventName ?? "Ticket"}</strong>
              <span className="text-muted-foreground text-sm">
                {[
                  ticket.ticketTypeName,
                  ticket.startsAt ? eventTime(ticket) : null,
                  ticketStateLabel(ticket.state),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              {ticket.state === "valid" && ticket.know.length ? (
                <span className="text-sm">{`Good to know: ${ticket.know.join(". ")}.`}</span>
              ) : null}
            </div>
            {ticket.state === "valid" ? (
              <div className="flex flex-wrap gap-2">
                {usePullOut && toCome(ticket) ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="max-md:h-11"
                    aria-label={`${t("event.cantMakeIt")}, ${ticket.eventName ?? "ticket"}`}
                    onClick={() => {
                      setSaid(null);
                      setLeaving(ticket);
                    }}
                  >
                    {t("event.cantMakeIt")}
                  </Button>
                ) : null}
                {onShow ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="max-md:h-11"
                    onClick={() => onShow({ id: ticket.id, code: ticket.code })}
                  >
                    Show code
                  </Button>
                ) : null}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {leaving && usePullOut ? (
        <PullOut
          ticketing={{ usePullOut }}
          places={[
            {
              id: leaving.id,
              kind: "self",
              name: null,
              record: { object: "ticketing.ticket", id: leaving.id },
            },
          ]}
          friend={leaving.friend}
          onClose={() => setLeaving(null)}
          onDone={(words) => {
            setLeaving(null);
            setSaid(words);
            void refetch?.();
          }}
        />
      ) : null}
    </div>
  );
}

const toCome = (ticket: Ticket) =>
  ticket.eventStatus === "on_sale" &&
  ticket.startsAt !== null &&
  Date.parse(ticket.startsAt) > Date.now();
