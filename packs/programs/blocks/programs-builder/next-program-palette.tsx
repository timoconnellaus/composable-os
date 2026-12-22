// The program a class does next, from the plan (stage 100): one already written, or a new one with
// the name typed, and the week it starts. The same box things are added to a session from
// (palette-box.tsx), with the start date under its field.
//
// This is the class's edge of the builder: the queue, one program at a time, is a class's.
import { addDays, formatDay } from "@composable-os/client";
import {
  type ClassNextOut,
  type ClassQueueEntry,
  mondayOf,
  nextRuns,
  type ProgramsHooks,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { ClipboardListIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Field, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { paletteWords } from "./add-palette.tsx";
import { PaletteBox, type PaletteResult } from "./palette-box.tsx";

/** How long a new one is. */
const WEEKS = 8;

interface Choice extends PaletteResult {
  programId: string | null;
}

/** What a start on a date does to the class's other programs, and whether it can. */
export function startProblem(
  queue: readonly Pick<ClassQueueEntry, "startDate" | "endDate" | "title">[],
  from: string,
  /** This week's Monday: no program starts before it. */
  earliest?: string,
): { words: string; stops: boolean; cutShort: boolean } | null {
  if (earliest && from < earliest)
    return { words: t("gym.programs.plan.beforeThisWeek"), stops: true, cutShort: false };
  const same = queue.find((q) => q.startDate === from);
  if (same)
    return {
      words: t("gym.programs.plan.startsThen", { name: same.title ?? "" }),
      stops: true,
      cutShort: false,
    };
  const running = queue.find((q) => q.startDate < from && (!q.endDate || q.endDate >= from));
  if (running)
    return {
      words: t("gym.programs.plan.endsBefore", {
        name: running.title ?? "",
        date: formatDay(addDays(from, -1)),
      }),
      stops: false,
      cutShort: true,
    };
  return null;
}

export function NextProgramPalette({
  programs,
  classTypeId,
  className,
  starts,
  earliest,
  queue,
  onAdded,
  onClose,
}: {
  programs: Pick<ProgramsHooks, "useClassNext" | "usePlanned" | "usePrograms" | "useClassTypes">;
  classTypeId: string;
  className: string;
  /** The Monday after the one before it ends. */
  starts: string;
  /** This week's Monday (the gym's): no program starts before it. */
  earliest: string;
  queue: readonly ClassQueueEntry[];
  onAdded: (out: ClassNextOut) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState(starts);
  const [refused, setRefused] = useState<string | null>(null);
  const next = programs.useClassNext();
  const list = programs.usePrograms();
  const classes = programs.useClassTypes();
  const planned = programs.usePlanned(earliest);
  // When each program runs next: what tells two of one name apart.
  const runs = new Map<string, string>();
  const coming = nextRuns(
    (planned.data?.items ?? []).map((a) => ({
      program: String(a.values.program ?? ""),
      startDate: String(a.values.startDate ?? ""),
      endDate: a.values.endDate ? String(a.values.endDate) : null,
    })),
    earliest,
  );
  for (const [id, run] of coming) {
    runs.set(
      id,
      run.endDate
        ? t("gym.programs.plan.dates", {
            from: formatDay(run.startDate),
            to: formatDay(run.endDate),
          })
        : t("gym.programs.plan.fromDate", { from: formatDay(run.startDate) }),
    );
  }
  const classNames = new Map(
    (classes.data?.items ?? []).map((c) => [c.id, String(c.values.name ?? "")]),
  );
  const name = query.trim();
  const q = name.toLowerCase();
  // Each is named by its program (the queue's own title says who it is for too).
  const named = queue.map((entry) => ({
    ...entry,
    title: String(
      (list.data?.items ?? []).find((p) => p.id === entry.programId)?.values.title ??
        entry.title ??
        "",
    ),
  }));
  const said = startProblem(named, from, earliest);
  const results: Choice[] = (list.data?.items ?? [])
    .filter((p) => p.values.kind === "class")
    .map((p) => {
      const weeks = ((p.values.layout as { weeks?: unknown[] } | null)?.weeks ?? []).length;
      const forClass = classNames.get(String(p.values.classType ?? "")) ?? "";
      return {
        id: p.id,
        programId: p.id,
        name: String(p.values.title ?? ""),
        about: [forClass, t("gym.programs.plan.nWeeks", { n: weeks }), runs.get(p.id)]
          .filter(Boolean)
          .join(", "),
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
    if (said?.stops || next.isPending) return;
    setRefused(null);
    try {
      const out = await next.mutateAsync({
        classTypeId,
        startDate: from,
        weeks: WEEKS,
        ...(c.programId ? { programId: c.programId } : { title: c.name }),
        ...(said?.cutShort ? { cutShort: true } : {}),
      });
      onAdded(out);
    } catch (error) {
      setRefused((error as { message?: string }).message ?? t("gym.programs.plan.notAdded"));
    }
  };
  const stops = Boolean(refused) || Boolean(said?.stops);
  return (
    <PaletteBox<Choice>
      label={t("gym.programs.plan.nextProgram")}
      placeholder={t("gym.programs.plan.nextFor", { name: className })}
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
              about: t("gym.programs.plan.nWeeks", { n: WEEKS }),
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
          <FieldLabel htmlFor="next-starts">{t("gym.programs.plan.starts")}</FieldLabel>
          <Input
            id="next-starts"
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
            // The keys are the date's here, not the list's: Enter sets the date and queues nothing
            // (the box would take it as a press on the highlighted program).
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
