// A client's edge of the builder (stage 101, ADR 1360): a program written for one person, a small
// group, or to reuse. Its sets carry kilograms. What a class's edge has and this one does not: a
// class type under the title, "Same session every day", and the classes brought up to a new
// version.
//
// A program that is a client's own (it names its client) has no Publish: each save reaches their
// sessions that are not done (`x.programs.clientRefresh`). Its sessions are named by the client's
// training days, and beside each exercise is what the person did. A program with no client is one
// to reuse: published, then given to a person.

import { formatDay } from "@composable-os/client";
import type { ProgramsHooks } from "@composable-os/pack-programs/client";
import {
  type DidSet,
  dayName,
  didBeside,
  kindWords,
  type Layout,
  lengthWords,
  type Prescription,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useRef, useState } from "react";
import { DropdownMenuItem, DropdownMenuSeparator } from "../ui-dropdown-menu/dropdown-menu.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { type GiveHooks, GiveProgram } from "./give-program.tsx";
import {
  type ProgramEdge,
  ProgramPage,
  type ProgramPageHooks,
  type WorkingCopy,
} from "./program-page.tsx";

export type ClientBuilderHooks = ProgramPageHooks &
  GiveHooks &
  Pick<ProgramsHooks, "useClient" | "useClientDid" | "useClientRefresh" | "useProgramAccess">;

const firstName = (name: string | null) => (name ?? "").trim().split(/\s+/)[0] ?? "";

export function ClientBuilder({
  programs,
  programId,
  copy,
  backHref,
  onBack,
  onTrash,
  back,
  startAt,
}: {
  programs: ClientBuilderHooks;
  programId: string;
  copy: WorkingCopy;
  backHref?: string | undefined;
  onBack?: (() => void) | undefined;
  /** Move the program to Trash, where the person may. */
  onTrash?: (() => void) | undefined;
  /** Where "back" goes when it was opened from somewhere other than the list: `Clients`. */
  back?: string | undefined;
  /** The week and session it opens on (each from 0). */
  startAt?: { week: number; session: number } | undefined;
}) {
  const clientId = copy.program?.values.client ? String(copy.program.values.client) : null;
  const [giving, setGiving] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [place, setPlace] = useState(startAt ?? { week: 0, session: 0 });
  const [chosen, setWho] = useState("");
  const [notUpdated, setNotUpdated] = useState(false);
  const found = programs.useClient(clientId);
  const client = clientId ? (found.data?.clients[0] ?? null) : null;
  const refresh = programs.useClientRefresh();
  const did = programs.useClientDid(
    clientId ? { programId, clientId, week: place.week + 1, position: place.session } : null,
  );
  // One save at a time: a save made while the sessions are brought up runs again after.
  const busy = useRef(false);
  const again = useRef(false);
  const bringUp = async () => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      do {
        again.current = false;
        await refresh.mutateAsync({ programId });
      } while (again.current);
      setNotUpdated(false);
    } catch {
      setNotUpdated(true);
    } finally {
      busy.current = false;
    }
  };
  const published = (programs.useVersions(programId).data?.items ?? []).some((v) => v.current);
  // The gym's phases are staff's to read: a coach (who may not draft a program) reads none.
  const access = programs.useProgramAccess([programId]);
  const phases = access.isPending ? false : access.draft;
  const people = client?.people ?? [];
  const who = people.some((p) => p.id === chosen) ? chosen : (people[0]?.id ?? "");
  const theirs = did.data?.people.find((p) => p.personId === who) ?? null;
  const setsOf = (list: { exerciseId: string; sets: DidSet[] }[] | undefined, exercise: string) =>
    list?.find((d) => d.exerciseId === exercise)?.sets;
  const status =
    theirs?.state === "done" && theirs.on
      ? t("gym.programs.doneOn", { date: formatDay(theirs.on, { year: false }) })
      : theirs?.state === "skipped" && theirs.on
        ? t("gym.programs.skippedOn", { date: formatDay(theirs.on, { year: false }) })
        : null;
  const length = lengthWords(copy.layout as Layout);
  const edge: ProgramEdge = clientId
    ? {
        kind: "client",
        subtitle: client ? `${client.name} · ${length}` : length,
        loads: true,
        // One person's program names them; a group's block is just "Changed".
        changedFor:
          client && client.people.length === 1
            ? (client.people[0]?.name?.split(/\s+/)[0] ?? undefined)
            : undefined,
        phases,
        publish: false,
        back,
        startAt,
        saved: () => void bringUp(),
        onPlace: setPlace,
        tab: (i) => {
          const day = client?.days[i];
          return day ? { short: dayName(day, true), long: dayName(day) } : null;
        },
        did: (exercise: string, planned: Prescription | null) =>
          didBeside(
            planned,
            theirs?.state === "done" ? setsOf(theirs.did, exercise) : undefined,
            setsOf(theirs?.last?.did, exercise),
          ),
        aside:
          status || people.length > 1 || notUpdated ? (
            <div className="flex items-center gap-3">
              {notUpdated ? (
                <FieldError>{t("gym.programs.clients.sessionsNotUpdated")}</FieldError>
              ) : null}
              {status ? (
                <span className="text-sm text-foreground" data-cos="part:programs.client.status">
                  {status}
                </span>
              ) : null}
              {people.length > 1 ? (
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  aria-label={t("gym.programs.clients.person")}
                  value={who}
                  onValueChange={(v) => v && setWho(v)}
                >
                  {people.map((p) => (
                    <ToggleGroupItem key={p.id} value={p.id} aria-label={p.name ?? ""}>
                      {firstName(p.name)}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              ) : null}
            </div>
          ) : null,
        menu: onTrash ? (
          <DropdownMenuItem variant="destructive" onSelect={onTrash}>
            {t("gym.programs.moveToTrash")}
          </DropdownMenuItem>
        ) : null,
      }
    : {
        kind: "client",
        subtitle: `${kindWords("client")} · ${length}`,
        loads: true,
        phases,
        publish: true,
        back,
        startAt,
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
      {clientId ? null : (
        <GiveProgram
          programs={programs}
          programId={programId}
          title={copy.title}
          open={giving}
          onOpenChange={setGiving}
          onGiven={setSaid}
        />
      )}
      <span className="sr-only" aria-live="polite" data-cos="part:programs.program.given">
        {said ?? ""}
      </span>
    </>
  );
}
