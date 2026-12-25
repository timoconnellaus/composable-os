// "Stop every Tuesday?", asked of a member on the website and of staff: the ones already booked are
// kept, or cancelled too (stage 166; .kim/mockups/gym/classes/, "cal-stop").
import { keepLabel, weekdayName } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";

export function StopQuestion({
  weekday,
  held,
  busy,
  onStop,
  onClose,
}: {
  weekday: number;
  /** How many are booked, or waited for, already; null when the host has not counted them. */
  held: number | null;
  busy: boolean;
  onStop: (keep: boolean) => void;
  onClose: () => void;
}) {
  const day = weekdayName(weekday);
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("gym.repeat.stopAsk", { day })}</DialogTitle>
          <DialogDescription>{t("gym.repeat.stopLine")}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col items-stretch sm:flex-col">
          {held !== 0 ? (
            <>
              <Button className="max-md:h-11" disabled={busy} onClick={() => onStop(true)}>
                {held === null ? t("gym.repeat.keepAny") : keepLabel(held)}
              </Button>
              <Button
                variant="destructive"
                className="max-md:h-11"
                disabled={busy}
                onClick={() => onStop(false)}
              >
                {t("gym.repeat.stopAll", { count: held ?? 2 })}
              </Button>
            </>
          ) : (
            <Button
              variant="destructive"
              className="max-md:h-11"
              disabled={busy}
              onClick={() => onStop(true)}
            >
              {t("gym.repeat.stop", { day })}
            </Button>
          )}
          <Button variant="outline" className="max-md:h-11" disabled={busy} onClick={onClose}>
            {t("gym.repeat.keepOn")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
