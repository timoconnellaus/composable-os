// The Gym slice of the gym product (stage 86 Part J, ADR 1080): the day-to-day of the gym floor.
// Its menu is Home, Classes, Members, Programs and Inbox, then Gym settings; a coach sees Classes,
// Members, Programs and My shifts. Equipment's list is set up in Gym settings and its faults are
// Gym's home queue (the owner's answer 1). It holds only what exists today: the Gym step (step 3)
// redesigns its screens. Bookings, Who has what and the logs they list are on their class, their
// program and the person, reached by link and search (U31).
import type { MenuPlace, MenuSlice } from "../../src/product.ts";

export const gymPlaces: MenuPlace[] = [
  {
    key: "classes",
    label: "Classes",
    icon: "calendar-days",
    holds: [
      // The week of classes, each opening its roll (stage 86 step 2, the calendar with its roll).
      { screen: "bookings/timetable", label: "Timetable" },
      { screen: "bookings/classList", label: "Today" },
      { screen: "bookings/desk", label: "Book someone in" },
      { list: "bookings.appointment" },
    ],
  },
  {
    key: "members",
    label: "Members",
    icon: "users",
    // Everyone who trains is a member (the owner's answer 2): the people list, found by name.
    holds: [{ core: "people", label: "Everyone" }],
  },
  {
    key: "programs",
    label: "Programs",
    icon: "dumbbell",
    holds: [
      { list: "programs.program" },
      { screen: "programs/bank" },
      { screen: "programs/builder" },
    ],
  },
  { key: "inbox", label: "Inbox", icon: "inbox", holds: [{ core: "inbox" }] },
  // A coach's own place (ADR 1000): in no owner's menu.
  {
    key: "myShifts",
    label: "My shifts",
    icon: "calendar-clock",
    holds: [
      { screen: "rostering/myShifts" },
      { screen: "rostering/offers", label: "On offer" },
      { screen: "rostering/myTimeOff" },
      { screen: "rostering/myCalendar" },
    ],
  },
];

export const gym: MenuSlice = {
  key: "gym",
  label: "slice.gym",
  icon: "biceps-flexed",
  home: { queue: "equipment.fault" },
  places: ["classes", "members", "programs", "inbox", "myShifts"],
  settings: {
    packs: ["bookings"],
    lists: [
      "bookings.classtype",
      "bookings.room",
      "bookings.coach",
      "bookings.closure",
      "bookings.service",
      "bookings.series",
      "equipment.item",
    ],
  },
};
