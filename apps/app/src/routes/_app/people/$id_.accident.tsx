// Write down an accident or a near miss (stage 178, ADR 2383): a note about the person, of the kind
// Settings, Waivers and photos names, with who, when and where filled in. Opened from the person or
// from their class (`on`, `record`, `where`), and once it is saved, the way to put them on hold. The
// host writes the note as it does any other (stage 56). It had no drawing: it is the note composer
// on a page of its own, as Put on hold is.
import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { useHoldAccess } from "#/components/people/hold-access";
import { formatDateTime } from "#/lib/format";
import { opensWith, read } from "#/lib/page-reads";
import { useOp, useOpMutation } from "#/lib/query";
import { NoteComposer } from "../../../../../../blocks/web-note-composer/note-composer.tsx";

const text = (value: unknown, max: number) =>
  typeof value === "string" && value ? value.slice(0, max) : undefined;

export const Route = createFileRoute("/_app/people/$id_/accident")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  validateSearch: (
    search: Record<string, unknown>,
  ): { on?: string; record?: string; where?: string } => {
    const on = text(search.on, 80);
    const record = text(search.record, 64);
    const where = text(search.where, 200);
    return { ...(on && record ? { on, record } : {}), ...(where ? { where } : {}) };
  },
  loader: (page) =>
    opensWith(page, [
      read("person.get", { id: page.params.id }),
      read("care.settings", {}),
      read("note.kinds.list", {}),
    ]),
  component: AccidentPage,
});

const TITLE = "Write down an accident";

/** What the composer reads and writes, by this app's own calls. */
const notes = {
  useNoteKinds: () => useOp("note.kinds.list", {}),
  useWriteNote: () => useOpMutation("activity.log"),
};

function AccidentPage() {
  const { id } = Route.useParams();
  const { on, record, where } = Route.useSearch();
  const { holds } = useHoldAccess();
  const person = useOp("person.get", { id });
  const care = useOp("care.settings", {});
  const kinds = useOp("note.kinds.list", {});
  const [saved, setSaved] = useState(false);
  // When the page was opened: right away is the usual time, and it can be changed.
  const [now] = useState(() => new Date().toISOString());
  const name = person.data?.displayName;
  const back = { to: "/people/$id", params: { id }, label: name ?? "Back" } as const;
  if (person.isError) {
    return (
      <PageLayout title={TITLE} back={{ to: "/people", label: "People" }}>
        <ErrorState
          title="Could not load this person"
          error={person.error}
          onRetry={() => void person.refetch()}
        />
      </PageLayout>
    );
  }
  if (!name || care.isPending || kinds.isPending) {
    return (
      <PageLayout title={TITLE} back={back}>
        <Skeleton className="h-64 w-full" />
      </PageLayout>
    );
  }
  if (saved) {
    return (
      <PageLayout title={TITLE} back={back}>
        <div className="grid gap-4">
          <Alert role="status">
            <AlertDescription>{`Saved on ${name}'s page.`}</AlertDescription>
          </Alert>
          <div className="flex flex-wrap gap-2">
            {holds ? (
              <Button asChild className="max-md:h-11">
                <Link to="/people/$id/hold" params={{ id }}>{`Put ${name} on hold`}</Link>
              </Button>
            ) : null}
            <Button asChild variant="outline" className="max-md:h-11">
              <Link to="/people/$id" params={{ id }}>
                Done
              </Link>
            </Button>
          </div>
        </div>
      </PageLayout>
    );
  }
  const kind = kinds.data?.items.find((k) => k.id === care.data?.accidentKind);
  return (
    <PageLayout title={TITLE} back={back}>
      <NoteComposer
        notes={notes}
        about={[{ object: "person", id }, ...(on && record ? [{ object: on, id: record }] : [])]}
        kindKey={kind?.key ?? undefined}
        startsWith={[name, formatDateTime(now), where].filter(Boolean).join(". ")}
        onWritten={() => setSaved(true)}
      />
    </PageLayout>
  );
}
