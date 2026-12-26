// The sample data of TimetableView's mock-ups: a member's own day at a made-up gym, and what is
// open over it.
import type {
  TimetableViewProps,
  TimetableViewRow,
} from "../../../../packs/bookings/blocks/bookings-timetable/timetable-view.tsx";

const WEEKDAYS = ["Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Mon"];
/** Fourteen days from Tue 8 Dec; the member is booked today and tomorrow. */
const days: TimetableViewProps["days"] = Array.from({ length: 14 }, (_, i) => ({
  date: `2026-12-${String(8 + i).padStart(2, "0")}`,
  weekday: WEEKDAYS[i % 7] ?? "",
  number: String(8 + i),
  said: `${WEEKDAYS[i % 7]} ${8 + i} Dec${i < 2 ? ", you are booked" : ""}`,
  mine: i < 2,
  empty: i % 7 === 5,
}));

const row = (
  id: string,
  time: string,
  name: string,
  line: string,
  end: Partial<TimetableViewRow> = {
    actions: [{ key: "book", label: "Book", said: `Book ${name}, today ${time}` }],
  },
): TimetableViewRow => ({
  id,
  colour: null,
  time,
  length: "1 h",
  name,
  line,
  said: `${name}, today ${time}, ${line}`,
  cancelled: false,
  actions: [],
  ...end,
});

const handstands = row("3", "5:30 pm", "Handstands", "Kai Mercer · 3 places left", {
  colour: "#0f766e",
  status: "Booked",
  mine: true,
  actions: [{ key: "cancel", label: "Cancel", said: "Cancel Handstands, today 5:30 pm" }],
});
const spin = row("5", "7:30 pm", "Spin", "Mia is away today.", {
  length: "45 min",
  cancelled: true,
  status: "Cancelled",
});
const today: TimetableViewRow[] = [
  row("1", "3:30 pm", "Longevity (60+)", "Rosa Delgado · 6 places left"),
  { ...row("2", "4:30 pm", "Strength", "Sam for Tess · 4 places left"), colour: "#7c3aed" },
  handstands,
  {
    ...row("4", "6:30 pm", "Lift & Build", "Tess Walker · 5 places left · here or online"),
    colour: "#7c3aed",
  },
  spin,
];

const base = {
  summary: "Nina Kowalski · The Athlete",
  days,
  picked: "2026-12-08",
  chosen: [],
  groups: [{ id: "2026-12-08", label: null, rows: today }],
} satisfies Partial<TimetableViewProps>;

const booked = {
  ...base,
  groups: [
    {
      id: "2026-12-08",
      label: null,
      rows: today.map((one) =>
        one.id === "4"
          ? {
              ...one,
              status: "Booked",
              mine: true,
              actions: [
                { key: "cancel", label: "Cancel", said: "Cancel Lift & Build, today 6:30 pm" },
              ],
            }
          : one,
      ),
    },
  ],
} satisfies Partial<TimetableViewProps>;

const choice = (key: string, label: string, chosen = false) => ({
  key,
  label,
  chosen,
  next: { classTypes: [], staffMembers: [], times: [], labels: [], online: false },
});

export const fixture = {
  /** Frame 26351. */
  main: base,
  /** Frame 28042. */
  mainPhone: base,
  /** Frame 26969. */
  open: {
    ...base,
    opened: {
      name: "Lift & Build",
      when: "Tue 8 Dec, 6:30 pm–7:30 pm",
      facts: [
        { label: "Coach", value: "Tess Walker" },
        { label: "Where", value: "The floor" },
        { label: "At the gym", value: "5 of 14 places left" },
        { label: "Online", value: "Link opens 6:15 pm" },
        { label: "Labels", value: "Low impact" },
        { label: "Good to know", value: "Bring a jumper, we're outside." },
        { label: "Cancel for free", value: "Until 2:30 pm today" },
      ],
      actions: [
        { key: "book", label: "Book a place at the gym", variant: "default" },
        { key: "online", label: "Join online" },
      ],
    },
  },
  /** Frame 26648. */
  join: {
    ...base,
    opened: {
      name: "Bodyweight",
      when: "Wed 9 Dec, 5:30 pm–6:30 pm",
      facts: [
        { label: "Coach", value: "Tess Walker" },
        { label: "Places left", value: "None" },
        { label: "Waitlist", value: "1 waiting" },
      ],
      line: "A place that comes free before Wed 3:30 pm is booked for you, and you get an email.",
      actions: [{ key: "join", label: "Join the waitlist", variant: "default" }],
    },
  },
  /** Frame 28614. */
  undo: booked,
  /** Frame 28920. */
  undoPhone: booked,
  /** Stage 154: what the list is filtered by, chosen before it closes. */
  filter: {
    ...base,
    sheet: {
      open: true,
      show: "Show 2 classes",
      busy: false,
      groups: [
        {
          key: "classTypes",
          label: "Class",
          choices: ["Handstands", "Lift & Build", "Longevity (60+)", "Spin", "Strength"].map(
            (name) => choice(name, name),
          ),
        },
        {
          key: "staffMembers",
          label: "Coach",
          choices: [
            choice("kai", "Kai Mercer"),
            choice("tess", "Tess Walker", true),
            choice("rosa", "Rosa Delgado"),
          ],
        },
        {
          key: "times",
          label: "Time",
          choices: ["Morning", "Midday", "Evening"].map((name) => choice(name, name)),
        },
        {
          key: "labels",
          label: "Label",
          choices: ["Beginner", "Low impact", "Women only", "Silent", "Online"].map((name) =>
            choice(name, name),
          ),
        },
      ],
    },
  },
  /** Stage 154: a class the gym cancelled, with the next one of its kind. */
  cancelled: {
    ...base,
    opened: {
      name: "Spin",
      when: "Tue 8 Dec, 7:30 pm–8:15 pm",
      notice: "Cancelled. Mia is away today.",
      facts: [
        { label: "Coach", value: "Mia Laurent" },
        { label: "Next Spin", value: "Wed 9 Dec, 5:30 pm" },
      ],
      actions: [{ key: "next", label: "See Wed 9 Dec", variant: "default" }],
    },
  },
} satisfies Record<string, Partial<TimetableViewProps>>;
