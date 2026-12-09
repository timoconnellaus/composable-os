// The Move a visit sheet's frames: the generated sample data (jobs-schedule-move.ts) with the page
// the design draws it over, the week by person, drawn here as the roster's week (rostering-week).
import type { MoveVisitViewProps } from "../../../../packs/jobs/blocks/jobs-schedule/move-view.tsx";
import {
  RosterWeekView,
  type RosterWeekViewProps,
} from "../../../../packs/rostering/blocks/rostering-week/week-view.tsx";
import { fixture as sheet } from "./jobs-schedule-move.ts";
import { fixture as week } from "./rostering-week.ts";

const page = (phone: boolean) => ({
  pageHeader: null,
  body: (
    <RosterWeekView
      {...({
        crewWeeks: [],
        crewWeeks2: [],
        ...(phone ? week.mainPhone : week.main),
      } as RosterWeekViewProps)}
    />
  ),
});

export const fixture = Object.fromEntries(
  Object.entries(sheet).map(([state, data]) => [
    state,
    { ...data, ...page(state.endsWith("Phone")) },
  ]),
) as Record<keyof typeof sheet, Partial<MoveVisitViewProps>>;
