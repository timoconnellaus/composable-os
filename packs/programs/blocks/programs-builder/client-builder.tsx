// A client's edge of the builder (stage 101, ADR 1350): a program written for one person or to
// reuse. Its sets carry kilograms. What a class's edge has and this one does not: a class type
// under the title, "Same session every day", and the classes brought up to a new version.

import { kindWords, type Layout, lengthWords } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { DropdownMenuItem, DropdownMenuSeparator } from "../ui-dropdown-menu/dropdown-menu.tsx";
import { type GiveHooks, GiveProgram } from "./give-program.tsx";
import {
  type ProgramEdge,
  ProgramPage,
  type ProgramPageHooks,
  type WorkingCopy,
} from "./program-page.tsx";

export type ClientBuilderHooks = ProgramPageHooks & GiveHooks;

export function ClientBuilder({
  programs,
  programId,
  copy,
  backHref,
  onBack,
  onTrash,
}: {
  programs: ClientBuilderHooks;
  programId: string;
  copy: WorkingCopy;
  backHref?: string | undefined;
  onBack?: (() => void) | undefined;
  /** Move the program to Trash, where the person may. */
  onTrash?: (() => void) | undefined;
}) {
  const [giving, setGiving] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const published = (programs.useVersions(programId).data?.items ?? []).some((v) => v.current);
  const edge: ProgramEdge = {
    kind: "client",
    subtitle: `${kindWords("client")} · ${lengthWords(copy.layout as Layout)}`,
    loads: true,
    publish: true,
    menu: (
      <>
        <DropdownMenuItem disabled={!published} onSelect={() => setGiving(true)}>
          {t("gym.programs.give")}
        </DropdownMenuItem>
        {onTrash ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onTrash}>
              {t("gym.programs.moveToTrash")}
            </DropdownMenuItem>
          </>
        ) : null}
      </>
    ),
  };
  return (
    <>
      <ProgramPage
        programs={programs}
        programId={programId}
        copy={copy}
        edge={edge}
        backHref={backHref}
        onBack={onBack}
      />
      <GiveProgram
        programs={programs}
        programId={programId}
        title={copy.title}
        open={giving}
        onOpenChange={setGiving}
        onGiven={setSaid}
      />
      <span className="sr-only" aria-live="polite" data-testid="program-given">
        {said ?? ""}
      </span>
    </>
  );
}
