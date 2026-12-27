// Letting someone off a late cancel or a no-show (stage 164, ADR 2242): a person on the staff
// says why, and the host gives back the fee, the class and the count. It can't be undone, so it
// asks first. The drawings show the button only; the question is this file's.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { letOffSays } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";

export type LetOffHooks = Pick<BookingsHooks, "useLetOff">;

export function LetOffDialog({
  bookings,
  bookingId,
  name,
  onClose,
  onDone,
}: {
  bookings: LetOffHooks;
  bookingId: string;
  name: string;
  onClose: () => void;
  /** It is done, or was sorted already: what to say, and what is shown is to be read again. */
  onDone: (said: string) => void;
}) {
  const letOff = bookings.useLetOff();
  const [reason, setReason] = useState("");
  const [failed, setFailed] = useState(false);
  const title = t("gym.misses.letOffNamed", { name });
  return (
    <Dialog open onOpenChange={(open) => !open && !letOff.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t("gym.misses.letOffSays")}</DialogDescription>
        </DialogHeader>
        <Form
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setFailed(false);
            try {
              const done = await letOff.mutateAsync({ bookingId, reason: reason.trim() });
              onDone(done.result === "let_off" ? letOffSays(name, done) : done.message);
            } catch {
              setFailed(true);
            }
          }}
        >
          <Field need="required" missing={t("gym.misses.reasonMissing")}>
            <FieldLabel>{t("gym.misses.reason")}</FieldLabel>
            <Input
              className="max-md:h-11"
              value={reason}
              maxLength={300}
              autoComplete="off"
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          {failed ? <FieldError>{t("gym.misses.notLetOff")}</FieldError> : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="max-md:h-11"
              disabled={letOff.isPending}
              onClick={onClose}
            >
              {t("gym.classSettings.cancel")}
            </Button>
            <Button type="submit" className="max-md:h-11" disabled={letOff.isPending}>
              {title}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
