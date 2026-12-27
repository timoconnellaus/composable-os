// On hold, at the top of a person's page (stage 146, ADR 2060): until when, for everyone who opens
// the page, and why, the private note and the way to end it only for someone with people:hold.
// Drawn from .kim/mockups/gym/on-hold/person-on-hold.html (warning 6 of the gym's drawings).
//
// It is a warning that can be ended, so it is orange (the hours warning's rule), and it says "on
// hold", never blocked. Money owed also stops bookings and has nothing here to end: it is over
// once it is paid.
import type { CoreOutput } from "@composable-os/core";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@composable-os/ui/components/alert";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { named } from "@composable-os/ui/lib/cos-name";
import { CirclePauseIcon } from "lucide-react";
import { toast } from "sonner";
import { WarningBanner } from "#/components/warnings/warning-banner";
import { formatDate, holdDay } from "#/lib/format";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { useBusinessZone, useHoldAccess } from "./hold-access.tsx";

type Hold = CoreOutput<"person.hold.list">["items"][number];

/** What a hold covers and until when: "On hold until Tue 16 Feb". */
export function holdTitle(
  hold: { covers: Hold["covers"]; until: string | null },
  zone: string | undefined,
): string {
  const start = hold.covers === "door" ? "Can't come in" : "On hold";
  const only = hold.covers === "bookings" ? " for bookings" : "";
  return hold.until
    ? `${start}${only} until ${holdDay(hold.until, zone)}, then it ends by itself`
    : `${start}${only} until you end it`;
}

/** The holds on a person, or nothing. */
export function PersonHoldBanner({ personId, name }: { personId: string; name: string }) {
  const { holds } = useHoldAccess();
  return holds ? (
    <HoldsWithWhy personId={personId} name={name} />
  ) : (
    <HeldUntil personId={personId} />
  );
}

/** For staff who may not see why. */
function HeldUntil({ personId }: { personId: string }) {
  const may = useOp("person.may", { personIds: [personId] });
  const zone = useBusinessZone();
  const answer = may.data?.items[0];
  if (!answer || (answer.book && answer.comeIn)) return null;
  const until = answer.book ? answer.comeInFrom : answer.bookFrom;
  return <PersonOnHoldLine book={answer.book} until={until} zone={zone} />;
}

/** Until when and nothing more: for staff who may not see why, and a coach. */
export function PersonOnHoldLine({
  book,
  until,
  zone,
}: {
  /** They may still book: only the door is closed to them. */
  book: boolean;
  until: string | null;
  zone: string | undefined;
}) {
  const start = book ? "Can't come in" : "On hold";
  return (
    <Alert variant="warning" role="status" {...named("part", "person-on-hold")}>
      <CirclePauseIcon aria-hidden />
      <AlertTitle className="line-clamp-none">
        {until ? `${start} until ${holdDay(until, zone)}` : `${start} for now`}
      </AlertTitle>
    </Alert>
  );
}

function HoldsWithWhy({ personId, name }: { personId: string; name: string }) {
  const list = useOp("person.hold.list", { personId, ended: false });
  const zone = useBusinessZone();
  const end = useOpMutation("person.hold.end");
  if (!list.data) return null;
  const live = list.data.items.filter((hold) => hold.live);
  const { may } = list.data;
  // Stopped, and by no hold somebody set: a reason the host works out (money owed).
  const workedOut = !may.book && !live.some((hold) => hold.covers !== "door");
  if (!live.length && !workedOut) return null;

  async function onEnd(hold: Hold) {
    try {
      await end.mutateAsync({ id: hold.id });
      toast.success(live.length > 1 || workedOut ? "Ended" : `Ended. ${name} can book again.`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <div className="grid gap-2" {...named("part", "person-holds")}>
      {live.map((hold) =>
        hold.kind === "suspended" ? (
          <WarningBanner key={hold.id} personId={personId} name={name} until={hold.until} />
        ) : (
          <Alert key={hold.id} variant="warning" role="status">
            <CirclePauseIcon aria-hidden />
            <AlertTitle className="line-clamp-none">{holdTitle(hold, zone)}</AlertTitle>
            <AlertDescription className="text-warning-foreground">
              {hold.words ? <p>{`${name} reads: ${hold.words}`}</p> : null}
              {hold.note ? (
                <p {...named("part", "hold-note")}>{`Private note: ${hold.note}`}</p>
              ) : null}
              <p className="text-xs">
                {[
                  hold.setBy?.name ? `Set by ${hold.setBy.name}` : "Set",
                  formatDate(hold.setAt),
                ].join(" on ")}
              </p>
            </AlertDescription>
            <AlertAction>
              <Button
                size="sm"
                variant="outline"
                className="max-md:h-11"
                disabled={end.isPending}
                onClick={() => void onEnd(hold)}
              >
                End it now
              </Button>
            </AlertAction>
          </Alert>
        ),
      )}
      {workedOut ? (
        <Alert variant="warning" role="status">
          <CirclePauseIcon aria-hidden />
          <AlertTitle className="line-clamp-none">Bookings are on hold</AlertTitle>
          <AlertDescription className="text-warning-foreground">
            <p>{`${name} reads: ${may.message}`}</p>
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}

/** Beside a name on a list. Never why. */
export function OnHoldBadge() {
  return <Badge variant="warning">On hold</Badge>;
}
