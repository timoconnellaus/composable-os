// The sample data of StaffTimetableView's frames (design/apps/gym.figcraft#10150), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { StaffTimetableViewProps } from "../../../../packs/bookings/blocks/bookings-staff-timetable/timetable-view.tsx";

export const fixture = {
  /** Frame 10150. */
  main: {
    title: "Week of Monday 28 December",
    day: "2026-12-08",
    toggleGroupItems: [
      {
        id: "1",
        day: "Mon 7",
        pressed: false,
      },
      {
        id: "2",
        day: "Tue 8",
        pressed: true,
      },
      {
        id: "3",
        day: "Wed 9",
        pressed: false,
      },
      {
        id: "4",
        day: "Thu 10",
        pressed: false,
      },
      {
        id: "5",
        day: "Fri 11",
        pressed: false,
      },
      {
        id: "6",
        day: "Sat 12",
        pressed: false,
      },
    ],
    timeZone: "Australia/Sydney",
    crewWeeks2: [
      {
        id: "1",
        line: "3 classes",
        name: "Morning",
        visitChips: [
          {
            id: "1",
            time: "2026-12-08T06:00:00+11:00",
            what: "Bodyweight",
            where: "13 of 14 came",
            state: "done",
          },
          {
            id: "2",
            time: "2026-12-08T09:30:00+11:00",
            what: "Prehab",
            where: "6 of 10 came",
            state: "done",
          },
          {
            id: "3",
            time: "2026-12-08T10:30:00+11:00",
            what: "Longevity (60+)",
            where: "12 of 12 came",
            state: "done",
          },
        ],
      },
      {
        id: "2",
        line: "4 classes",
        name: "Afternoon and evening",
        visitChips: [
          {
            id: "4",
            time: "2026-12-08T15:30:00+11:00",
            what: "Longevity (60+)",
            where: "7 of 12",
            state: "default",
          },
          {
            id: "5",
            time: "2026-12-08T16:30:00+11:00",
            what: "SPT - Lift & Build",
            where: "3 of 4",
            state: "default",
          },
          {
            id: "6",
            time: "2026-12-08T17:30:00+11:00",
            what: "Handstands",
            where: "8 of 10",
            state: "default",
          },
          {
            id: "7",
            time: "2026-12-08T18:30:00+11:00",
            what: "Lift & Build",
            where: "9 of 14",
            state: "default",
          },
        ],
      },
    ],
    weekStart: "2026-12-07",
    dayHeads: [
      {
        id: "1",
        day: "2026-12-07",
        count: 6,
        today: false,
      },
      {
        id: "2",
        day: "2026-12-08",
        count: 7,
        today: true,
      },
      {
        id: "3",
        day: "2026-12-09",
        count: 6,
        today: false,
      },
      {
        id: "4",
        day: "2026-12-10",
        count: 6,
        today: false,
      },
      {
        id: "5",
        day: "2026-12-11",
        count: 6,
        today: false,
      },
      {
        id: "6",
        day: "2026-12-12",
        count: 3,
        today: false,
      },
    ],
    crewWeeks: [
      {
        id: "1",
        line: "18 classes",
        name: "Morning",
        weekDays: [
          {
            id: "1",
            visitChips: [
              {
                id: "1",
                time: "2026-12-07T06:00:00+11:00",
                what: "Strength & Conditioning",
                where: "12 of 14 came",
                state: "done",
              },
              {
                id: "2",
                time: "2026-12-07T09:30:00+11:00",
                what: "Mobility",
                where: "9 of 14 came",
                state: "done",
              },
              {
                id: "3",
                time: "2026-12-07T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "11 of 12 came",
                state: "done",
              },
            ],
          },
          {
            id: "2",
            visitChips: [
              {
                id: "4",
                time: "2026-12-08T06:00:00+11:00",
                what: "Bodyweight",
                where: "13 of 14 came",
                state: "done",
              },
              {
                id: "5",
                time: "2026-12-08T09:30:00+11:00",
                what: "Prehab",
                where: "6 of 10 came",
                state: "done",
              },
              {
                id: "6",
                time: "2026-12-08T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "12 of 12 came",
                state: "done",
              },
            ],
          },
          {
            id: "3",
            visitChips: [
              {
                id: "7",
                time: "2026-12-09T06:00:00+11:00",
                what: "Strength x Mobility",
                where: "8 of 14",
                state: "default",
              },
              {
                id: "8",
                time: "2026-12-09T09:30:00+11:00",
                what: "Mobility",
                where: "5 of 14",
                state: "default",
              },
              {
                id: "9",
                time: "2026-12-09T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "10 of 12",
                state: "default",
              },
            ],
          },
          {
            id: "4",
            visitChips: [
              {
                id: "10",
                time: "2026-12-10T06:00:00+11:00",
                what: "Bodyweight",
                where: "10 of 14",
                state: "default",
              },
              {
                id: "11",
                time: "2026-12-10T09:30:00+11:00",
                what: "Prehab",
                where: "4 of 10",
                state: "default",
              },
              {
                id: "12",
                time: "2026-12-10T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "9 of 12",
                state: "default",
              },
            ],
          },
          {
            id: "5",
            visitChips: [
              {
                id: "13",
                time: "2026-12-11T06:00:00+11:00",
                what: "Strength & Conditioning",
                where: "7 of 14",
                state: "default",
              },
              {
                id: "14",
                time: "2026-12-11T09:30:00+11:00",
                what: "Handstands",
                where: "6 of 10",
                state: "default",
              },
              {
                id: "15",
                time: "2026-12-11T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "8 of 12",
                state: "default",
              },
            ],
          },
          {
            id: "6",
            visitChips: [
              {
                id: "16",
                time: "2026-12-12T08:00:00+11:00",
                what: "Bodyweight",
                where: "11 of 14",
                state: "default",
              },
              {
                id: "17",
                time: "2026-12-12T09:00:00+11:00",
                what: "Mobility",
                where: "6 of 14",
                state: "default",
              },
              {
                id: "18",
                time: "2026-12-12T10:00:00+11:00",
                what: "Longevity (60+)",
                where: "7 of 12",
                state: "default",
              },
            ],
          },
        ],
      },
      {
        id: "2",
        line: "16 classes",
        name: "Afternoon and evening",
        weekDays: [
          {
            id: "7",
            visitChips: [
              {
                id: "19",
                state: "empty",
              },
              {
                id: "20",
                time: "2026-12-07T16:30:00+11:00",
                what: "SPT - Strength x Mobility",
                where: "4 of 4 came",
                state: "done",
              },
              {
                id: "21",
                time: "2026-12-07T17:30:00+11:00",
                what: "Strength & Conditioning",
                where: "13 of 14 came",
                state: "done",
              },
              {
                id: "22",
                time: "2026-12-07T18:30:00+11:00",
                what: "Mobility",
                where: "10 of 14 came",
                state: "done",
              },
            ],
          },
          {
            id: "8",
            visitChips: [
              {
                id: "23",
                time: "2026-12-08T15:30:00+11:00",
                what: "Longevity (60+)",
                where: "7 of 12",
                state: "default",
              },
              {
                id: "24",
                time: "2026-12-08T16:30:00+11:00",
                what: "SPT - Lift & Build",
                where: "3 of 4",
                state: "default",
              },
              {
                id: "25",
                time: "2026-12-08T17:30:00+11:00",
                what: "Handstands",
                where: "8 of 10",
                state: "default",
              },
              {
                id: "26",
                time: "2026-12-08T18:30:00+11:00",
                what: "Lift & Build",
                where: "9 of 14",
                state: "default",
              },
            ],
          },
          {
            id: "9",
            visitChips: [
              {
                id: "27",
                state: "empty",
              },
              {
                id: "28",
                time: "2026-12-09T16:30:00+11:00",
                what: "SPT - Strength x Mobility",
                where: "4 of 4",
                state: "default",
              },
              {
                id: "29",
                time: "2026-12-09T17:30:00+11:00",
                what: "Bodyweight",
                where: "Full · 2 waiting",
                state: "default",
              },
              {
                id: "30",
                time: "2026-12-09T18:30:00+11:00",
                what: "Spine and Shoulders",
                where: "6 of 14",
                state: "default",
              },
            ],
          },
          {
            id: "10",
            visitChips: [
              {
                id: "31",
                state: "empty",
              },
              {
                id: "32",
                time: "2026-12-10T16:30:00+11:00",
                what: "SPT - Lift & Build",
                where: "2 of 4",
                state: "default",
              },
              {
                id: "33",
                time: "2026-12-10T17:30:00+11:00",
                what: "Strength & Conditioning",
                where: "11 of 14",
                state: "default",
              },
              {
                id: "34",
                time: "2026-12-10T18:30:00+11:00",
                what: "Mobility",
                where: "3 of 14",
                state: "default",
              },
            ],
          },
          {
            id: "11",
            visitChips: [
              {
                id: "35",
                time: "2026-12-11T15:30:00+11:00",
                what: "Longevity (60+)",
                where: "5 of 12",
                state: "default",
              },
              {
                id: "36",
                time: "2026-12-11T16:30:00+11:00",
                what: "SPT - Strength x Mobility",
                where: "3 of 4",
                state: "default",
              },
              {
                id: "37",
                time: "2026-12-11T17:30:00+11:00",
                what: "Bodyweight",
                where: "6 of 14",
                state: "default",
              },
              {
                id: "38",
                state: "empty",
              },
            ],
          },
          {
            id: "12",
            visitChips: [],
          },
        ],
      },
    ],
  },
  /** Frame 16465. */
  mainPhone: {
    title: "Week of Monday 28 December",
    weekStart: "2026-12-07",
    dayHeads: [
      {
        id: "1",
        day: "2026-12-07",
        count: 6,
        today: false,
      },
      {
        id: "2",
        day: "2026-12-08",
        count: 7,
        today: true,
      },
      {
        id: "3",
        day: "2026-12-09",
        count: 6,
        today: false,
      },
      {
        id: "4",
        day: "2026-12-10",
        count: 6,
        today: false,
      },
      {
        id: "5",
        day: "2026-12-11",
        count: 6,
        today: false,
      },
      {
        id: "6",
        day: "2026-12-12",
        count: 3,
        today: false,
      },
    ],
    timeZone: "Australia/Sydney",
    crewWeeks: [
      {
        id: "1",
        line: "18 classes",
        name: "Morning",
        weekDays: [
          {
            id: "1",
            visitChips: [
              {
                id: "1",
                time: "2026-12-07T06:00:00+11:00",
                what: "Strength & Conditioning",
                where: "12 of 14 came",
                state: "done",
              },
              {
                id: "2",
                time: "2026-12-07T09:30:00+11:00",
                what: "Mobility",
                where: "9 of 14 came",
                state: "done",
              },
              {
                id: "3",
                time: "2026-12-07T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "11 of 12 came",
                state: "done",
              },
            ],
          },
          {
            id: "2",
            visitChips: [
              {
                id: "4",
                time: "2026-12-08T06:00:00+11:00",
                what: "Bodyweight",
                where: "13 of 14 came",
                state: "done",
              },
              {
                id: "5",
                time: "2026-12-08T09:30:00+11:00",
                what: "Prehab",
                where: "6 of 10 came",
                state: "done",
              },
              {
                id: "6",
                time: "2026-12-08T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "12 of 12 came",
                state: "done",
              },
            ],
          },
          {
            id: "3",
            visitChips: [
              {
                id: "7",
                time: "2026-12-09T06:00:00+11:00",
                what: "Strength x Mobility",
                where: "8 of 14",
                state: "default",
              },
              {
                id: "8",
                time: "2026-12-09T09:30:00+11:00",
                what: "Mobility",
                where: "5 of 14",
                state: "default",
              },
              {
                id: "9",
                time: "2026-12-09T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "10 of 12",
                state: "default",
              },
            ],
          },
          {
            id: "4",
            visitChips: [
              {
                id: "10",
                time: "2026-12-10T06:00:00+11:00",
                what: "Bodyweight",
                where: "10 of 14",
                state: "default",
              },
              {
                id: "11",
                time: "2026-12-10T09:30:00+11:00",
                what: "Prehab",
                where: "4 of 10",
                state: "default",
              },
              {
                id: "12",
                time: "2026-12-10T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "9 of 12",
                state: "default",
              },
            ],
          },
          {
            id: "5",
            visitChips: [
              {
                id: "13",
                time: "2026-12-11T06:00:00+11:00",
                what: "Strength & Conditioning",
                where: "7 of 14",
                state: "default",
              },
              {
                id: "14",
                time: "2026-12-11T09:30:00+11:00",
                what: "Handstands",
                where: "6 of 10",
                state: "default",
              },
              {
                id: "15",
                time: "2026-12-11T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "8 of 12",
                state: "default",
              },
            ],
          },
          {
            id: "6",
            visitChips: [
              {
                id: "16",
                time: "2026-12-12T08:00:00+11:00",
                what: "Bodyweight",
                where: "11 of 14",
                state: "default",
              },
              {
                id: "17",
                time: "2026-12-12T09:00:00+11:00",
                what: "Mobility",
                where: "6 of 14",
                state: "default",
              },
              {
                id: "18",
                time: "2026-12-12T10:00:00+11:00",
                what: "Longevity (60+)",
                where: "7 of 12",
                state: "default",
              },
            ],
          },
        ],
      },
      {
        id: "2",
        line: "16 classes",
        name: "Afternoon and evening",
        weekDays: [
          {
            id: "7",
            visitChips: [
              {
                id: "19",
                state: "empty",
              },
              {
                id: "20",
                time: "2026-12-07T16:30:00+11:00",
                what: "SPT - Strength x Mobility",
                where: "4 of 4 came",
                state: "done",
              },
              {
                id: "21",
                time: "2026-12-07T17:30:00+11:00",
                what: "Strength & Conditioning",
                where: "13 of 14 came",
                state: "done",
              },
              {
                id: "22",
                time: "2026-12-07T18:30:00+11:00",
                what: "Mobility",
                where: "10 of 14 came",
                state: "done",
              },
            ],
          },
          {
            id: "8",
            visitChips: [
              {
                id: "23",
                time: "2026-12-08T15:30:00+11:00",
                what: "Longevity (60+)",
                where: "7 of 12",
                state: "default",
              },
              {
                id: "24",
                time: "2026-12-08T16:30:00+11:00",
                what: "SPT - Lift & Build",
                where: "3 of 4",
                state: "default",
              },
              {
                id: "25",
                time: "2026-12-08T17:30:00+11:00",
                what: "Handstands",
                where: "8 of 10",
                state: "default",
              },
              {
                id: "26",
                time: "2026-12-08T18:30:00+11:00",
                what: "Lift & Build",
                where: "9 of 14",
                state: "default",
              },
            ],
          },
          {
            id: "9",
            visitChips: [
              {
                id: "27",
                state: "empty",
              },
              {
                id: "28",
                time: "2026-12-09T16:30:00+11:00",
                what: "SPT - Strength x Mobility",
                where: "4 of 4",
                state: "default",
              },
              {
                id: "29",
                time: "2026-12-09T17:30:00+11:00",
                what: "Bodyweight",
                where: "Full · 2 waiting",
                state: "default",
              },
              {
                id: "30",
                time: "2026-12-09T18:30:00+11:00",
                what: "Spine and Shoulders",
                where: "6 of 14",
                state: "default",
              },
            ],
          },
          {
            id: "10",
            visitChips: [
              {
                id: "31",
                state: "empty",
              },
              {
                id: "32",
                time: "2026-12-10T16:30:00+11:00",
                what: "SPT - Lift & Build",
                where: "2 of 4",
                state: "default",
              },
              {
                id: "33",
                time: "2026-12-10T17:30:00+11:00",
                what: "Strength & Conditioning",
                where: "11 of 14",
                state: "default",
              },
              {
                id: "34",
                time: "2026-12-10T18:30:00+11:00",
                what: "Mobility",
                where: "3 of 14",
                state: "default",
              },
            ],
          },
          {
            id: "11",
            visitChips: [
              {
                id: "35",
                time: "2026-12-11T15:30:00+11:00",
                what: "Longevity (60+)",
                where: "5 of 12",
                state: "default",
              },
              {
                id: "36",
                time: "2026-12-11T16:30:00+11:00",
                what: "SPT - Strength x Mobility",
                where: "3 of 4",
                state: "default",
              },
              {
                id: "37",
                time: "2026-12-11T17:30:00+11:00",
                what: "Bodyweight",
                where: "6 of 14",
                state: "default",
              },
              {
                id: "38",
                state: "empty",
              },
            ],
          },
          {
            id: "12",
            visitChips: [],
          },
        ],
      },
    ],
    day: "2026-12-08",
    toggleGroupItems: [
      {
        id: "1",
        day: "Mon 7",
        pressed: false,
      },
      {
        id: "2",
        day: "Tue 8",
        pressed: true,
      },
      {
        id: "3",
        day: "Wed 9",
        pressed: false,
      },
      {
        id: "4",
        day: "Thu 10",
        pressed: false,
      },
      {
        id: "5",
        day: "Fri 11",
        pressed: false,
      },
      {
        id: "6",
        day: "Sat 12",
        pressed: false,
      },
    ],
    crewWeeks2: [
      {
        id: "1",
        line: "3 classes",
        name: "Morning",
        visitChips: [
          {
            id: "1",
            time: "2026-12-08T06:00:00+11:00",
            what: "Bodyweight",
            where: "13 of 14 came",
            state: "done",
          },
          {
            id: "2",
            time: "2026-12-08T09:30:00+11:00",
            what: "Prehab",
            where: "6 of 10 came",
            state: "done",
          },
          {
            id: "3",
            time: "2026-12-08T10:30:00+11:00",
            what: "Longevity (60+)",
            where: "12 of 12 came",
            state: "done",
          },
        ],
      },
      {
        id: "2",
        line: "4 classes",
        name: "Afternoon and evening",
        visitChips: [
          {
            id: "4",
            time: "2026-12-08T15:30:00+11:00",
            what: "Longevity (60+)",
            where: "7 of 12",
            state: "default",
          },
          {
            id: "5",
            time: "2026-12-08T16:30:00+11:00",
            what: "SPT - Lift & Build",
            where: "3 of 4",
            state: "default",
          },
          {
            id: "6",
            time: "2026-12-08T17:30:00+11:00",
            what: "Handstands",
            where: "8 of 10",
            state: "default",
          },
          {
            id: "7",
            time: "2026-12-08T18:30:00+11:00",
            what: "Lift & Build",
            where: "9 of 14",
            state: "default",
          },
        ],
      },
    ],
  },
  /** Frame 17536. */
  empty: {
    day: "2026-12-08",
    toggleGroupItems: [
      {
        id: "1",
        day: "Mon 7",
        pressed: false,
      },
      {
        id: "2",
        day: "Tue 8",
        pressed: true,
      },
      {
        id: "3",
        day: "Wed 9",
        pressed: false,
      },
      {
        id: "4",
        day: "Thu 10",
        pressed: false,
      },
      {
        id: "5",
        day: "Fri 11",
        pressed: false,
      },
      {
        id: "6",
        day: "Sat 12",
        pressed: false,
      },
    ],
    timeZone: "Australia/Sydney",
    crewWeeks2: [
      {
        id: "1",
        line: "3 classes",
        name: "Morning",
        visitChips: [
          {
            id: "1",
            time: "2026-12-08T06:00:00+11:00",
            what: "Bodyweight",
            where: "13 of 14 came",
            state: "done",
          },
          {
            id: "2",
            time: "2026-12-08T09:30:00+11:00",
            what: "Prehab",
            where: "6 of 10 came",
            state: "done",
          },
          {
            id: "3",
            time: "2026-12-08T10:30:00+11:00",
            what: "Longevity (60+)",
            where: "12 of 12 came",
            state: "done",
          },
        ],
      },
      {
        id: "2",
        line: "4 classes",
        name: "Afternoon and evening",
        visitChips: [
          {
            id: "4",
            time: "2026-12-08T15:30:00+11:00",
            what: "Longevity (60+)",
            where: "7 of 12",
            state: "default",
          },
          {
            id: "5",
            time: "2026-12-08T16:30:00+11:00",
            what: "SPT - Lift & Build",
            where: "3 of 4",
            state: "default",
          },
          {
            id: "6",
            time: "2026-12-08T17:30:00+11:00",
            what: "Handstands",
            where: "8 of 10",
            state: "default",
          },
          {
            id: "7",
            time: "2026-12-08T18:30:00+11:00",
            what: "Lift & Build",
            where: "9 of 14",
            state: "default",
          },
        ],
      },
    ],
    weekStart: "2026-12-07",
    dayHeads: [
      {
        id: "1",
        day: "2026-12-07",
        count: 6,
        today: false,
      },
      {
        id: "2",
        day: "2026-12-08",
        count: 7,
        today: true,
      },
      {
        id: "3",
        day: "2026-12-09",
        count: 6,
        today: false,
      },
      {
        id: "4",
        day: "2026-12-10",
        count: 6,
        today: false,
      },
      {
        id: "5",
        day: "2026-12-11",
        count: 6,
        today: false,
      },
      {
        id: "6",
        day: "2026-12-12",
        count: 3,
        today: false,
      },
    ],
    crewWeeks: [
      {
        id: "1",
        line: "18 classes",
        name: "Morning",
        weekDays: [
          {
            id: "1",
            visitChips: [
              {
                id: "1",
                time: "2026-12-07T06:00:00+11:00",
                what: "Strength & Conditioning",
                where: "12 of 14 came",
                state: "done",
              },
              {
                id: "2",
                time: "2026-12-07T09:30:00+11:00",
                what: "Mobility",
                where: "9 of 14 came",
                state: "done",
              },
              {
                id: "3",
                time: "2026-12-07T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "11 of 12 came",
                state: "done",
              },
            ],
          },
          {
            id: "2",
            visitChips: [
              {
                id: "4",
                time: "2026-12-08T06:00:00+11:00",
                what: "Bodyweight",
                where: "13 of 14 came",
                state: "done",
              },
              {
                id: "5",
                time: "2026-12-08T09:30:00+11:00",
                what: "Prehab",
                where: "6 of 10 came",
                state: "done",
              },
              {
                id: "6",
                time: "2026-12-08T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "12 of 12 came",
                state: "done",
              },
            ],
          },
          {
            id: "3",
            visitChips: [
              {
                id: "7",
                time: "2026-12-09T06:00:00+11:00",
                what: "Strength x Mobility",
                where: "8 of 14",
                state: "default",
              },
              {
                id: "8",
                time: "2026-12-09T09:30:00+11:00",
                what: "Mobility",
                where: "5 of 14",
                state: "default",
              },
              {
                id: "9",
                time: "2026-12-09T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "10 of 12",
                state: "default",
              },
            ],
          },
          {
            id: "4",
            visitChips: [
              {
                id: "10",
                time: "2026-12-10T06:00:00+11:00",
                what: "Bodyweight",
                where: "10 of 14",
                state: "default",
              },
              {
                id: "11",
                time: "2026-12-10T09:30:00+11:00",
                what: "Prehab",
                where: "4 of 10",
                state: "default",
              },
              {
                id: "12",
                time: "2026-12-10T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "9 of 12",
                state: "default",
              },
            ],
          },
          {
            id: "5",
            visitChips: [
              {
                id: "13",
                time: "2026-12-11T06:00:00+11:00",
                what: "Strength & Conditioning",
                where: "7 of 14",
                state: "default",
              },
              {
                id: "14",
                time: "2026-12-11T09:30:00+11:00",
                what: "Handstands",
                where: "6 of 10",
                state: "default",
              },
              {
                id: "15",
                time: "2026-12-11T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "8 of 12",
                state: "default",
              },
            ],
          },
          {
            id: "6",
            visitChips: [
              {
                id: "16",
                time: "2026-12-12T08:00:00+11:00",
                what: "Bodyweight",
                where: "11 of 14",
                state: "default",
              },
              {
                id: "17",
                time: "2026-12-12T09:00:00+11:00",
                what: "Mobility",
                where: "6 of 14",
                state: "default",
              },
              {
                id: "18",
                time: "2026-12-12T10:00:00+11:00",
                what: "Longevity (60+)",
                where: "7 of 12",
                state: "default",
              },
            ],
          },
        ],
      },
      {
        id: "2",
        line: "16 classes",
        name: "Afternoon and evening",
        weekDays: [
          {
            id: "7",
            visitChips: [
              {
                id: "19",
                state: "empty",
              },
              {
                id: "20",
                time: "2026-12-07T16:30:00+11:00",
                what: "SPT - Strength x Mobility",
                where: "4 of 4 came",
                state: "done",
              },
              {
                id: "21",
                time: "2026-12-07T17:30:00+11:00",
                what: "Strength & Conditioning",
                where: "13 of 14 came",
                state: "done",
              },
              {
                id: "22",
                time: "2026-12-07T18:30:00+11:00",
                what: "Mobility",
                where: "10 of 14 came",
                state: "done",
              },
            ],
          },
          {
            id: "8",
            visitChips: [
              {
                id: "23",
                time: "2026-12-08T15:30:00+11:00",
                what: "Longevity (60+)",
                where: "7 of 12",
                state: "default",
              },
              {
                id: "24",
                time: "2026-12-08T16:30:00+11:00",
                what: "SPT - Lift & Build",
                where: "3 of 4",
                state: "default",
              },
              {
                id: "25",
                time: "2026-12-08T17:30:00+11:00",
                what: "Handstands",
                where: "8 of 10",
                state: "default",
              },
              {
                id: "26",
                time: "2026-12-08T18:30:00+11:00",
                what: "Lift & Build",
                where: "9 of 14",
                state: "default",
              },
            ],
          },
          {
            id: "9",
            visitChips: [
              {
                id: "27",
                state: "empty",
              },
              {
                id: "28",
                time: "2026-12-09T16:30:00+11:00",
                what: "SPT - Strength x Mobility",
                where: "4 of 4",
                state: "default",
              },
              {
                id: "29",
                time: "2026-12-09T17:30:00+11:00",
                what: "Bodyweight",
                where: "Full · 2 waiting",
                state: "default",
              },
              {
                id: "30",
                time: "2026-12-09T18:30:00+11:00",
                what: "Spine and Shoulders",
                where: "6 of 14",
                state: "default",
              },
            ],
          },
          {
            id: "10",
            visitChips: [
              {
                id: "31",
                state: "empty",
              },
              {
                id: "32",
                time: "2026-12-10T16:30:00+11:00",
                what: "SPT - Lift & Build",
                where: "2 of 4",
                state: "default",
              },
              {
                id: "33",
                time: "2026-12-10T17:30:00+11:00",
                what: "Strength & Conditioning",
                where: "11 of 14",
                state: "default",
              },
              {
                id: "34",
                time: "2026-12-10T18:30:00+11:00",
                what: "Mobility",
                where: "3 of 14",
                state: "default",
              },
            ],
          },
          {
            id: "11",
            visitChips: [
              {
                id: "35",
                time: "2026-12-11T15:30:00+11:00",
                what: "Longevity (60+)",
                where: "5 of 12",
                state: "default",
              },
              {
                id: "36",
                time: "2026-12-11T16:30:00+11:00",
                what: "SPT - Strength x Mobility",
                where: "3 of 4",
                state: "default",
              },
              {
                id: "37",
                time: "2026-12-11T17:30:00+11:00",
                what: "Bodyweight",
                where: "6 of 14",
                state: "default",
              },
              {
                id: "38",
                state: "empty",
              },
            ],
          },
          {
            id: "12",
            visitChips: [],
          },
        ],
      },
    ],
    title: "Week of Monday 28 December",
    empty: true,
  },
  /** Frame 19153. */
  emptyPhone: {
    day: "2026-12-08",
    toggleGroupItems: [
      {
        id: "1",
        day: "Mon 7",
        pressed: false,
      },
      {
        id: "2",
        day: "Tue 8",
        pressed: true,
      },
      {
        id: "3",
        day: "Wed 9",
        pressed: false,
      },
      {
        id: "4",
        day: "Thu 10",
        pressed: false,
      },
      {
        id: "5",
        day: "Fri 11",
        pressed: false,
      },
      {
        id: "6",
        day: "Sat 12",
        pressed: false,
      },
    ],
    timeZone: "Australia/Sydney",
    crewWeeks2: [
      {
        id: "1",
        line: "3 classes",
        name: "Morning",
        visitChips: [
          {
            id: "1",
            time: "2026-12-08T06:00:00+11:00",
            what: "Bodyweight",
            where: "13 of 14 came",
            state: "done",
          },
          {
            id: "2",
            time: "2026-12-08T09:30:00+11:00",
            what: "Prehab",
            where: "6 of 10 came",
            state: "done",
          },
          {
            id: "3",
            time: "2026-12-08T10:30:00+11:00",
            what: "Longevity (60+)",
            where: "12 of 12 came",
            state: "done",
          },
        ],
      },
      {
        id: "2",
        line: "4 classes",
        name: "Afternoon and evening",
        visitChips: [
          {
            id: "4",
            time: "2026-12-08T15:30:00+11:00",
            what: "Longevity (60+)",
            where: "7 of 12",
            state: "default",
          },
          {
            id: "5",
            time: "2026-12-08T16:30:00+11:00",
            what: "SPT - Lift & Build",
            where: "3 of 4",
            state: "default",
          },
          {
            id: "6",
            time: "2026-12-08T17:30:00+11:00",
            what: "Handstands",
            where: "8 of 10",
            state: "default",
          },
          {
            id: "7",
            time: "2026-12-08T18:30:00+11:00",
            what: "Lift & Build",
            where: "9 of 14",
            state: "default",
          },
        ],
      },
    ],
    weekStart: "2026-12-07",
    dayHeads: [
      {
        id: "1",
        day: "2026-12-07",
        count: 6,
        today: false,
      },
      {
        id: "2",
        day: "2026-12-08",
        count: 7,
        today: true,
      },
      {
        id: "3",
        day: "2026-12-09",
        count: 6,
        today: false,
      },
      {
        id: "4",
        day: "2026-12-10",
        count: 6,
        today: false,
      },
      {
        id: "5",
        day: "2026-12-11",
        count: 6,
        today: false,
      },
      {
        id: "6",
        day: "2026-12-12",
        count: 3,
        today: false,
      },
    ],
    crewWeeks: [
      {
        id: "1",
        line: "18 classes",
        name: "Morning",
        weekDays: [
          {
            id: "1",
            visitChips: [
              {
                id: "1",
                time: "2026-12-07T06:00:00+11:00",
                what: "Strength & Conditioning",
                where: "12 of 14 came",
                state: "done",
              },
              {
                id: "2",
                time: "2026-12-07T09:30:00+11:00",
                what: "Mobility",
                where: "9 of 14 came",
                state: "done",
              },
              {
                id: "3",
                time: "2026-12-07T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "11 of 12 came",
                state: "done",
              },
            ],
          },
          {
            id: "2",
            visitChips: [
              {
                id: "4",
                time: "2026-12-08T06:00:00+11:00",
                what: "Bodyweight",
                where: "13 of 14 came",
                state: "done",
              },
              {
                id: "5",
                time: "2026-12-08T09:30:00+11:00",
                what: "Prehab",
                where: "6 of 10 came",
                state: "done",
              },
              {
                id: "6",
                time: "2026-12-08T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "12 of 12 came",
                state: "done",
              },
            ],
          },
          {
            id: "3",
            visitChips: [
              {
                id: "7",
                time: "2026-12-09T06:00:00+11:00",
                what: "Strength x Mobility",
                where: "8 of 14",
                state: "default",
              },
              {
                id: "8",
                time: "2026-12-09T09:30:00+11:00",
                what: "Mobility",
                where: "5 of 14",
                state: "default",
              },
              {
                id: "9",
                time: "2026-12-09T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "10 of 12",
                state: "default",
              },
            ],
          },
          {
            id: "4",
            visitChips: [
              {
                id: "10",
                time: "2026-12-10T06:00:00+11:00",
                what: "Bodyweight",
                where: "10 of 14",
                state: "default",
              },
              {
                id: "11",
                time: "2026-12-10T09:30:00+11:00",
                what: "Prehab",
                where: "4 of 10",
                state: "default",
              },
              {
                id: "12",
                time: "2026-12-10T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "9 of 12",
                state: "default",
              },
            ],
          },
          {
            id: "5",
            visitChips: [
              {
                id: "13",
                time: "2026-12-11T06:00:00+11:00",
                what: "Strength & Conditioning",
                where: "7 of 14",
                state: "default",
              },
              {
                id: "14",
                time: "2026-12-11T09:30:00+11:00",
                what: "Handstands",
                where: "6 of 10",
                state: "default",
              },
              {
                id: "15",
                time: "2026-12-11T10:30:00+11:00",
                what: "Longevity (60+)",
                where: "8 of 12",
                state: "default",
              },
            ],
          },
          {
            id: "6",
            visitChips: [
              {
                id: "16",
                time: "2026-12-12T08:00:00+11:00",
                what: "Bodyweight",
                where: "11 of 14",
                state: "default",
              },
              {
                id: "17",
                time: "2026-12-12T09:00:00+11:00",
                what: "Mobility",
                where: "6 of 14",
                state: "default",
              },
              {
                id: "18",
                time: "2026-12-12T10:00:00+11:00",
                what: "Longevity (60+)",
                where: "7 of 12",
                state: "default",
              },
            ],
          },
        ],
      },
      {
        id: "2",
        line: "16 classes",
        name: "Afternoon and evening",
        weekDays: [
          {
            id: "7",
            visitChips: [
              {
                id: "19",
                state: "empty",
              },
              {
                id: "20",
                time: "2026-12-07T16:30:00+11:00",
                what: "SPT - Strength x Mobility",
                where: "4 of 4 came",
                state: "done",
              },
              {
                id: "21",
                time: "2026-12-07T17:30:00+11:00",
                what: "Strength & Conditioning",
                where: "13 of 14 came",
                state: "done",
              },
              {
                id: "22",
                time: "2026-12-07T18:30:00+11:00",
                what: "Mobility",
                where: "10 of 14 came",
                state: "done",
              },
            ],
          },
          {
            id: "8",
            visitChips: [
              {
                id: "23",
                time: "2026-12-08T15:30:00+11:00",
                what: "Longevity (60+)",
                where: "7 of 12",
                state: "default",
              },
              {
                id: "24",
                time: "2026-12-08T16:30:00+11:00",
                what: "SPT - Lift & Build",
                where: "3 of 4",
                state: "default",
              },
              {
                id: "25",
                time: "2026-12-08T17:30:00+11:00",
                what: "Handstands",
                where: "8 of 10",
                state: "default",
              },
              {
                id: "26",
                time: "2026-12-08T18:30:00+11:00",
                what: "Lift & Build",
                where: "9 of 14",
                state: "default",
              },
            ],
          },
          {
            id: "9",
            visitChips: [
              {
                id: "27",
                state: "empty",
              },
              {
                id: "28",
                time: "2026-12-09T16:30:00+11:00",
                what: "SPT - Strength x Mobility",
                where: "4 of 4",
                state: "default",
              },
              {
                id: "29",
                time: "2026-12-09T17:30:00+11:00",
                what: "Bodyweight",
                where: "Full · 2 waiting",
                state: "default",
              },
              {
                id: "30",
                time: "2026-12-09T18:30:00+11:00",
                what: "Spine and Shoulders",
                where: "6 of 14",
                state: "default",
              },
            ],
          },
          {
            id: "10",
            visitChips: [
              {
                id: "31",
                state: "empty",
              },
              {
                id: "32",
                time: "2026-12-10T16:30:00+11:00",
                what: "SPT - Lift & Build",
                where: "2 of 4",
                state: "default",
              },
              {
                id: "33",
                time: "2026-12-10T17:30:00+11:00",
                what: "Strength & Conditioning",
                where: "11 of 14",
                state: "default",
              },
              {
                id: "34",
                time: "2026-12-10T18:30:00+11:00",
                what: "Mobility",
                where: "3 of 14",
                state: "default",
              },
            ],
          },
          {
            id: "11",
            visitChips: [
              {
                id: "35",
                time: "2026-12-11T15:30:00+11:00",
                what: "Longevity (60+)",
                where: "5 of 12",
                state: "default",
              },
              {
                id: "36",
                time: "2026-12-11T16:30:00+11:00",
                what: "SPT - Strength x Mobility",
                where: "3 of 4",
                state: "default",
              },
              {
                id: "37",
                time: "2026-12-11T17:30:00+11:00",
                what: "Bodyweight",
                where: "6 of 14",
                state: "default",
              },
              {
                id: "38",
                state: "empty",
              },
            ],
          },
          {
            id: "12",
            visitChips: [],
          },
        ],
      },
    ],
    title: "Week of 28 Dec",
    empty: true,
  },
} satisfies Record<string, Partial<StaffTimetableViewProps>>;
