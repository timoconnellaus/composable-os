// The times kept every week (stage 174, ADR 2341), each with what was left out and why and a Stop
// that asks first: a member's own on the website, a coach's own, and a person's on their page. No
// drawing has the list; it follows the rows and the question beside it.
import { type WeeklyTime, weeklyLabel, weeklyNotes } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";

export function WeeklyTimes({
  times,
  lineOf,
  busy,
  onStop,
}: {
  times: readonly WeeklyTime[];
  /** What it is, and with or for whom. */
  lineOf: (time: WeeklyTime) => string;
  busy: boolean;
  onStop: (weeklyId: string) => Promise<unknown>;
}) {
  const id = useId();
  const [stopping, setStopping] = useState<WeeklyTime | null>(null);
  if (!times.length) return null;
  return (
    <div className="grid gap-2">
      <h3 id={id} className="font-medium text-sm">
        {t("gym.weeklyTime.title")}
      </h3>
      <ul aria-labelledby={id} className="divide-y rounded-md border bg-card">
        {times.map((w) => (
          <li key={w.id} className="flex items-center gap-x-4 px-4 py-2">
            <div className="grid min-w-0 flex-1 text-sm">
              <span className="font-medium">{weeklyLabel(w)}</span>
              {[lineOf(w), ...weeklyNotes(w)].filter(Boolean).map((line) => (
                <span key={line} className="text-muted-foreground">
                  {line}
                </span>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              size="touch"
              aria-label={t("gym.weeklyTime.stopNamed", {
                what: `${weeklyLabel(w)}, ${lineOf(w)}`,
              })}
              disabled={busy}
              onClick={() => setStopping(w)}
            >
              {t("gym.weeklyTime.stop")}
            </Button>
          </li>
        ))}
      </ul>
      <Dialog
        open={Boolean(stopping)}
        onOpenChange={(open) => {
          if (!open && !busy) setStopping(null);
        }}
      >
        {stopping ? (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {t("gym.weeklyTime.stopAsk", { what: weeklyLabel(stopping) })}
              </DialogTitle>
              <DialogDescription>{t("gym.weeklyTime.stopLine")}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="touch"
                disabled={busy}
                onClick={() => setStopping(null)}
              >
                {t("gym.oneToOne.keepIt")}
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="touch"
                disabled={busy}
                onClick={async () => {
                  await onStop(stopping.id);
                  setStopping(null);
                }}
              >
                {t("gym.weeklyTime.stopIt")}
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
