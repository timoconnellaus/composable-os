// The publish dialog (stage 87, ADR 1090, Part G; `publishing.html`): "Publish N changes?", who
// gets them and when, the list with Undo on each, what the checks said, and what happens to live
// data. Publish replays the list on live as the person publishing; a change that fails there stops
// it, and the dialog says which and why while the rest stays in the draft.
import type { CoreOutput } from "@composable-os/core";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon, LoaderCircleIcon } from "lucide-react";
import { useState } from "react";
import { callOp } from "#/lib/operations";
import { errorMessage, invalidateOps } from "#/lib/query";
import { type BuildDraft, ChangeRow, ChecksLine, useUndo } from "./build-changes.tsx";

type Published = CoreOutput<"build.publish">;

/** What publishing does to live data, worked out from the dry run (Part G). */
function liveDataLine(draft: BuildDraft): string {
  const touched = draft.changes.reduce((n, c) => n + c.touches, 0);
  const settings = draft.changes.filter((c) => c.label === "Setting").length;
  const parts = [
    touched
      ? `${touched} ${touched === 1 ? "thing changes" : "things change"} in your live data, as listed`
      : "Nothing in your live data changes but what is listed",
    settings ? `${settings} ${settings === 1 ? "setting is" : "settings are"} set` : null,
  ].filter(Boolean);
  const samples = draft.draft?.copy?.samples ?? 0;
  // Made-up rows exist only in the preview (stage 87 step 2, Part D).
  const staying = samples
    ? ` The ${samples} made-up ${samples === 1 ? "row stays" : "rows stay"} in the preview.`
    : "";
  return `${parts.join("; ")}. Data people wrote stays as it is.${staying}`;
}

/** New records, fields added and fields hidden, from the draft's extension changes. */
function shapeLines(draft: BuildDraft): string[] {
  return [...new Set(draft.changes.flatMap((c) => c.live))];
}

export function PublishDialog({
  open,
  onOpenChange,
  draft,
  business,
  onPublished,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft: BuildDraft;
  business: string;
  onPublished: (published: Published) => void;
}) {
  const client = useQueryClient();
  const { undo, dialog } = useUndo();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = draft.changes.length;
  const shape = shapeLines(draft);
  const goingBack = draft.draft?.goingBackTo ?? null;
  const publish = async () => {
    const through = draft.changes.at(-1)?.seq;
    if (!through) return;
    setBusy(true);
    setError(null);
    try {
      const published = await callOp("build.publish", { through });
      await invalidateOps(client, "build.");
      if (published.failed) {
        setError(
          `${published.published} published. "${published.failed.words}" failed on your live data: ${published.failed.message} It and the changes after it stay in the draft.`,
        );
      } else {
        onOpenChange(false);
      }
      onPublished(published);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" data-testid="publish-dialog">
        <DialogHeader>
          <DialogTitle>
            {goingBack !== null
              ? count === 1
                ? "Going back undoes this change"
                : `Going back undoes these ${count} changes`
              : `Publish ${count} ${count === 1 ? "change" : "changes"}?`}
          </DialogTitle>
          <DialogDescription>
            Everyone at {business} gets {count === 1 ? "it" : "these"} the next time they open a
            page. You can go back to the version before from History.
          </DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[45vh] flex-col gap-2 overflow-y-auto">
          {draft.changes.map((change) => (
            <ChangeRow key={change.id} change={change} onUndo={(c) => void undo(c)} />
          ))}
        </div>
        <ChecksLine draft={draft} />
        <Alert variant="warning">
          <AlertTitle>What happens to your live data</AlertTitle>
          <AlertDescription>
            {liveDataLine(draft)}
            {shape.length ? (
              // What an extension change does to live data's shape (stage 87 step 3).
              <ul className="mt-1 list-disc pl-4" data-testid="publish-live-shape">
                {shape.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : null}
          </AlertDescription>
        </Alert>
        {error ? (
          <Alert variant="destructive" data-testid="publish-error">
            <CircleAlertIcon />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Keep building
          </Button>
          <Button
            onClick={() => void publish()}
            disabled={!draft.canPublish || busy}
            data-testid="publish-confirm"
          >
            {busy ? <LoaderCircleIcon className="animate-spin" aria-hidden /> : null}
            Publish
          </Button>
        </DialogFooter>
        {dialog}
      </DialogContent>
    </Dialog>
  );
}
