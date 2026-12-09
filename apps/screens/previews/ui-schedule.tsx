import { DayHead, PersonBand, VisitChip } from "../../../blocks/ui-schedule/schedule.tsx";

export const width = 640;

export default function Preview() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <DayHead className="min-w-0 flex-1" day="Mon 7 Dec" load="6 classes" />
        <DayHead className="min-w-0 flex-1" today day="Tue 8 Dec" load="7 classes" />
      </div>
      <PersonBand name="Morning" line="18 classes" />
      <div className="flex gap-2">
        <VisitChip
          className="min-w-0 flex-1"
          time="6:00 am"
          what="Gymnastics strength"
          where="Studio 1"
        />
        <VisitChip
          className="min-w-0 flex-1"
          state="done"
          time="7:00 am"
          what="Handstands"
          where="Studio 2"
        />
      </div>
    </div>
  );
}
