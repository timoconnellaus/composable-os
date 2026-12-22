// A client's next program (stage 101): one already written, or a new one with the name typed, and
// the week it starts. The box a class's next program is chosen in (palette-box.tsx), at a client's
// edge: a program already written is copied for this client, and the copy is theirs to change.

import { plural } from "@composable-os/client";
import type { Layout } from "@composable-os/pack-programs/client";
import { mondayOf, type ProgramsHooks, weeksAsRun } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { ClipboardListIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Field, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { paletteWords } from "./add-palette.tsx";
import { startProblem } from "./next-program-palette.tsx";
import { PaletteBox, type PaletteResult } from "./palette-box.tsx";

/** How long a new one is. */
const WEEKS = 6;

interface Choice extends PaletteResult {
  programId: string | null;
}

type Started = Awaited<ReturnType<ReturnType<ProgramsHooks["useClientProgram"]>["mutateAsync"]>>;
export type ClientProgramStarted = Started;

export function ClientProgramPalette({
  programs,
  clientId,
  clientName,
  clientNames,
  starts,
  earliest,
  theirs,
  onAdded,
  onClose,
}: {
  programs: Pick<ProgramsHooks, "useClientProgram" | "usePrograms">;
  clientId: string;
  clientName: string;
  /** Each client's name by id: whose a program already written is. */
  clientNames: ReadonlyMap<string, string>;
  /** The Monday after their last program ends. */
  starts: string;
  /** This week's Monday (the gym's): no program starts before it. */
  earliest: string;
  /** The programs they are on and have lined up. */
  theirs: readonly { title: string; startDate: string; endDate: string | null }[];
  onAdded: (out: Started) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState(starts);
  const [refused, setRefused] = useState<string | null>(null);
  const start = programs.useClientProgram();
  const list = programs.usePrograms();
  const name = query.trim();
  const q = name.toLowerCase();
  const said = startProblem(theirs, from, earliest);
  const results: Choice[] = (list.data?.items ?? [])
    .filter((p) => p.values.kind === "client")
    .map((p) => {
      const layout = p.values.layout as Layout | null;
      const weeks = layout?.weeks ? weeksAsRun(layout).length : 0;
      const whose = clientNames.get(String(p.values.client ?? "")) ?? "";
      return {
        id: p.id,
        programId: p.id,
        name: String(p.values.title ?? ""),
        about: [whose, plural(weeks, "week")].filter(Boolean).join(", "),
        icon: ClipboardListIcon,
        kind: t("gym.programs.plan.program"),
      };
    })
    .filter((c) => !q || `${c.name} ${c.about}`.toLowerCase().includes(q))
    .sort(
      (a, b) => Number(b.name.toLowerCase().includes(q)) - Number(a.name.toLowerCase().includes(q)),
    );
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.("[data-palette]")) onClose();
    };
    document.addEventListener("click", away, true);
    return () => document.removeEventListener("click", away, true);
  });
  const add = async (c: Choice) => {
    if (said?.stops || start.isPending) return;
    setRefused(null);
    try {
      onAdded(
        await start.mutateAsync({
          clientId,
          startDate: from,
          ...(c.programId ? { programId: c.programId } : { title: c.name, weeks: WEEKS }),
        }),
      );
    } catch (error) {
      setRefused((error as { message?: string }).message ?? t("gym.programs.plan.notAdded"));
    }
  };
  const stops = Boolean(refused) || Boolean(said?.stops);
  return (
    <PaletteBox<Choice>
      label={t("gym.programs.plan.nextProgram")}
      placeholder={t("gym.programs.plan.nextFor", { name: clientName })}
      words={paletteWords()}
      query={query}
      onQuery={setQuery}
      results={results}
      typed={
        name
          ? {
              id: "+",
              programId: null,
              name,
              about: plural(WEEKS, "week"),
              icon: PlusIcon,
              kind: t("gym.programs.plan.newProgram"),
            }
          : null
      }
      onAdd={(c) => void add(c)}
      onClose={onClose}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-3 py-2 text-sm">
        <Field orientation="horizontal" className="w-auto items-center gap-3">
          <FieldLabel htmlFor="client-next-starts">{t("gym.programs.plan.starts")}</FieldLabel>
          <Input
            id="client-next-starts"
            type="date"
            min={earliest}
            className="h-8 w-auto max-md:h-11"
            value={from}
            aria-invalid={stops || undefined}
            // A program starts on a Monday: another day is the Monday of its week.
            onChange={(e) => {
              if (!e.target.value) return;
              setRefused(null);
              setFrom(mondayOf(e.target.value));
            }}
            // The keys are the date's here, not the list's.
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
              if (e.key !== "Escape") e.stopPropagation();
            }}
          />
        </Field>
        {refused || said ? (
          <span
            role={stops ? "alert" : undefined}
            className={stops ? "text-destructive" : "text-muted-foreground"}
            data-cos="part:programs.plan.startProblem"
          >
            {refused ?? said?.words}
          </span>
        ) : null}
      </div>
    </PaletteBox>
  );
}
