// What staff are told and may go past (stage 153, ADR 2131): the rules a booking passes, with
// "Book anyway" and why, and who a class's new time puts in two classes at once. The host says
// both; these only draw its words. Orange, as a warning about something that is allowed.
import { formatClock, formatDay, viewerTimeZone } from "@composable-os/client";
import type { Clash, RulePassed } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { TriangleAlertIcon } from "lucide-react";
import { useId, useState } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";

/** The rules a booking passes, and going on past them. */
export function BookAnyway({
  rules,
  action = t("gym.bookings.bookAnyway"),
  busy,
  onAnyway,
  onBack,
}: {
  rules: readonly RulePassed[];
  /** What going on is called: "Move anyway" for a move. */
  action?: string;
  busy?: boolean;
  onAnyway: (reason: string | undefined) => void;
  onBack?: () => void;
}) {
  const [reason, setReason] = useState("");
  const id = useId();
  return (
    <Alert variant="warning">
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>{t("gym.bookings.pastRules")}</AlertTitle>
      <AlertDescription className="text-current">
        <ul className="grid gap-0.5">
          {rules.map((rule) => (
            <li key={rule.code}>{rule.message}</li>
          ))}
        </ul>
        <Field need="optional" className="mt-2 w-full gap-1.5 text-foreground">
          <FieldLabel htmlFor={id}>{t("gym.bookings.reason")}</FieldLabel>
          <Input
            id={id}
            value={reason}
            maxLength={500}
            className="bg-background max-md:h-11"
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
      </AlertDescription>
      <AlertAction>
        <Button
          type="button"
          className="max-md:h-11"
          disabled={busy}
          onClick={() => onAnyway(reason.trim() || undefined)}
        >
          {action}
        </Button>
        {onBack && (
          <Button
            type="button"
            variant="outline"
            className="text-foreground max-md:h-11"
            onClick={onBack}
          >
            {t("gym.bookings.back")}
          </Button>
        )}
      </AlertAction>
    </Alert>
  );
}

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
