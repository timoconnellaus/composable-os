// Someone's warnings, suspensions and set fees on their page (stage 180, ADRs 2400 to 2402), for
// staff with people:hold: each a row that opens what happened, what they were told and said, and the
// way to answer or take it back. Drawn from .kim/mockups/gym/running/index.html, screens warning-3
// and warning-6; the sheet has no drawing.
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { named } from "@composable-os/ui/lib/cos-name";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { ErrorState } from "#/components/empty-state";
import { useBusinessZone, useHoldAccess } from "#/components/people/hold-access";
import { holdDay } from "#/lib/format";
import { useOp } from "#/lib/query";
import { FeeSheet } from "./fee-sheet";
import { WarningSheet } from "./warning-sheet";
import { didWords, titleOf } from "./words";

export function PersonWarnings({ personId, name }: { personId: string; name: string }) {
  const zone = useBusinessZone();
  const { pauses } = useHoldAccess();
  const list = useOp("warning.list", { personId });
  const settings = useOp("warning.settings.get", {}, { staleTime: 60_000 });
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  if (list.isPending) return <Skeleton className="h-28" aria-busy="true" />;
  if (list.isError) {
    return (
      <ErrorState
        title="Could not load their warnings"
        error={list.error}
        onRetry={() => void list.refetch()}
      />
    );
  }
  const { items, mayDecide } = list.data;
  const opened = items.find((w) => w.id === open);
  const fees = settings.data?.currency && pauses ? settings.data.fees : [];
  return (
    <Card className="gap-3 py-4" {...named("part", "person-warnings")}>
      <CardHeader className="px-4">
        <CardTitle className="text-sm">Warnings</CardTitle>
        <CardAction className="flex flex-wrap justify-end gap-2">
          {fees.length ? (
            <Button
              size="sm"
              variant="outline"
              className="max-sm:h-11"
              onClick={() => setAdding(true)}
            >
              Add a set fee
            </Button>
          ) : null}
          <Button asChild size="sm" variant="outline" className="max-sm:h-11">
            <Link to="/people/$id/warning" params={{ id: personId }}>
              Give a warning
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="px-4 text-sm">
        {items.length ? (
          <ul className="divide-y" aria-label="Warnings">
            {items.map((warning) => (
              <li key={warning.id}>
                <Button
                  variant="ghost"
                  className="h-auto min-h-11 w-full justify-start gap-3 whitespace-normal px-0 py-2 text-left has-[>svg]:px-0"
                  onClick={() => setOpen(warning.id)}
                >
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="break-words font-medium">{titleOf(warning)}</span>
                    <span className="font-normal text-xs text-muted-foreground">
                      {[
                        didWords(warning, zone),
                        holdDay(warning.givenAt, zone),
                        warning.givenBy?.name,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  {warning.waiting ? <Badge variant="warning">They answered</Badge> : null}
                  <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">None.</p>
        )}
      </CardContent>
      {opened ? (
        <WarningSheet
          key={opened.id}
          warning={opened}
          name={name}
          mayDecide={mayDecide}
          zone={zone}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {adding && settings.data?.currency ? (
        <FeeSheet
          personId={personId}
          name={name}
          fees={fees}
          currency={settings.data.currency}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </Card>
  );
}
