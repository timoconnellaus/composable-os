// A class program's edge of the builder (stage 93 step 21, ADR 1300; split from the page in stage
// 101, ADR 1360): the class it runs for and when under the title, "Same session every day", no
// kilograms, and after Publish the classes that run it brought up to the new version.

import { monthName } from "@composable-os/client";
import { classDays, type ProgramsHooks } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { DropdownMenuCheckboxItem } from "../ui-dropdown-menu/dropdown-menu.tsx";
import {
  type ProgramEdge,
  ProgramPage,
  type ProgramPageHooks,
  type WorkingCopy,
} from "./program-page.tsx";

/** The hooks the class builder calls (its working copy is the editor's, handed in). */
export type ClassBuilderHooks = ProgramPageHooks &
  Pick<
    ProgramsHooks,
    | "useClassQueue"
    | "useClassRefresh"
    | "useClassTypes"
    | "useProgramAssignments"
    | "usePublishedVersion"
    | "useVersions"
  >;

/** The months an assignment runs, as the title's line says them: `Nov–Dec`, `Nov`. */
function monthsOf(values: Record<string, unknown>): string | null {
  const month = (date: unknown) =>
    typeof date === "string" && /^\d{4}-\d{2}/.test(date)
      ? monthName(Number(date.slice(5, 7)), { short: true })
      : null;
  const from = month(values.startDate);
  const to = month(values.endDate);
  if (!from) return null;
  return to && to !== from ? `${from}–${to}` : from;
}

export function ClassBuilder({
  programs,
  programId,
  copy,
  backHref,
  onBack,
}: {
  programs: ClassBuilderHooks;
  programId: string;
  copy: WorkingCopy;
  backHref?: string | undefined;
  onBack?: (() => void) | undefined;
}) {
  // Under the title, the class it runs for and when (its latest assignment): Handstands · Nov–Dec.
  const assignments = programs.useProgramAssignments(programId);
  const runs = (assignments.data?.items ?? [])[0];
  const classTypes = programs.useClassTypes();
  // Not given to a class yet: the class it was written for, where it names one.
  const madeFor = runs ? runs.values.classType : copy.program?.values.classType;
  const classTypeId = typeof madeFor === "string" ? madeFor : "";
  const className = (classTypes.data?.items ?? []).find((c) => c.id === classTypeId)?.values.name;
  // The class's own days: which weekly class runs each session.
  const weekly = programs.useClassQueue({ classTypeId }).data?.series ?? [];
  const subtitle = runs
    ? [typeof className === "string" ? className : null, monthsOf(runs.values)]
        .filter(Boolean)
        .join(" · ") || null
    : null;
  const refresh = programs.useClassRefresh();
  // The version people are given, read once it has one (the page reads the same).
  const versions = programs.useVersions(programId);
  const live = (versions.data?.items ?? []).some((v) => v.current);
  const published = programs.usePublishedVersion(programId, live);
  const sameSession = copy.setup.sameSession;
  const sameChanged =
    Boolean(published.data) && (published.data?.values.sameSession === true) !== sameSession;
  const inTurn = copy.setup.inTurn;
  const turnChanged =
    Boolean(published.data) && (published.data?.values.inTurn === true) !== inTurn;
  const edge: ProgramEdge = {
    kind: "class",
    subtitle,
    loads: false,
    publish: true,
    // A session reads as the day its class runs it. Run in turn, or the same every day, it has
    // no day of its own.
    tab: (i) => (sameSession || inTurn ? null : classDays(weekly, i)),
    changes: [
      ...(sameChanged
        ? [
            {
              id: "sameSession",
              where: t("gym.programs.sameSession"),
              what: sameSession
                ? t("gym.programs.sameSession.on")
                : t("gym.programs.sameSession.off"),
            },
          ]
        : []),
      ...(turnChanged
        ? [
            {
              id: "inTurn",
              where: t("gym.programs.inTurn"),
              what: inTurn ? t("gym.programs.sameSession.on") : t("gym.programs.sameSession.off"),
            },
          ]
        : []),
    ],
    // A class that already runs it gets the new version's sessions from this week on.
    published: async () => {
      await refresh.mutateAsync({ programId });
    },
    // One or the other: turning one on turns the other off.
    menu: (
      <>
        <DropdownMenuCheckboxItem
          checked={sameSession}
          onCheckedChange={(on) =>
            void copy.setSetup({
              sameSession: on === true,
              ...(on === true ? { inTurn: false } : {}),
            })
          }
        >
          {t("gym.programs.sameSession")}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={inTurn}
          onCheckedChange={(on) =>
            void copy.setSetup({
              inTurn: on === true,
              ...(on === true ? { sameSession: false } : {}),
            })
          }
        >
          {t("gym.programs.inTurn")}
        </DropdownMenuCheckboxItem>
      </>
    ),
  };
  return (
    <ProgramPage
      programs={programs}
      programId={programId}
      copy={copy}
      edge={edge}
      backHref={backHref}
      onBack={onBack}
    />
  );
}
