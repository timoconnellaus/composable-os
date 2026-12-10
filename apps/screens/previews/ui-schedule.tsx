import { DayHead, RunHead } from "../../../blocks/ui-schedule/schedule.tsx";

export const width = 640;

export default function Preview() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start gap-2">
        <DayHead className="min-w-0 flex-1" day="Mon 7 Dec" load="11 visits" />
        <DayHead className="min-w-0 flex-1" today day="Tue 8 Dec" load="11 visits" />
        <DayHead className="min-w-0 flex-1" day="Wed 9 Dec" load="8 visits" />
      </div>
      <RunHead
        van="Van 1"
        crew="Sam Example"
        licence="Plumber, gasfitter"
        start="Leaves the warehouse at 7:00 am"
        hasSum
        sum="5 visits · 1 h 10 min driving"
      />
    </div>
  );
}
