// History (stage 87, ADR 1090, Part G): the published versions, newest first, with who published
// each, when, and its changes. Going back to a version makes a draft of the reverses of every
// change published after it, which the person then sees in the publish dialog and publishes. It
// needs an empty draft, so with changes waiting it asks to discard them first.
import { formatDayTime } from "@composable-os/client";
import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@composable-os/ui/components/alert-dialog";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon, HistoryIcon } from "lucide-react";
import { useState } from "react";
import { callOp } from "#/lib/operations";
import { errorMessage, invalidateOps, useOp } from "#/lib/query";

export function HistorySheet({
  open,
  onOpenChange,
  draftChanges,
  onDrafted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** How many changes wait in the draft: going back throws them away first. */
  draftChanges: number;
  /** A going-back draft was made: the page opens the publish dialog on it. */
  onDrafted: () => void;
}) {
  const client = useQueryClient();
  // Read while the sheet is closed too, so Publish and going back (which invalidate `build.*`)
  // refresh it before the sheet is next opened, never showing the list from before.
  const history = useOp("build.history", { limit: 50 });
  const [asking, setAsking] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const versions = history.data?.versions ?? [];

  const goBack = async (version: number, discard: boolean) => {
    setError(null);
    try {
      await callOp("build.goBack", { version, discard });
      setAsking(null);
      await invalidateOps(client, "build.");
      onOpenChange(false);
      onDrafted();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };
  const ask = (version: number) =>
    draftChanges ? setAsking(version) : void goBack(version, false);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md" data-testid="build-history">
        <SheetHeader>
          <SheetTitle>History</SheetTitle>
          <SheetDescription>
            Every version you published. Going back puts the setup as it was, in a draft you see
            before you publish it. Data people wrote since stays.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-6">
          {error ? (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          {history.isPending ? (
            <div className="flex flex-col gap-4" data-testid="build-history-loading">
              <span className="sr-only" role="status">
                Loading the versions
              </span>
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : null}
          {history.isError ? (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>{errorMessage(history.error)}</AlertDescription>
            </Alert>
          ) : null}
          {history.isSuccess && !versions.length ? (
            <EmptyState
              icon={HistoryIcon}
              title="Nothing published yet"
              description="Each time someone presses Publish, the version is kept here."
            />
          ) : null}
          {versions.map((version, index) => (
            <section
              key={version.number}
              className="flex flex-col gap-2 rounded-lg border p-3"
              data-testid="build-version"
            >
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h3 className="font-medium">Version {version.number}</h3>
                <span className="text-sm text-muted-foreground">
                  {version.publishedByName ?? "Someone"} · {formatDayTime(version.publishedAt)}
                </span>
                {version.wentBackTo !== null ? (
                  <Badge variant="outline">Went back to version {version.wentBackTo}</Badge>
                ) : null}
              </div>
              <ul className="list-disc pl-5 text-sm">
                {version.changes.map((c) => (
                  <li key={c.id}>{c.words}</li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                {index > 0 ? (
                  <Button variant="outline" size="sm" onClick={() => ask(version.number)}>
                    Go back to version {version.number}
                  </Button>
                ) : null}
                {index === versions.length - 1 ? (
                  <Button variant="outline" size="sm" onClick={() => ask(version.number - 1)}>
                    {version.number === 1
                      ? "Go back to before version 1"
                      : `Go back to version ${version.number - 1}`}
                  </Button>
                ) : null}
              </div>
            </section>
          ))}
        </div>
        <AlertDialog open={asking !== null} onOpenChange={(o) => !o && setAsking(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Discard the {draftChanges} changes in the draft?</AlertDialogTitle>
              <AlertDialogDescription>
                Going back starts a new draft. The changes waiting now are thrown away; nothing live
                changes until you publish.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep them</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => asking !== null && void goBack(asking, true)}
              >
                Discard and go back
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}
