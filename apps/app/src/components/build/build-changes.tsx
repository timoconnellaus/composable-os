// The draft's list of changes (stage 87, ADR 1090, Part A): each in plain words with its kind,
// who asked for it and when, and Undo, which first says which later changes use it ("Undo this and
// the 2 changes that use it?"). Under the list, what the checks said; at the foot, Discard.
import { formatDayTime } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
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
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@composable-os/ui/components/item";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon, CircleCheckIcon, ListChecksIcon } from "lucide-react";
import { useState } from "react";
import { callOp } from "#/lib/operations";
import { errorMessage, invalidateOps } from "#/lib/query";

export type BuildDraft = CoreOutput<"build.draft">;
export type BuildChange = BuildDraft["changes"][number];

/** The checks' line, as the list and the publish dialog say it. */
export function ChecksLine({ draft }: { draft: BuildDraft }) {
  const checks = draft.draft?.checks;
  const last = draft.changes.at(-1)?.seq ?? 0;
  if (!checks || checks.seq !== last) {
    return (
      <Alert>
        <AlertDescription>The checks have not run over this list yet.</AlertDescription>
      </Alert>
    );
  }
  if (checks.state === "failed") {
    return (
      <Alert variant="destructive" data-testid="build-checks">
        <CircleAlertIcon />
        <AlertTitle className="line-clamp-none">
          The checks failed. Fix these in the chat, or undo them:
        </AlertTitle>
        <AlertDescription>
          <ul className="list-disc pl-4">
            {checks.issues.map((issue) => (
              <li key={`${issue.change}-${issue.message}`}>
                {issue.words ? `${issue.words}: ` : ""}
                {issue.message}
              </li>
            ))}
          </ul>
        </AlertDescription>
      </Alert>
    );
  }
  const words = passedWords(
    checks,
    draft.changes.some((c) => c.kind === "extension"),
  );
  return (
    <Alert data-testid="build-checks">
      <CircleCheckIcon />
      <AlertTitle className="line-clamp-none">{words.title}</AlertTitle>
      {words.note ? <AlertDescription>{words.note}</AlertDescription> : null}
    </Alert>
  );
}

type Checks = NonNullable<NonNullable<BuildDraft["draft"]>["checks"]>;

/**
 * What a passed check says (ADR 1090 Part G, stage 87 step 4): with an extension in the draft, the
 * three checks by name (the extension check, its tests, the screen rules); when the checks sandbox
 * did not run (a deployment without one), that the tests and the screen rules did not run, and why.
 */
export function passedWords(
  checks: Checks,
  hasExtension: boolean,
): { title: string; note: string | null } {
  if (!hasExtension) {
    return { title: "Checks passed: each change was tried against your data.", note: null };
  }
  const { tests, screens, reason } = checks.sandbox;
  if (tests === "passed" && screens === "passed") {
    return {
      title: "Checks passed: the extension check, its tests, and the screen rules.",
      note: "Each change was also tried against your data.",
    };
  }
  return {
    title:
      "Checks passed: each change was tried against your data, and the extension check passed.",
    note: `The extension tests and the screen rules did not run${reason ? `: ${reason}` : "."}`,
  };
}

export function ChangeRow({
  change,
  onUndo,
}: {
  change: BuildChange;
  onUndo?: ((change: BuildChange) => void) | undefined;
}) {
  return (
    <Item variant="outline" size="sm" data-testid="build-change" data-state={change.state}>
      <ItemContent>
        <ItemTitle>
          <Badge variant="secondary">{change.label}</Badge>
          <span>{change.words}</span>
        </ItemTitle>
        <ItemDescription>
          {change.askedByName ?? "Someone"} asked · {formatDayTime(change.madeAt)}
        </ItemDescription>
        {change.state === "failed" && change.error ? (
          <Alert variant="destructive" className="mt-1">
            <CircleAlertIcon />
            <AlertDescription>{change.error}</AlertDescription>
          </Alert>
        ) : null}
      </ItemContent>
      {onUndo ? (
        <ItemActions>
          <Button variant="ghost" size="sm" onClick={() => onUndo(change)}>
            Undo
          </Button>
        </ItemActions>
      ) : null}
    </Item>
  );
}

/** Undo with its confirmation, for the list and the publish dialog. */
export function useUndo() {
  const client = useQueryClient();
  const [asking, setAsking] = useState<{ change: string; words: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const undo = async (change: BuildChange, confirm = false) => {
    setError(null);
    try {
      const answer = await callOp("build.undo", { change: change.id, confirm });
      if (answer.needsConfirm.length) {
        setAsking({ change: change.id, words: answer.needsConfirm.map((c) => c.words) });
        return;
      }
      setAsking(null);
      await invalidateOps(client, "build.");
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };
  const dialog = (
    <AlertDialog open={asking !== null} onOpenChange={(open) => !open && setAsking(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Undo this and the {(asking?.words.length ?? 1) - 1}{" "}
            {(asking?.words.length ?? 1) - 1 === 1 ? "change" : "changes"} that use it?
          </AlertDialogTitle>
          <AlertDialogDescription>
            These come out of the draft together. Nothing live changes.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="list-disc pl-5 text-sm">
          {asking?.words.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep them</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => asking && void undo({ id: asking.change } as BuildChange, true)}
          >
            Undo {asking?.words.length ?? 0} changes
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  return { undo, dialog, error };
}

export function BuildChanges({ draft }: { draft: BuildDraft | undefined }) {
  const client = useQueryClient();
  const { undo, dialog, error } = useUndo();
  const [discarding, setDiscarding] = useState(false);
  if (!draft) return null;
  if (!draft.changes.length) {
    return (
      <EmptyState
        icon={ListChecksIcon}
        title="No changes yet"
        description="What the builder changes for you is listed here, in plain words, until someone publishes it."
      />
    );
  }
  const discard = async () => {
    await callOp("build.discard", {});
    await invalidateOps(client, "build.");
  };
  return (
    <div className="flex flex-col gap-3" data-testid="build-changes">
      {draft.draft?.goingBackTo !== null && draft.draft?.goingBackTo !== undefined ? (
        <Alert variant="warning">
          <AlertDescription>
            Going back to version {draft.draft.goingBackTo}: publishing undoes these changes.
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-2">
        {draft.changes.map((change) => (
          <ChangeRow key={change.id} change={change} onUndo={(c) => void undo(c)} />
        ))}
      </div>
      {error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <ChecksLine draft={draft} />
      <div>
        <Button variant="ghost" size="sm" onClick={() => setDiscarding(true)}>
          Discard the draft
        </Button>
      </div>
      {dialog}
      <AlertDialog open={discarding} onOpenChange={setDiscarding}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard {draft.changes.length} changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Every change in the draft is thrown away and nothing reaches your live data. The chat
              stays.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep building</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void discard()}>
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
