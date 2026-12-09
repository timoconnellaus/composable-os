// A day of the roster as the design draws it: Monday's three shifts.
import { DayColumn } from "../../../packs/rostering/blocks/rostering-week/parts.tsx";
import { ShiftsSample, WEEK } from "./shell/roster-samples.tsx";

export default function DayColumnPreview() {
  const [day, shifts] = WEEK[0] ?? ["", []];
  return <DayColumn day={day} shifts={<ShiftsSample shifts={shifts} />} />;
}
