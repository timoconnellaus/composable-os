import { DayHead, PersonBand, VisitChip } from "../../../blocks/ui-schedule/schedule.tsx";
import { CrewWeek, WeekDay, WeekDays, WeekHead } from "../../../blocks/ui-week/week.tsx";

export const width = 640;

const days = [
  { id: "mon", day: "Mon 7 Dec", load: "3 visits" },
  { id: "tue", day: "Tue 8 Dec", load: "2 visits", today: true },
  { id: "wed", day: "Wed 9 Dec", load: "1 visit" },
];

export default function Preview() {
  return (
    <div className="flex flex-col">
      <WeekHead
        className="self-stretch *:self-stretch w-auto"
        content={days.map((d) => (
          <DayHead
            key={d.id}
            className="min-w-0 flex-1"
            today={d.today}
            day={d.day}
            load={d.load}
          />
        ))}
      />
      <CrewWeek
        className="self-stretch *:self-stretch w-auto"
        content={
          <>
            <PersonBand name="Sam Example" line="Plumber · 38 h this week" />
            <WeekDays
              className="self-stretch *:self-stretch w-auto"
              content={days.map((d) => (
                <WeekDay
                  key={d.id}
                  className="min-w-0 flex-1 *:self-stretch"
                  content={
                    d.id === "wed" ? (
                      <VisitChip state="away" what="On leave" hasWhat />
                    ) : (
                      <VisitChip time="7:00 am – 3:30 pm" where="Sampletown" what="Day shift" />
                    )
                  }
                />
              ))}
            />
          </>
        }
      />
    </div>
  );
}
