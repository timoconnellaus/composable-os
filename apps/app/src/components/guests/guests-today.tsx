// Who members bring today, at the desk (stage 181, ADR 2410): "Tom, guest of Priya", whether they
// have signed, and a line to check their ID while there is no photo of them.
import { guestWhen } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { FieldError } from "@composable-os/ui/components/field";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { BringGuestDialog } from "./bring-dialog.tsx";

export type GuestRow = CoreOutput<"guest.list">["items"][number];

/** What is left before they can come in, in words; null: nothing. */
export function leftToDo(guest: GuestRow): string | null {
  if (guest.state !== "coming") return null;
  if (!guest.signed) return guest.parentSigns ? "A parent signs" : "Needs to sign";
  return null;
}

export function GuestsToday({
  at,
  zone,
  busy,
  onCheckIn,
}: {
  at: { location?: string };
  zone: string | undefined;
  busy: boolean;
  onCheckIn: (personId: string, name: string) => void;
}) {
  const settings = useOp("guest.settings", {});
  const list = useOp("guest.list", at, { refetchInterval: 30_000 });
  const cancel = useOpMutation("guest.cancel", { invalidates: ["guest.", "record."] });
  const [bringing, setBringing] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const items = list.data?.items ?? [];
  // Off, and nobody is coming: the screen is as it was.
  if (!settings.data?.on && !items.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Guests today{items.length ? ` (${items.length})` : ""}</CardTitle>
        {settings.data?.on ? (
          <CardAction>
            <Button variant="outline" className="max-md:h-11" onClick={() => setBringing(true)}>
              Bring a guest
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        {list.isError ? (
          <FieldError>{errorMessage(list.error)}</FieldError>
        ) : !list.data ? (
          <Skeleton className="h-16 w-full" />
        ) : items.length ? (
          <ul className="divide-y" aria-label="Guests today">
            {items.map((guest) => {
              const left = leftToDo(guest);
              const when = guest.allDay
                ? "A visit"
                : `${guest.title ?? "A visit"}, ${guestWhen({ ...guest, timezone: zone ?? "UTC" })}`;
              return (
                <li key={guest.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-48">
                    <Link
                      to="/people/$id"
                      params={{ id: guest.personId }}
                      className="text-sm font-medium wrap-break-word hover:underline"
                    >
                      {guest.name}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {guest.member ? `Guest of ${guest.member.name}. ${when}` : when}
                    </p>
                    {guest.state === "coming" && !guest.photo ? (
                      <p className="text-sm">No photo. Check their ID.</p>
                    ) : null}
                  </div>
                  {left ? (
                    <Badge variant="warning">{left}</Badge>
                  ) : guest.state === "coming" ? (
                    guest.ready ? (
                      <Badge variant="secondary">Ready</Badge>
                    ) : null
                  ) : (
                    <Badge variant="outline">{guest.state === "came" ? "Came" : "Missed"}</Badge>
                  )}
                  {guest.state === "coming" ? (
                    asking === guest.id ? (
                      <div className="flex gap-2">
                        <Button
                          variant="destructive"
                          size="sm"
                          className="max-md:min-h-11"
                          disabled={cancel.isPending}
                          onClick={() =>
                            cancel.mutate(
                              { id: guest.id },
                              {
                                onSuccess: () => {
                                  setAsking(null);
                                  toast.success(`${guest.name}'s visit is cancelled`);
                                },
                                onError: (error) => toast.error(errorMessage(error)),
                              },
                            )
                          }
                        >
                          Cancel the visit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="max-md:min-h-11"
                          onClick={() => setAsking(null)}
                        >
                          Keep it
                        </Button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="max-md:min-h-11"
                          disabled={busy}
                          aria-label={`Check ${guest.name} in`}
                          onClick={() => onCheckIn(guest.personId, guest.name)}
                        >
                          Check in
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="max-md:min-h-11"
                          aria-label={`Cancel ${guest.name}'s visit`}
                          onClick={() => setAsking(guest.id)}
                        >
                          Cancel
                        </Button>
                      </div>
                    )
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nobody is bringing a guest today.</p>
        )}
      </CardContent>
      {bringing ? (
        <BringGuestDialog location={at.location} onClose={() => setBringing(false)} />
      ) : null}
    </Card>
  );
}
