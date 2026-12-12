// Move a visit (stage 96 step 3): the sheet that moves a booked visit, and its whole crew, to another
// time. The sheet is generated from the design (move-view.tsx); the page it opens over is whichever
// page opened it, so the view's page places are left empty and only the sheet, in a portal, shows.
//
// Whether the crew can be there then is the host's answer: x.jobs.moveVisit refuses the move when
// anyone would be in two places at once. Its undo moves the visit back. Who is told, and the words
// they get, wait for texts and mail on a job (stage 36 step 4): until then nobody is listed.

import { addDays, dateIn, formatClockRange, formatDay } from "@composable-os/client";
import { bookingWindows, type JobsHooks, type Slot } from "@composable-os/pack-jobs/client";
import { useState } from "react";
import { SelectItem } from "../ui-select/select.tsx";
import { MoveVisitView } from "./move-view.tsx";

type Jobs = Pick<JobsHooks, "useMoveVisit">;

/** The visit being moved, as the page that opened the sheet holds it. */
export interface MovingVisit {
  id: string;
  title: string;
  place: string | null;
  startsAt: string;
  endsAt: string;
  zone: string;
}

/** What was moved, for the page's note with its undo. */
export interface Moved {
  visitId: string;
  startsAt: string;
  endsAt: string;
  zone: string;
  /** Moves the visit back. */
  undo: () => Promise<unknown>;
}

/** Why a visit moves: said to those told (when texts land), not to the host. */
const REASONS = ["tenant", "overran", "sick"] as const;
const REASON_WORDS: Record<(typeof REASONS)[number], string> = {
  tenant: "The tenant can't make it" /* TODO-words */,
  overran: "The job before overran" /* TODO-words */,
  sick: "The crew is off sick" /* TODO-words */,
};

/** The times a visit can move to: its own window on each of the next three days. */
export function newTimes(visit: MovingVisit): Slot[] {
  const date = dateIn(visit.startsAt, visit.zone);
  const length = Date.parse(visit.endsAt) - Date.parse(visit.startsAt);
  const at = bookingWindows(date, visit.zone, { from: 0, to: 24, hours: 1 }).find(
    (w) =>
      Date.parse(w.startsAt) <= Date.parse(visit.startsAt) &&
      Date.parse(visit.startsAt) < Date.parse(w.endsAt),
  );
  const offset = at ? Date.parse(visit.startsAt) - Date.parse(at.startsAt) : 0;
  const hour = at ? Number(at.key.slice(-2)) : 8;
  return [1, 2, 3].map((days) => {
    const day = addDays(date, days);
    const start = bookingWindows(day, visit.zone, { from: hour, to: hour + 1, hours: 1 })[0];
    const startsAt = new Date(Date.parse(start?.startsAt ?? visit.startsAt) + offset).toISOString();
    return {
      key: `${day}:${startsAt}`,
      startsAt,
      endsAt: new Date(Date.parse(startsAt) + length).toISOString(),
    };
  });
}

function refusalOf(error: unknown): string {
  const e = error as { message?: unknown } | null;
  return typeof e?.message === "string" && e.message ? e.message : "That did not work. Try again.";
}

export function MoveVisit({
  jobs,
  visit,
  open,
  onOpenChange,
  onMoved,
}: {
  jobs: Jobs;
  visit: MovingVisit | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The visit moved: the page says so, with its undo. */
  onMoved?: (moved: Moved) => void;
}) {
  const move = jobs.useMoveVisit();
  const [reason, setReason] = useState<(typeof REASONS)[number]>("tenant");
  const [pick, setPick] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  if (!open || !visit) return null;
  const times = newTimes(visit);
  const chosen = times.find((t) => t.key === pick) ?? times[0] ?? null;
  const when = (t: { startsAt: string; endsAt: string }) =>
    `${formatDay(t.startsAt, { zone: visit.zone, weekday: "short", year: false })}, ${formatClockRange(t.startsAt, t.endsAt, visit.zone)}`;

  const submit = async () => {
    if (!chosen) return;
    setRefusal(null);
    try {
      await move.mutateAsync({
        visitId: visit.id,
        starts: chosen.startsAt,
        ends: chosen.endsAt,
        zone: visit.zone,
      });
      onOpenChange(false);
      onMoved?.({
        visitId: visit.id,
        startsAt: chosen.startsAt,
        endsAt: chosen.endsAt,
        zone: visit.zone,
        undo: () =>
          move.mutateAsync({
            visitId: visit.id,
            starts: visit.startsAt,
            ends: visit.endsAt,
            zone: visit.zone,
          }),
      });
    } catch (error) {
      setRefusal(refusalOf(error));
    }
  };

  return (
    // The page the sheet opens over is the caller's: only the sheet (a portal) is this block's.
    <div hidden>
      <MoveVisitView
        pageHeader={null}
        body={null}
        title={[visit.place, visit.title].filter(Boolean).join(" · ")}
        description={refusal ?? when(visit)}
        // Who is told waits for texts and mail on a job.
        names=""
        toldCards={[]}
        toldCards2={[]}
        // The tenant's text that asked for the move waits for texts on a job.
        meta=""
        text=""
        reason={REASON_WORDS[reason]}
        itemSheetOnOpenChange={onOpenChange}
        movePress={{
          onClick: submit,
          disabled: !chosen || move.isPending,
          "aria-busy": move.isPending,
        }}
        cancelPress={{ onClick: () => onOpenChange(false) }}
        reasonSelect={{
          value: reason,
          onValueChange: (value) => setReason(value as (typeof REASONS)[number]),
        }}
        reasonOptions={REASONS.map((r) => (
          <SelectItem key={r} value={r}>
            {REASON_WORDS[r]}
          </SelectItem>
        ))}
        radioGroupRadioGroup={{ "aria-label": "New time" }}
        radioGroupValue={chosen?.key ?? ""}
        radioGroupOnValueChange={setPick}
        optionCards={times.map((t) => {
          const isChosen = t.key === chosen?.key;
          return {
            id: t.key,
            title: when(t),
            // Who is free then, and after which visit, is the host's answer on moving.
            line: "",
            value: t.key,
            kind: isChosen ? "chosen" : "open",
            optionCardPress: {
              role: "radio",
              "aria-checked": isChosen,
              tabIndex: 0,
              onClick: () => setPick(t.key),
            },
          };
        })}
      />
    </div>
  );
}
