import { useState } from "react";
import {
  DatePicker,
  DateRangePicker,
  DateTimePicker,
  DateTimeRangePicker,
  TimePicker,
} from "../../../blocks/ui-date-time-picker/date-time-picker.tsx";
import { Label } from "../../../blocks/ui-label/label.tsx";
import { at, dayAfter, TODAY } from "../src/fake.ts";

export const width = 560;

export default function Preview() {
  const [day, setDay] = useState(TODAY);
  const [time, setTime] = useState("18:00");
  const [moment, setMoment] = useState(at("18:00", dayAfter(2)));
  const [days, setDays] = useState({ from: TODAY, to: dayAfter(4) });
  const [session, setSession] = useState({ startsAt: at("18:00"), endsAt: at("19:00") });
  const [leave, setLeave] = useState({ startsAt: "", endsAt: "" });
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Label htmlFor="day">A day</Label>
        <DatePicker id="day" value={day} onValueChange={setDay} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="time">A time</Label>
        <TimePicker id="time" value={time} onValueChange={setTime} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="moment">A day and a time</Label>
        <DateTimePicker id="moment" value={moment} onValueChange={setMoment} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="days">A span of days</Label>
        <DateRangePicker id="days" value={days} onValueChange={setDays} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="session">A start and an end</Label>
        <DateTimeRangePicker
          id="session"
          label="Session"
          value={session}
          onValueChange={({ startsAt, endsAt }) => setSession({ startsAt, endsAt })}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="leave">Whole days, nothing picked yet</Label>
        <DateTimeRangePicker
          id="leave"
          label="Away"
          value={leave}
          onValueChange={({ startsAt, endsAt }) => setLeave({ startsAt, endsAt })}
          defaultAllDay
        />
      </div>
    </div>
  );
}
