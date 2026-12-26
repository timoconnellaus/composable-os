// Suspended, or a membership the business ended, at the top of a person's page (stage 180, ADR
// 2400), where a hold stands: until when, and the way to end it. Drawn from
// .kim/mockups/gym/running/index.html, screen warning-6.
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { CirclePauseIcon } from "lucide-react";
import { toast } from "sonner";
import { useBusinessZone } from "#/components/people/hold-access";
import { holdDay } from "#/lib/format";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { mayWords, type Warning } from "./words";

/** What ending or taking back a suspension, or letting someone back, changes on their page. */
export const CHANGES = ["person.", "record.", "extension.", "subscription.", "owing."];

/** What to say when a plan's payments are not yet as they should be after a suspension is over. */
export function sayUnpaid(payments: readonly { title: string; ok: boolean; why: string | null }[]) {
  for (const step of payments) {
    if (!step.ok) {
      toast.error(
        `Payments for ${step.title} haven't changed yet: ${step.why ?? "look again soon"}`,
      );
    }
  }
}

export function WarningBanner({
  personId,
  name,
  until,
}: {
  personId: string;
  name: string;
  until: string | null;
}) {
  const zone = useBusinessZone();
  const list = useOp("warning.list", { personId });
  const end = useOpMutation("warning.end", { invalidates: CHANGES });
  const letBack = useOpMutation("warning.letBack", { invalidates: CHANGES });
  const live = list.data?.items.find((w) => w.live && w.until === until);
  const ended = live?.does === "end";

  async function onEnd(warning: Warning) {
    try {
      if (ended) {
        const may = await letBack.mutateAsync({ id: warning.id });
        toast.success(may.book ? `${name} can join again` : `Done. ${mayWords(name, may)}`);
        return;
      }
      const done = await end.mutateAsync({ id: warning.id });
      sayUnpaid(done.payments);
      toast.success(`Ended. ${mayWords(name, done)}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  const title = ended
    ? "Membership ended"
    : until
      ? `Suspended until ${holdDay(until, zone)}, then everything comes back by itself`
      : "Suspended until you end it";
  return (
    <Alert variant="warning" role="status">
      <CirclePauseIcon aria-hidden />
      <AlertTitle className="line-clamp-none">{title}</AlertTitle>
      {live?.about ? (
        <AlertDescription className="text-warning-foreground">
          <p>{live.about}</p>
        </AlertDescription>
      ) : null}
      {live && list.data?.mayDecide ? (
        <AlertAction>
          <Button
            size="sm"
            variant="outline"
            className="max-md:h-11"
            disabled={end.isPending || letBack.isPending}
            onClick={() => void onEnd(live)}
          >
            {ended ? "Let them join again" : "End it now"}
          </Button>
        </AlertAction>
      ) : null}
    </Alert>
  );
}
