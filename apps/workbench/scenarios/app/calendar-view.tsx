import { useState } from "react";
import {
  type CalendarMode,
  type CalendarSpec,
  CalendarView,
} from "#/components/views/calendar-view";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";
import { OperationError, pending } from "../../src/fake/call-operation.ts";
import {
  classInfo,
  type FakeRecord,
  makeClasses,
  recordList,
  SETTINGS,
  USER_LIST,
} from "./_lists.ts";

function Calendar({ mode = "month" }: { mode?: CalendarMode }) {
  const [current, setMode] = useState<CalendarMode>(mode);
  const spec: CalendarSpec = {
    dateField: "startsAt",
    mode: current,
    cardFields: ["coach", "room"],
  };
  return <CalendarView info={classInfo} spec={spec} onModeChange={setMode} />;
}

function over(classes: readonly FakeRecord[]) {
  return { "settings.get": SETTINGS, "user.list": USER_LIST, "record.list": recordList(classes) };
}

const MARCH = makeClasses({ perDay: 2 });
const BUSY = makeClasses({ perDay: 2, busy: 14 });
const OVER_1000 = makeClasses({ perDay: 40 });
const failed = {
  "settings.get": SETTINGS,
  "user.list": USER_LIST,
  "record.list": new OperationError("internal", "The request timed out after 30 seconds."),
};

export default definePart({
  name: "CalendarView",
  source: "apps/app/src/components/views/calendar-view.tsx",
  category: "Lists and views",
  scenarios: {
    "March, two classes a day": {
      note: "Today is Monday 2 March.",
      render: () => <Calendar />,
      answers: over(MARCH),
    },
    "Empty month": {
      render: () => <Calendar />,
      answers: over([]),
    },
    "Busy day (+N more)": {
      note: "Sixteen classes on the 2nd: three show, the rest behind +13 more.",
      render: () => <Calendar />,
      answers: over(BUSY),
    },
    "Busy day, the rest open": {
      height: 640,
      render: () => (
        <Act steps={[{ click: "button", text: "more" }]}>
          <Calendar />
        </Act>
      ),
      answers: over(BUSY),
    },
    "Over 1,000 in a month": {
      note: "40 classes a day: it reads the first 1,000 and stops, without saying so.",
      render: () => <Calendar />,
      answers: over(OVER_1000),
    },
    "Week, busy Monday": {
      render: () => <Calendar mode="week" />,
      answers: over(BUSY),
    },
    Agenda: {
      render: () => <Calendar mode="agenda" />,
      answers: over(MARCH),
    },
    "Agenda, nothing ahead": {
      render: () => <Calendar mode="agenda" />,
      answers: over([]),
    },
    "A class's Move to date open": {
      height: 520,
      render: () => (
        <Act steps={[{ click: 'button[aria-label$="to another date"]' }]}>
          <Calendar mode="week" />
        </Act>
      ),
      answers: over(MARCH),
    },
    Loading: {
      render: () => <Calendar />,
      answers: { "settings.get": SETTINGS, "user.list": USER_LIST, "record.list": pending() },
    },
    "Failed to load": {
      note: "The read failed: the month shows as empty days.",
      render: () => <Calendar />,
      answers: failed,
    },
    "Agenda failed to load": {
      render: () => <Calendar mode="agenda" />,
      answers: failed,
    },
  },
});
