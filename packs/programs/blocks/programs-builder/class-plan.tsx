// The plan of the classes' programs (stage 100): the weeks across, a row for each class, and on it
// the programs in its queue, each a bar from the week it starts to the week it ends. Where a
// class's last program ends, "Next program" opens the box its next one is chosen or named in, with
// the start already the week after. A bar opens its program in the builder. The classes are under
// their streams (Bookings', stage 102), each stream by its colour and name; a class in none is last.
//
// It is a Dashboard to read (docs/screen-standards.md) with one thing to do on each row. What a
// class runs and when is the host's (`x.programs.classQueue`); the plan holds no rules.

import type { ScreenLinks } from "@composable-os/client";
import { addDays, formatDay, monthName } from "@composable-os/client";
import { streamHex } from "@composable-os/pack-bookings/client";
import {
  type ClassNextOut,
  type ClassQueueEntry,
  mondayOf,
  offeredStart,
  type ProgramsHooks,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { type CSSProperties, useEffect, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { useIsMobile } from "../ui-hooks/use-mobile.ts";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import { cn } from "../ui-utils/utils.ts";
import { NextProgramPalette } from "./next-program-palette.tsx";

export type ClassPlanHooks = Pick<
  ProgramsHooks,
  | "useClassNext"
  | "useClassQueue"
  | "useClassTypes"
  | "useClassUnqueue"
  | "useGymToday"
  | "usePlanned"
  | "usePrograms"
  | "useStreams"
>;

const weeksBetween = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000 / 7);

export function ClassPlan({
  programs,
  links,
  onOpen,
}: {
  programs: ClassPlanHooks;
  links?: ScreenLinks;
  /** Opens a program in the builder, where the admin's links are not there to. */
  onOpen?: (programId: string) => void;
}) {
  // The gym's day, not this device's or UTC's: the week the host's tools count as this one. No
  // week is offered until it is read.
  const today = programs.useGymToday();
  if (!today) {
    return (
      <div className="flex min-w-0 flex-col" data-cos="part:programs.plan" aria-busy>
        <PageHeader title={t("gym.programs.plan.title")} count={false} />
      </div>
    );
  }
  return <PlanWeeks programs={programs} links={links} onOpen={onOpen} today={today} />;
}

function PlanWeeks({
  programs,
  links,
  onOpen,
  today,
}: {
  programs: ClassPlanHooks;
  links?: ScreenLinks | undefined;
  onOpen?: ((programId: string) => void) | undefined;
  /** The gym's day. */
  today: string;
}) {
  const phone = useIsMobile() ?? false;
  const weeks = phone ? 8 : 20;
  const thisWeek = mondayOf(today);
  // Two weeks back, so the program running now is seen from before today; then where it is moved.
  const [moved, setFrom] = useState<string | null>(null);
  const from = moved ?? addDays(thisWeek, -14);
  const classes = programs.useClassTypes();
  const items = classes.data?.items ?? [];
  // The classes under their streams, in the streams' order; then the classes in none.
  const streams = programs.useStreams().data?.items ?? [];
  const inStream = (id: string) => items.filter((c) => c.values.stream === id);
  const loose = items.filter((c) => !streams.some((s) => s.id === c.values.stream));
  const groups = [
    ...streams.map((s) => ({
      id: s.id,
      name: String(s.values.name ?? ""),
      colour: typeof s.values.colour === "string" ? s.values.colour : null,
      classes: inStream(s.id),
    })),
    { id: "", name: t("gym.programs.plan.noStream"), colour: null, classes: loose },
  ].filter((g) => g.classes.length > 0);
  const mondays = Array.from({ length: weeks }, (_, i) => addDays(from, 7 * i));
  const columns: CSSProperties = { gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` };
  const row = "grid grid-cols-[13rem_minmax(0,1fr)] max-md:grid-cols-1";
  const open = (programId: string) =>
    links ? links.go(links.screen("builder", programId)) : onOpen?.(programId);
  return (
    <div className="flex min-w-0 flex-col" data-cos="part:programs.plan">
      <PageHeader
        title={t("gym.programs.plan.title")}
        count={false}
        actions={
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size={phone ? "icon-touch" : "icon"}
              aria-label={t("gym.programs.plan.earlier")}
              onClick={() => setFrom(addDays(from, -7 * Math.floor(weeks / 2)))}
            >
              <ChevronLeftIcon aria-hidden />
            </Button>
            <Button
              variant="outline"
              size={phone ? "touch" : "default"}
              onClick={() => setFrom(null)}
            >
              {t("gym.programs.plan.today")}
            </Button>
            <Button
              variant="ghost"
              size={phone ? "icon-touch" : "icon"}
              aria-label={t("gym.programs.plan.later")}
              onClick={() => setFrom(addDays(from, 7 * Math.floor(weeks / 2)))}
            >
              <ChevronRightIcon aria-hidden />
            </Button>
          </div>
        }
      />
      <div className="flex min-w-0 flex-col px-6 pb-8 phone:px-4">
        <div className={cn(row, "sticky top-0 z-10 border-b border-border bg-background")}>
          <span className="max-md:hidden" />
          <div className="grid" style={columns} aria-hidden>
            {mondays.map((m, i) => (
              <div key={m} className="relative flex h-11 flex-col justify-end pb-1">
                {i === 0 || Number(m.slice(8)) <= 7 ? (
                  <span className="absolute top-0 left-1 text-xs font-semibold whitespace-nowrap text-foreground">
                    {monthName(Number(m.slice(5, 7)), { short: true })}
                  </span>
                ) : null}
                <span
                  className={cn(
                    "mx-px rounded-sm py-0.5 text-center text-xs tabular-nums",
                    m === thisWeek
                      ? "bg-foreground font-semibold text-background"
                      : "text-muted-foreground",
                  )}
                >
                  {Number(m.slice(8))}
                </span>
              </div>
            ))}
          </div>
        </div>
        {groups.map((g) => (
          <section
            key={g.id}
            aria-label={streams.length > 0 ? g.name : undefined}
            data-cos="part:programs.plan.stream"
            data-stream={g.name}
          >
            {streams.length > 0 ? (
              <h2 className="flex items-center gap-2 pt-3 pb-1 text-sm font-semibold text-foreground">
                {g.id ? (
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: streamHex(g.colour) }}
                  />
                ) : null}
                <span className={cn("truncate", !g.id && "text-muted-foreground")}>{g.name}</span>
              </h2>
            ) : null}
            {g.classes.map((c) => (
              <ClassRow
                key={c.id}
                programs={programs}
                classTypeId={c.id}
                name={String(c.values.name ?? "")}
                from={from}
                weeks={weeks}
                thisWeek={thisWeek}
                rowClass={row}
                columns={columns}
                onOpen={open}
              />
            ))}
          </section>
        ))}
        {!classes.isPending && items.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">{t("gym.programs.plan.noClasses")}</p>
        ) : null}
      </div>
    </div>
  );
}

/** One class: its name, and its programs along the weeks. */
function ClassRow({
  programs,
  classTypeId,
  name,
  from,
  weeks,
  thisWeek,
  rowClass,
  columns,
  onOpen,
}: {
  programs: ClassPlanHooks;
  classTypeId: string;
  name: string;
  from: string;
  weeks: number;
  thisWeek: string;
  rowClass: string;
  columns: CSSProperties;
  onOpen: (programId: string) => void;
}) {
  const found = programs.useClassQueue({ classTypeId });
  const unqueue = programs.useClassUnqueue();
  // A bar is named by its program (the queue's own title says who it is for too).
  const list = programs.usePrograms();
  const titleOf = (q: ClassQueueEntry) =>
    String(
      (list.data?.items ?? []).find((p) => p.id === q.programId)?.values.title ?? q.title ?? "",
    );
  const queue: ClassQueueEntry[] = found.data?.queue ?? [];
  const [choosing, setChoosing] = useState<string | null>(null);
  const [added, setAdded] = useState<ClassNextOut | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  useEffect(() => {
    if (!added && !refused) return undefined;
    const done = setTimeout(() => {
      setAdded(null);
      setRefused(null);
    }, 8000);
    return () => clearTimeout(done);
  }, [added, refused]);

  const until = addDays(from, 7 * weeks);
  const at = (date: string) => Math.min(weeks, Math.max(0, weeksBetween(from, date)));
  const place = (a: string, b: string): CSSProperties => ({
    left: `calc(${(at(a) / weeks) * 100}% + 1px)`,
    width: `calc(${((at(b) - at(a)) / weeks) * 100}% - 2px)`,
  });
  /** The day after a program's last: where the next can start. Null: it has no end. */
  const endOf = (q: ClassQueueEntry) => (q.endDate ? addDays(q.endDate, 1) : null);
  const last = queue.at(-1);
  const lastEnd = last ? endOf(last) : null;
  // The next one starts the week after the last ends; a class with none, this week. Never a
  // week already gone, whatever the plan shows.
  const offer = last && !lastEnd ? null : offeredStart(lastEnd, thisWeek, from, until);
  const undo = async () => {
    if (!added) return;
    try {
      await unqueue.mutateAsync({
        assignmentId: added.assignmentId,
        removeProgram: added.madeProgram,
        ...(added.shortened?.was
          ? {
              restore: { assignmentId: added.shortened.assignmentId, endDate: added.shortened.was },
            }
          : {}),
      });
      setAdded(null);
      await found.refetch?.();
    } catch (error) {
      setAdded(null);
      setRefused((error as { message?: string }).message ?? t("gym.programs.plan.notUndone"));
    }
  };
  return (
    <div
      className={cn(rowClass, "border-b border-border max-md:py-2")}
      data-cos="row:programs.plan.class"
      data-class={name}
    >
      <span className="flex min-w-0 items-center truncate pr-2 text-sm font-medium text-foreground">
        {name}
      </span>
      <div className="relative h-11">
        <div className="absolute inset-0 grid" style={columns} aria-hidden>
          {Array.from({ length: weeks }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a week is its place
            <span key={i} className="border-l border-border/50" />
          ))}
        </div>
        {queue.map((q) => {
          const end = endOf(q) ?? until;
          if (q.startDate >= until || end <= from || !q.programId) return null;
          const programId = q.programId;
          const waits = q.programVersion === null;
          return (
            <div
              key={q.assignmentId}
              className="absolute top-1.5 h-8"
              style={place(q.startDate < from ? from : q.startDate, end)}
            >
              <Pressable
                className={cn(
                  "flex size-full items-center gap-2 overflow-hidden rounded-sm px-2 text-left text-xs",
                  waits
                    ? "border border-dashed border-foreground/40 bg-muted text-foreground"
                    : "bg-primary text-primary-foreground",
                )}
                press={{
                  onClick: () => onOpen(programId),
                  "aria-label": q.endDate
                    ? t("gym.programs.plan.fromTo", {
                        name: titleOf(q),
                        from: formatDay(q.startDate),
                        to: formatDay(q.endDate),
                      })
                    : titleOf(q),
                  "data-cos": "part:programs.plan.program",
                }}
              >
                <span className="truncate font-semibold">{titleOf(q)}</span>
                {waits ? (
                  <span className="min-w-0 shrink-[4] truncate text-muted-foreground">
                    {t("gym.programs.plan.notPublished")}
                  </span>
                ) : null}
              </Pressable>
            </div>
          );
        })}
        {offer && !found.isPending ? (
          <div className="absolute top-1.5 flex h-8 items-center" style={place(offer, until)}>
            <Button
              variant="outline"
              size="sm"
              className="max-w-full border-dashed text-muted-foreground"
              aria-label={t("gym.programs.plan.nextNamed", { name, date: formatDay(offer) })}
              onClick={() => setChoosing(offer)}
            >
              <PlusIcon aria-hidden />
              <span className="truncate">
                {last ? t("gym.programs.plan.nextProgram") : t("gym.programs.plan.addProgram")}
              </span>
            </Button>
          </div>
        ) : null}
      </div>
      {choosing ? (
        <NextProgramPalette
          programs={programs}
          classTypeId={classTypeId}
          className={name}
          starts={choosing}
          earliest={thisWeek}
          queue={queue}
          onAdded={(out) => {
            setChoosing(null);
            setAdded(out);
            void found.refetch?.();
          }}
          onClose={() => setChoosing(null)}
        />
      ) : null}
      {added || refused ? (
        <div
          className="fixed right-6 bottom-6 z-30 flex items-center gap-6 rounded-lg border border-border bg-background px-5 py-4 shadow-lg phone:inset-x-4 phone:right-4"
          role="status"
          data-cos="part:programs.plan.toast"
        >
          <span className="text-sm font-medium text-foreground">
            {refused ??
              t("gym.programs.plan.added", {
                name: added?.title ?? "",
                date: formatDay(added?.startDate ?? ""),
              })}
          </span>
          {added ? (
            <Pressable
              className="text-sm font-medium text-foreground underline underline-offset-2"
              press={{ onClick: () => void undo() }}
            >
              {t("gym.programs.builder.undo")}
            </Pressable>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
