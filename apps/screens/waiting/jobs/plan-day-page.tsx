// Plan the day's frames: the generated sample data (plan-day.fixture.ts) with the day drawn by hand
// where the design places it by the clock, one column a person (the owner's day by person), from
// the Jobs previews' day. Runs (the order and the drives between) wait for an operation that plans
// them; a van's run waits for equipment to say which vehicle is with whom.
import { runsOfDay } from "@composable-os/pack-jobs/client";
import { DayDrawing, RunList } from "../../../../packs/jobs/blocks/jobs-schedule/day.tsx";
import { day } from "../../previews/data/jobs.ts";
import { NOW, TIME_ZONE, TODAY } from "../../src/fake.ts";
import { fixture as data } from "./plan-day.fixture.ts";
import type { PlanDayViewProps } from "./plan-day.tsx";

const runs = runsOfDay(day, TODAY);
const now = new Date(`${NOW}Z`).toISOString();
const drawing = <DayDrawing runs={runs} zone={TIME_ZONE} now={now} />;
const drawn = {
  day2: drawing,
  day4: drawing,
  day5: drawing,
  day6: drawing,
  day7: drawing,
  day8: drawing,
  run: <RunList run={runs[0]} zone={TIME_ZONE} now={now} />,
};

export const fixture = Object.fromEntries(
  Object.entries(data).map(([state, d]) => [state, { ...d, ...drawn }]),
) as Record<keyof typeof data, Partial<PlanDayViewProps>>;
