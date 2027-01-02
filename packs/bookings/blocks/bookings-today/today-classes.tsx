// Today's classes on the Today page, still to run and done, for the front desk or the owner.
import { Pressable } from "../ui-pressable/pressable.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";

export interface TodayClassesViewWorkRow {
  id: string;
  fact1: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface TodayClassesViewQueueGroup {
  id: string;
  label: string;
  count: number;
  workRows: TodayClassesViewWorkRow[];
}

export interface TodayClassesViewProps {
  coach?: boolean;
  owner?: boolean;
  queueGroups: TodayClassesViewQueueGroup[];
  /** Opens a class's list. Left out, the rows are only read. */
  onOpen?: ((classId: string) => void) | undefined;
}

export function TodayClassesView({
  coach = false,
  owner = false,
  queueGroups,
  onOpen,
}: TodayClassesViewProps) {
  return (
    <div
      data-owner={owner}
      data-coach={coach}
      className="flex flex-col items-start overflow-hidden"
    >
      <div className="flex flex-col gap-4 px-6 pt-4 pb-8 items-start self-stretch">
        {queueGroups.map((queueGroup) => (
          <QueueGroup
            key={queueGroup.id}
            className="self-stretch"
            tone="plain"
            hasNote={false}
            label={queueGroup.label}
            rows={queueGroup.workRows.map((workRow) => {
              const row = (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  divider={workRow.divider}
                  fact1={workRow.fact1}
                  hasAction={false}
                  hasAttention={false}
                  hasFact1
                  hasFact2={false}
                  hasFact3={false}
                  hasLine
                  hasName={false}
                  line={workRow.line}
                  strongFact2={false}
                  title={workRow.title}
                />
              );
              return onOpen ? (
                <Pressable
                  key={workRow.id}
                  className="self-stretch text-left"
                  press={{ onClick: () => onOpen(workRow.id) }}
                >
                  {row}
                </Pressable>
              ) : (
                row
              );
            })}
            count={queueGroup.count}
          />
        ))}
      </div>
    </div>
  );
}

// Today's classes for whoever the host lists the screen for
// (stage 96 step 7), drawn for who is reading. The owner (an admin) sees today's classes still to
// run; the front desk sees still to run and done. A coach's Today (their own classes, today's and
// tomorrow's) is the view's coach state, waiting for the host to say which classes are a coach's:
// meanwhile a coach sees the desk's.
import type { ScreenLinks } from "@composable-os/client";
import { type BookingsHooks, todayIn, viewerTimeZone } from "@composable-os/pack-bookings/client";
import { useState } from "react";
import { FieldError } from "../ui-field/field.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { deskGroups, ownerGroups } from "./today-groups.ts";

/** Whose Today it is, as the app says: it picks the view, never what may be read. */
export type TodayViewer = "owner" | "coach" | "staff";

/** The choice of every location. */
const EVERYWHERE = "all";

/** Today's classes on Today, from the day view; one location's alone when there are several. */
export function TodayClasses({
  bookings,
  viewer,
  links,
}: {
  bookings: Pick<BookingsHooks, "useDay" | "useDayLocations">;
  viewer?: TodayViewer;
  links?: ScreenLinks;
}) {
  const places = bookings.useDayLocations().data?.items ?? [];
  const [picked, setPicked] = useState(EVERYWHERE);
  const at = places.find((l) => l.id === picked);
  // A location's day is its own; every one's together is this browser's.
  const timeZone = at?.timezone ?? viewerTimeZone();
  const day = bookings.useDay({
    date: todayIn(timeZone),
    timeZone,
    ...(at ? { location: at.id } : {}),
  });
  const pick = places.length ? (
    <div className="px-6 pt-4">
      <Select value={at?.id ?? EVERYWHERE} onValueChange={setPicked}>
        <SelectTrigger aria-label="Location" size="sm" className="max-md:min-h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={EVERYWHERE}>All locations</SelectItem>
          {places.map((l) => (
            <SelectItem key={l.id} value={l.id}>
              {l.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  ) : null;
  if (day.isPending) return pick;
  // TODO-words
  if (day.error || !day.data) return <FieldError>We could not load today's classes.</FieldError>;
  const owner = viewer === "owner";
  const groups = owner
    ? ownerGroups(day.data.classes, Date.now())
    : deskGroups(day.data.classes, Date.now());
  // Nothing on today: Today shows no classes rather than an empty list.
  if (!groups.length) return at ? pick : null;
  return (
    <>
      {pick}
      <TodayClassesView
        owner={owner}
        queueGroups={groups}
        onOpen={links ? (classId) => links.go(links.screen("classList", classId)) : undefined}
      />
    </>
  );
}
