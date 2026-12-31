// Bringing guests, on a person's page (stage 181): who they brought and when, or who brought them,
// kept after they join, and booking a guest in for them. Nothing for somebody with neither.
import { formatDay } from "@composable-os/sdk/display";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { FieldError } from "@composable-os/ui/components/field";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { errorMessage, useOp } from "#/lib/query";
import { BringGuestDialog } from "./bring-dialog.tsx";
import type { GuestRow } from "./guests-today.tsx";

const LINES = 8;
const STATES: Record<GuestRow["state"], string> = {
  coming: "Coming",
  came: "Came",
  missed: "Missed",
  cancelled: "Cancelled",
};

export function PersonGuests({
  personId,
  name,
  zone,
}: {
  personId: string;
  name: string;
  zone: string | undefined;
}) {
  const list = useOp("guest.list", { personId, limit: LINES });
  const options = useOp("guest.options", { memberId: personId });
  const [bringing, setBringing] = useState(false);
  if (list.isError) return <FieldError>{errorMessage(list.error)}</FieldError>;
  const items = list.data?.items ?? [];
  if (!items.length && !options.data?.on) return null;
  return (
    <section className="grid gap-2" aria-label="Guests">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Guests</h3>
        {options.data?.on ? (
          <Button
            variant="outline"
            size="sm"
            className="max-md:min-h-11"
            onClick={() => setBringing(true)}
          >
            Bring a guest
          </Button>
        ) : null}
      </div>
      {items.length ? (
        <ul className="divide-y rounded-md border">
          {items.map((guest) => {
            const theirs = guest.personId === personId;
            const other = theirs ? guest.member : { id: guest.personId, name: guest.name };
            return (
              <li key={guest.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <div className="min-w-0 flex-1 basis-48 text-sm">
                  <p className="font-medium">
                    {theirs ? "Guest of " : "Brought "}
                    {other ? (
                      <Link
                        to="/people/$id"
                        params={{ id: other.id }}
                        className="wrap-break-word hover:underline"
                      >
                        {other.name}
                      </Link>
                    ) : (
                      "somebody deleted"
                    )}
                  </p>
                  <p className="text-muted-foreground">
                    {guest.title ?? "A visit"}, {formatDay(guest.startsAt, zone ? { zone } : {})}
                  </p>
                  {guest.reason ? <p>Let in by staff: {guest.reason}</p> : null}
                </div>
                <Badge variant={guest.state === "missed" ? "warning" : "outline"}>
                  {STATES[guest.state]}
                </Badge>
              </li>
            );
          })}
        </ul>
      ) : null}
      {bringing ? (
        <BringGuestDialog member={{ id: personId, name }} onClose={() => setBringing(false)} />
      ) : null}
    </section>
  );
}
