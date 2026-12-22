// The timetable changed where it stands: its states for the mockups in .kim/mockups/gym/classes-changes/
// (design/mockups.json).
import type { TimetableBand, TimetableClass, TimetableEditViewProps } from "./timetable-edit.tsx";

const c = (
  id: string,
  time: string,
  what: string,
  bookings: string,
  coach: string,
  state?: TimetableClass["state"],
): TimetableClass => ({ id, time, what, bookings, coach, ...(state ? { state } : {}) });

const days: TimetableEditViewProps["days"] = [
  { id: "mon", day: "Mon 14", load: "4 classes" },
  { id: "tue", day: "Tue 15", load: "4 classes", today: true },
  { id: "wed", day: "Wed 16", load: "Closed", closed: "Closed · staff training" },
  { id: "thu", day: "Thu 17", load: "4 classes" },
  { id: "fri", day: "Fri 18", load: "3 classes" },
  { id: "sat", day: "Sat 19", load: "2 classes" },
];

const bands: TimetableBand[] = [
  {
    id: "am",
    name: "Morning",
    line: "8 classes",
    days: [
      [
        c("m1", "6:00 am", "Bodyweight", "8 of 14", "Tess Walker"),
        c("m2", "9:30 am", "Mobility", "5 of 12", "Rosa Delgado"),
      ],
      [
        c("t1", "6:00 am", "Lift and build", "10 of 14", "Kai Mercer"),
        c("t2", "9:30 am", "Mobility", "3 of 12", "No coach", "attention"),
      ],
      [],
      [
        c("h1", "6:00 am", "Bodyweight", "7 of 14", "Tess Walker"),
        c("h2", "9:30 am", "Mobility", "6 of 12", "Rosa Delgado"),
      ],
      [c("f1", "6:00 am", "Lift and build", "12 of 14", "Kai Mercer")],
      [
        c("s1", "8:00 am", "Handstands", "Full", "Kai Mercer"),
        c("s2", "9:30 am", "Bodyweight", "9 of 14", "No coach", "attention"),
      ],
    ],
  },
  {
    id: "pm",
    name: "Evening",
    line: "6 classes",
    days: [
      [
        c("m3", "5:30 pm", "Handstands", "Full", "Kai Mercer"),
        c("m4", "6:45 pm", "Bodyweight", "11 of 14", "Tess Walker"),
      ],
      [
        c("t3", "5:30 pm", "Lift and build", "9 of 14", "Kai Mercer"),
        c("t4", "6:45 pm", "Mobility", "4 of 12", "Rosa Delgado"),
      ],
      [],
      [
        c("h3", "5:30 pm", "Handstands", "12 of 14", "No coach", "attention"),
        c("h4", "6:45 pm", "Bodyweight", "10 of 14", "Tess Walker"),
      ],
      [
        c("f2", "5:30 pm", "Bodyweight", "6 of 14", "Tess Walker"),
        c("f3", "6:45 pm", "Lift and build", "8 of 14", "Kai Mercer"),
      ],
      [],
    ],
  },
];

const base = { title: "Week of Monday 14 December", days, bands };

export const fixture = {
  bookings: { ...base, line: "bookings" },
  coaches: { ...base, line: "coaches" },
  classMenu: { ...base, line: "bookings", menuOn: "m4" },
  addClass: {
    ...base,
    line: "bookings",
    adding: {
      classType: "Bodyweight",
      repeats: "week",
      days: ["Mon", "Wed", "Fri"],
      date: "Mon 21 Dec",
      starts: "6:45 pm",
      length: "60 min",
      area: "The floor",
      capacity: "14",
      from: "Mon 21 Dec",
      session: "1 · Push and pull",
    },
  },
  addOneOff: {
    ...base,
    line: "bookings",
    adding: {
      classType: "Handstands",
      repeats: "once",
      days: [],
      date: "Sat 19 Dec",
      starts: "11:00 am",
      length: "90 min",
      area: "Rig end",
      capacity: "10",
      from: "",
    },
  },
} satisfies Record<string, TimetableEditViewProps>;
