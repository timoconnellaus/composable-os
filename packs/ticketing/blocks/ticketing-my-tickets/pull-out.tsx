// Giving places up on a site (stage 183, ADR 2434): who can't come, what the host says it gives back
// now, and the press that does it. The host holds the press to what was shown.
import type { PullingOut, TicketingHooks } from "@composable-os/pack-ticketing/client";
import { comingName, usePullingOut } from "@composable-os/pack-ticketing/client";
import { t } from "@composable-os/pack-ticketing/messages";
import { useEffect, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Skeleton } from "../ui-skeleton/skeleton.tsx";

/** The question, open while it is drawn. */
export function PullOut({
  ticketing,
  places,
  friend,
  onClose,
  onDone,
}: {
  ticketing: Pick<TicketingHooks, "usePullOut">;
  /** The places they booked that still stand. */
  places: readonly PullingOut[];
  /** A place can go to a friend instead. */
  friend: boolean;
  onClose: () => void;
  /** Some or all were given up, in words. `all`: nobody is left. */
  onDone: (words: string, all: boolean) => void;
}) {
  const id = useId();
  const out = usePullingOut({ useState }, ticketing, places, onDone);
  // biome-ignore lint/correctness/useExhaustiveDependencies: asked once, as it opens.
  useEffect(() => out.begin(), []);
  const several = places.length > 1;
  return (
    <Dialog open onOpenChange={(open) => !open && !out.busy && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t(several ? "event.pullOutTitle" : "event.cantMakeIt")}</DialogTitle>
          <DialogDescription aria-live="polite" className="text-foreground">
            {out.words}
          </DialogDescription>
          {out.words ? null : (
            <Skeleton role="status" aria-label={t("event.cantMakeIt")} className="h-5 w-3/4" />
          )}
        </DialogHeader>
        {several && out.places ? (
          <ul>
            {out.places.map((place) => (
              <li key={place.id}>
                <Field orientation="horizontal" className="min-h-11">
                  <Checkbox
                    id={`${id}-${place.id}`}
                    size="touch"
                    checked={out.leaves(place.id)}
                    disabled={out.busy}
                    onCheckedChange={(on) => out.setLeaves(place.id, on === true)}
                  />
                  <FieldLabel htmlFor={`${id}-${place.id}`} className="font-normal">
                    {comingName(place)}
                  </FieldLabel>
                </Field>
              </li>
            ))}
          </ul>
        ) : null}
        {friend ? <p className="text-sm text-muted-foreground">{t("event.friend")}</p> : null}
        {out.problem ? <FieldError>{out.problem}</FieldError> : null}
        <DialogFooter className="flex-col items-stretch sm:flex-col">
          {out.may ? (
            <Button
              variant="destructive"
              className="max-md:h-11"
              disabled={out.busy}
              onClick={() => void out.go()}
            >
              {t("event.pullOut")}
            </Button>
          ) : null}
          <Button variant="outline" className="max-md:h-11" disabled={out.busy} onClick={onClose}>
            {t(several ? "event.keepAll" : "event.keep")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
