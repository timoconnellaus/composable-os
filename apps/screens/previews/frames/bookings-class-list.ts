// The sample data of ClassListView's frames (design/apps/gym.figcraft#16940), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ClassListViewProps } from "../../../../packs/bookings/blocks/bookings-class-list/class-list-view.tsx";

export const fixture = {
  main: {
    summary: "Wed 9 Dec, 5:30 to 6:30 pm · Tess Walker",
    title: "Bodyweight",
    count: 8,
    queueGroups: [
      {
        id: "1",
        count: 14,
        label: "Booked",
        workRows: [
          {
            id: "1",
            fact1: "The Athlete",
            title: "Aroha Ngata",
            divider: false,
          },
          {
            id: "2",
            fact1: "The Master",
            title: "Ben Castellano",
            divider: true,
          },
          {
            id: "3",
            fact1: "The Athlete",
            title: "Callum Reid",
            divider: true,
          },
          {
            id: "4",
            fact1: "The Mover · 1 of 2 classes left this week",
            title: "Dimitra Papadakis",
            divider: true,
          },
          {
            id: "5",
            fact1: "The Master",
            title: "Elena Marchetti-Fitzgerald",
            divider: true,
          },
          {
            id: "6",
            fact1: "The Athlete",
            title: "Farid Haddad",
            divider: true,
          },
          {
            id: "7",
            fact1: "21 Day Reset · day 9",
            title: "Georgia Whitlam",
            divider: true,
          },
          {
            id: "8",
            fact1: "The Athlete",
            title: "Hamish Doyle",
            divider: true,
          },
          {
            id: "9",
            fact1: "The Mover · last class this week",
            title: "Imogen Brandt",
            divider: true,
          },
          {
            id: "10",
            fact1: "The Master",
            title: "Jarrah Simmons",
            divider: true,
          },
          {
            id: "11",
            fact1: "The Athlete",
            title: "Kirra Thompson",
            divider: true,
          },
          {
            id: "12",
            fact1: "The Athlete",
            title: "Lachlan O'Brien",
            divider: true,
          },
          {
            id: "13",
            fact1: "The Master",
            title: "Mei-Ling Zhou",
            divider: true,
          },
          {
            id: "14",
            fact1: "The Athlete",
            title: "Noah Petrovic",
            divider: true,
          },
        ],
      },
      {
        id: "2",
        count: 2,
        label: "Waitlist",
        workRows: [
          {
            id: "15",
            fact1: "1st · The Master",
            title: "Priya Raman",
            divider: false,
          },
          {
            id: "16",
            fact1: "2nd · The Athlete",
            title: "Nina Kowalski",
            divider: true,
          },
        ],
      },
    ],
    fields: [
      {
        id: "1",
        name: "Aroha Ngata",
        line: "The Athlete · 5:14 pm",
        checked: true,
      },
      {
        id: "2",
        name: "Callum Reid",
        line: "The Athlete",
        checked: false,
      },
      {
        id: "3",
        name: "Imogen Brandt",
        line: "The Mover",
        checked: false,
      },
      {
        id: "4",
        name: "Mei-Ling Zhou",
        line: "The Master · 5:17 pm",
        checked: true,
      },
      {
        id: "5",
        name: "Nina Kowalski",
        line: "The Athlete",
        checked: false,
      },
      {
        id: "6",
        name: "Noah Petrovic",
        line: "The Athlete",
        checked: false,
      },
      {
        id: "7",
        name: "Jarrah Simmons",
        line: "The Master",
        checked: false,
      },
      {
        id: "8",
        name: "Tom Ferreira",
        line: "21 Day Reset · 5:20 pm",
        checked: true,
      },
    ],
  },
  checkIn: {
    summary: "Today, 5:30 to 6:30 pm · Kai Mercer",
    title: "Handstands",
    queueGroups: [
      {
        id: "1",
        count: 14,
        label: "Booked",
        workRows: [
          {
            id: "1",
            fact1: "The Athlete",
            title: "Aroha Ngata",
            divider: false,
          },
          {
            id: "2",
            fact1: "The Master",
            title: "Ben Castellano",
            divider: true,
          },
          {
            id: "3",
            fact1: "The Athlete",
            title: "Callum Reid",
            divider: true,
          },
          {
            id: "4",
            fact1: "The Mover · 1 of 2 classes left this week",
            title: "Dimitra Papadakis",
            divider: true,
          },
          {
            id: "5",
            fact1: "The Master",
            title: "Elena Marchetti-Fitzgerald",
            divider: true,
          },
          {
            id: "6",
            fact1: "The Athlete",
            title: "Farid Haddad",
            divider: true,
          },
          {
            id: "7",
            fact1: "21 Day Reset · day 9",
            title: "Georgia Whitlam",
            divider: true,
          },
          {
            id: "8",
            fact1: "The Athlete",
            title: "Hamish Doyle",
            divider: true,
          },
          {
            id: "9",
            fact1: "The Mover · last class this week",
            title: "Imogen Brandt",
            divider: true,
          },
          {
            id: "10",
            fact1: "The Master",
            title: "Jarrah Simmons",
            divider: true,
          },
          {
            id: "11",
            fact1: "The Athlete",
            title: "Kirra Thompson",
            divider: true,
          },
          {
            id: "12",
            fact1: "The Athlete",
            title: "Lachlan O'Brien",
            divider: true,
          },
          {
            id: "13",
            fact1: "The Master",
            title: "Mei-Ling Zhou",
            divider: true,
          },
          {
            id: "14",
            fact1: "The Athlete",
            title: "Noah Petrovic",
            divider: true,
          },
        ],
      },
      {
        id: "2",
        count: 2,
        label: "Waitlist",
        workRows: [
          {
            id: "15",
            fact1: "1st · The Master",
            title: "Priya Raman",
            divider: false,
          },
          {
            id: "16",
            fact1: "2nd · The Athlete",
            title: "Nina Kowalski",
            divider: true,
          },
        ],
      },
    ],
    count: 8,
    checkIn: true,
    fields: [
      {
        id: "1",
        name: "Aroha Ngata",
        line: "The Athlete · 5:14 pm",
        checked: true,
      },
      {
        id: "2",
        name: "Callum Reid",
        line: "The Athlete",
        checked: false,
      },
      {
        id: "3",
        name: "Imogen Brandt",
        line: "The Mover",
        checked: false,
      },
      {
        id: "4",
        name: "Mei-Ling Zhou",
        line: "The Master · 5:17 pm",
        checked: true,
      },
      {
        id: "5",
        name: "Nina Kowalski",
        line: "The Athlete",
        checked: false,
      },
      {
        id: "6",
        name: "Noah Petrovic",
        line: "The Athlete",
        checked: false,
      },
      {
        id: "7",
        name: "Jarrah Simmons",
        line: "The Master",
        checked: false,
      },
      {
        id: "8",
        name: "Tom Ferreira",
        line: "21 Day Reset · 5:20 pm",
        checked: true,
      },
    ],
  },
} satisfies Record<string, Partial<ClassListViewProps>>;
