// What staff are told (stage 153, ADR 2131): who a class's new time puts in two classes at once.
// The host says so; this only draws its words. Orange, as a warning about something that is allowed.
import { formatClock, formatDay, viewerTimeZone } from "@composable-os/client";
import type { Clash } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { TriangleAlertIcon } from "lucide-react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";

/** "Priya Nair is also in Spin, Thu 5:30 pm.": three of them, then how many more. */
function clashLines(clashes: readonly Clash[]): string[] {
  const zone = viewerTimeZone();
  const lines = clashes.slice(0, 3).map((clash) =>
    t("gym.bookings.clash", {
      name: clash.name,
      className: clash.className ?? "another class",
      when: `${formatDay(clash.startsAt, { zone, weekday: "short", year: false })}, ${formatClock(clash.startsAt, zone)}`,
    }),
  );
  const more = clashes.length - lines.length;
  return more > 0 ? [...lines, t("gym.bookings.clashMore", { count: String(more) })] : lines;
}

/** Who is in two classes at once after a change of time: every booking is kept. */
export function TwoAtOnce({
  clashes,
  onClose,
}: {
  clashes: readonly Clash[];
  onClose?: () => void;
}) {
  if (!clashes.length) return null;
  return (
    <Alert variant="warning">
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>{t("gym.bookings.twoAtOnce")}</AlertTitle>
      <AlertDescription className="text-current">
        <ul className="grid gap-0.5">
          {clashLines(clashes).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p>{t("gym.bookings.bothKept")}</p>
      </AlertDescription>
      {onClose && (
        <AlertAction>
          <Button
            type="button"
            variant="outline"
            className="text-foreground max-md:h-11"
            onClick={onClose}
          >
            {t("gym.bookings.close")}
          </Button>
        </AlertAction>
      )}
    </Alert>
  );
}
