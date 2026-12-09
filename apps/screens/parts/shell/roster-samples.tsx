// The roster's week as the design library draws it: seven days of shifts, for the previews of the
// roster's parts.
import {
  ShiftCard,
  type ShiftCardProps,
} from "../../../../packs/rostering/blocks/rostering-week/parts.tsx";

type Shift = [
  ShiftCardProps["state"],
  string,
  string,
  string,
  string,
  string,
  ("offered" | "wide")?,
];
const SKY = "bg-sky-600";
const EMERALD = "bg-emerald-600";
const ORANGE = "bg-orange-600";
const CALL: Shift = ["default", SKY, "7:00 am–3:00 pm", "Call-outs", "North side", "Jordan Lee"];
const MINE: Shift = [
  "mine",
  EMERALD,
  "7:30 am–10:00 am",
  "Bathroom refit",
  "14 Kent Street",
  "Sam Rivera (you)",
];
const GAP: Shift = [
  "uncovered",
  ORANGE,
  "5:00 pm–9:00 pm",
  "Emergency call-outs",
  "14 Kent Street",
  "Nobody on it",
];

export const WEEK: [string, Shift[]][] = [
  ["Mon 7 Dec", [CALL, MINE, GAP]],
  [
    "Tue 8 Dec (today)",
    [
      ["default", EMERALD, "7:30 am–10:00 am", "Bathroom refit", "14 Kent Street", "Jordan Lee"],
      ["selected", SKY, "1:00 pm–4:00 pm", "Hot water unit swap", "22 Marine Parade", "Jordan Lee"],
    ],
  ],
  ["Wed 9 Dec", [CALL, MINE, GAP]],
  [
    "Thu 10 Dec",
    [
      MINE,
      [
        "default",
        SKY,
        "11:00 am–12:30 pm",
        "Drain clearing",
        "9 Albert Road",
        "Jordan Lee",
        "offered",
      ],
    ],
  ],
  ["Fri 11 Dec", [CALL, MINE, GAP]],
  ["Sat 12 Dec", [["default", SKY, "8:00 am–12:00 pm", "Call-outs", "North side", "Chris Okafor"]]],
  [
    "Sun 13 Dec",
    [
      [
        "uncovered",
        ORANGE,
        "7:30 am–10:00 am",
        "Emergency call-outs",
        "14 Kent Street",
        "Nobody on it",
      ],
    ],
  ],
];

export function ShiftsSample({ shifts }: { shifts: Shift[] }) {
  return (
    <>
      {shifts.map(([state, kind, time, title, place, person, more]) => (
        <ShiftCard
          key={time + title}
          className="self-stretch"
          state={state}
          kind={<div className={kind} />}
          time={time}
          title={title}
          place={place}
          person={person}
          offered={more === "offered"}
          offerLabel="Offered"
          warningLabel="Nobody on it"
        />
      ))}
    </>
  );
}
