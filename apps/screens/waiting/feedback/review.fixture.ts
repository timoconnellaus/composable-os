// Review mode's states (stage 105): the mockups in .kim/mockups/platform/review/ draw ReviewView
// with each (design/mockups.json).

import type { CommentRow } from "@composable-os/ui/components/review";
import type { ReviewViewProps, WeeklyClass } from "./review.tsx";

const rows: WeeklyClass[] = [
  {
    id: "ser_1",
    title: "Strength",
    days: "Mon, Wed, Fri",
    time: "06:00",
    room: "Main floor",
    places: 16,
  },
  { id: "ser_2", title: "Mobility", days: "Tue, Thu", time: "07:00", room: "Studio 2", places: 12 },
  { id: "ser_3", title: "Skills", days: "Sat", time: "09:00", room: "Rig end", places: 10 },
  {
    id: "ser_4",
    title: "Conditioning",
    days: "Mon, Wed",
    time: "18:00",
    room: "Main floor",
    places: 20,
  },
  { id: "ser_5", title: "Kids", days: "Fri", time: "16:00", room: "Studio 2", places: 12 },
];

const coachChain = [
  "screen:classes/weekly-classes",
  "dialog:bookings.series.new",
  "field:bookings.series.staffMember",
];

const comments: CommentRow[] = [
  {
    n: 1,
    state: "working",
    words: "The coach changes class to class. Take it off the weekly class.",
    name: "field:bookings.series.staffMember",
    who: "Sam Ortiz",
    when: "10:42",
    replies: 2,
  },
  {
    n: 2,
    state: "open",
    words: "Places reads like a second room. Call it Class capacity.",
    name: "field:bookings.series.places",
    who: "Sam Ortiz",
    when: "10:44",
    replies: 1,
    waiting: true,
  },
  {
    n: 3,
    state: "fixed",
    words: "Mobility's days wrap onto two lines at this width.",
    name: "row:bookings.series/ser_2",
    who: "Sam Ortiz",
    when: "10:47",
    replies: 1,
  },
];

const listPanel: ReviewViewProps["panel"] = {
  kind: "list",
  open: 5,
  groups: [
    { screen: "Waiting for you", rows: [comments[1] as CommentRow] },
    { screen: "Classes › Weekly classes", rows: [comments[0], comments[2]] as CommentRow[] },
    {
      screen: "Classes › Timetable",
      rows: [
        {
          n: 4,
          state: "seen",
          words: "A class with no coach should say so on the week.",
          name: "row:bookings.class/cls_381",
          who: "Sam Ortiz",
          when: "10:51",
        },
      ],
    },
    {
      screen: "Members › Everyone",
      rows: [
        {
          n: 5,
          state: "open",
          words: "The filter chips run off the screen on a phone.",
          name: "part:people.filters",
          who: "Sam Ortiz",
          when: "11:02",
        },
      ],
    },
  ],
};

export const fixture = {
  /** Review mode off: the page as staff see it, the Review button in the top bar. */
  off: { rows, dialog: false },
  /** Review mode on, the Coach field hovered: outlined, its name above it. */
  hover: {
    rows,
    dialog: true,
    hover: { target: "coach", name: "field:bookings.series.staffMember" },
  },
  /** The comment box open at the Coach field. */
  composing: {
    rows,
    dialog: true,
    composing: {
      target: "coach",
      names: coachChain,
      text: "The coach changes class to class. Take it off the weekly class.",
    },
  },
  /** Pins on the page and the side panel listing every comment not done. */
  pins: {
    rows,
    dialog: false,
    pins: [
      { target: "row", n: 3, state: "fixed" },
      { target: "new", n: 6, state: "open" },
    ],
    panel: listPanel,
  },
  /** A comment opened in the side panel: its thread, what it kept, Done and Reopen. */
  comment: {
    rows,
    dialog: true,
    pins: [
      { target: "coach", n: 1, state: "working" },
      { target: "places", n: 2, state: "open", waiting: true },
    ],
    panel: {
      kind: "comment",
      row: comments[0] as CommentRow,
      names: coachChain,
      captured: [
        { label: "Seen at", value: "1280 wide · light" },
        { label: "Signed in", value: "Sam Ortiz · admin" },
        { label: "Address", value: "/classes/weekly-classes?new=1" },
        { label: "Errors", value: "None" },
      ],
      thread: [
        {
          who: "Agent",
          role: "agent",
          when: "10:43",
          moved: "seen",
        },
        {
          who: "Agent",
          role: "agent",
          when: "10:45",
          words: "Taking staffMember off bookings.series; each class keeps its own coach.",
          moved: "working",
        },
      ],
    },
  },
  /** A comment waiting for you: the agent asked something, and the answer box is ready. */
  waiting: {
    rows,
    dialog: true,
    pins: [
      { target: "coach", n: 1, state: "working" },
      { target: "places", n: 2, state: "open", waiting: true },
    ],
    panel: {
      kind: "comment",
      row: comments[1] as CommentRow,
      names: [
        "screen:classes/weekly-classes",
        "dialog:bookings.series.new",
        "field:bookings.series.places",
      ],
      captured: [
        { label: "Seen at", value: "1280 wide · light" },
        { label: "Signed in", value: "Sam Ortiz · admin" },
        { label: "Address", value: "/classes/weekly-classes?new=1" },
        { label: "Errors", value: "None" },
      ],
      thread: [
        {
          who: "Agent",
          role: "agent",
          when: "10:46",
          words:
            'Class capacity on the form. Members also read this number as "4 places left": keep that, or say "4 spots left"?',
          asks: true,
        },
      ],
    },
  },
  /** The web app at a phone's width: the list of comments as a sheet. */
  phone: {
    rows,
    dialog: false,
    pins: [{ target: "row", n: 3, state: "fixed" }],
    panel: listPanel,
  },
} satisfies Record<string, Partial<ReviewViewProps>>;
