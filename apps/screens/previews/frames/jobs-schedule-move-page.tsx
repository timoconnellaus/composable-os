// The Move a visit sheet's frames: the generated sample data (jobs-schedule-move.ts) with the page
// the design draws it over, the week by person (jobs-schedule-week.ts).
import type { MoveVisitViewProps } from "../../../../packs/jobs/blocks/jobs-schedule/move-view.tsx";
import {
  WeekByPersonView,
  type WeekByPersonViewProps,
} from "../../../../packs/jobs/blocks/jobs-schedule/week-view.tsx";
import { fixture as sheet } from "./jobs-schedule-move.ts";
import { fixture as week } from "./jobs-schedule-week.ts";

const page = (phone: boolean) => ({
  pageHeader: null,
  body: <WeekByPersonView {...((phone ? week.mainPhone : week.main) as WeekByPersonViewProps)} />,
});

export const fixture = Object.fromEntries(
  Object.entries(sheet).map(([state, data]) => [
    state,
    { ...data, ...page(state.endsWith("Phone")) },
  ]),
) as Record<keyof typeof sheet, Partial<MoveVisitViewProps>>;
