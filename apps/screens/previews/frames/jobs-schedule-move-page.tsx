// The Move a visit sheet's frames: the generated sample data (jobs-schedule-move.ts) with the page
// the design draws it over, the week by person (jobs-schedule-week.ts). Once moved (the "Visit
// moved" frames), the week as the design draws it after the move: Sam Okafor's blocked kitchen sink
// is on Thursday, 10 am to 12 pm, and the phone shows Thursday.
import type { MoveVisitViewProps } from "../../../../packs/jobs/blocks/jobs-schedule/move-view.tsx";
import {
  WeekByPersonView,
  type WeekByPersonViewProps,
} from "../../../../packs/jobs/blocks/jobs-schedule/week-view.tsx";
import { fixture as sheet } from "./jobs-schedule-move.ts";
import { fixture as week } from "./jobs-schedule-week.ts";

const THURSDAY = 3;

/** The week after the move, at the desk and on the phone (Thursday chosen). */
function afterTheMove(): Partial<WeekByPersonViewProps> {
  const crewWeeks = structuredClone(week.main.crewWeeks) as WeekByPersonViewProps["crewWeeks"];
  const [sam, , , priya] = crewWeeks;
  if (sam && priya) {
    const wednesday = sam.weekDays[2];
    const thursday = sam.weekDays[THURSDAY];
    const at = wednesday?.visitChips.findIndex((c) => c.what === "Blocked kitchen sink") ?? -1;
    if (wednesday && thursday && at >= 0) {
      const [chip] = wednesday.visitChips.splice(at, 1);
      if (chip) thursday.visitChips.splice(1, 0, { ...chip, time: "10 am to 12 pm" });
    }
    for (const chip of priya.weekDays[THURSDAY]?.visitChips ?? [])
      if (chip.what === "Replace shower head and arm")
        chip.what = "Replace shower head and arm, leak under the bathroom vanity";
  }
  const dayOf = (i: number) => crewWeeks[i]?.weekDays[THURSDAY]?.visitChips ?? [];
  return {
    crewWeeks,
    toggleGroupItems: week.main.toggleGroupItems.map((t, i) => ({
      ...t,
      pressed: i === THURSDAY,
    })),
    toggleGroupItems2: week.main.toggleGroupItems2.map((t, i) => ({
      ...t,
      pressed: i === THURSDAY,
    })),
    crewWeeks2: week.main.crewWeeks2.map((row, i) => ({
      ...row,
      visitChips: dayOf(i),
    })) as WeekByPersonViewProps["crewWeeks2"],
    visitChips17: dayOf(3) as WeekByPersonViewProps["visitChips17"],
  };
}

const page = (state: string) => {
  const phone = state.endsWith("Phone");
  const after = state.startsWith("moved") ? afterTheMove() : {};
  // The week is a whole page (its header and its body): given as the header's place, so the
  // body's place adds no padding of its own around it.
  return {
    pageHeader: (
      <WeekByPersonView
        {...({ ...(phone ? week.mainPhone : week.main), ...after } as WeekByPersonViewProps)}
      />
    ),
    body: null,
  };
};

export const fixture = Object.fromEntries(
  Object.entries(sheet).map(([state, data]) => [state, { ...data, ...page(state) }]),
) as Record<keyof typeof sheet, Partial<MoveVisitViewProps>>;
