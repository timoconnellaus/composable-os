// The sample data of DayByPersonView's frames (design/apps/trade.figcraft#64881), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json). The
// day is drawn by hand (day.tsx): its runs are the design's visits, as the roster gives them.
import type { Run } from "@composable-os/pack-jobs/client";
import {
  crewNames,
  DayDrawing,
  RunList,
} from "../../../../packs/jobs/blocks/jobs-schedule/day.tsx";
import type { DayByPersonViewProps } from "../../../../packs/jobs/blocks/jobs-schedule/day-view.tsx";

const ZONE = "Australia/Sydney";
const DATE = "2026-12-08";
const at = (time: string) => `${DATE}T${time}:00+11:00`;

function run(crew: [string, string][], visits: [string, string, string, string, string][]): Run {
  const people = crew.map(([account, name]) => ({ account, name }));
  return {
    key: crew.map(([a]) => a).join(","),
    crew: people,
    visits: visits.map(([from, to, title, place, kind]) => ({
      key: `${from}|${place}`,
      title,
      startsAt: at(from),
      endsAt: at(to),
      place,
      kind,
      crew: people,
      shifts: [],
    })),
  };
}

const runs: Run[] = [
  run(
    [["sam", "Sam Okafor"]],
    [
      [
        "07:00",
        "10:00",
        "Replace hot water unit, 250 L · Nick Papadakis",
        "44 Edgeware Road, Enmore",
        "Plumber",
      ],
      [
        "10:30",
        "11:30",
        "Leaking shower mixer · Emma Sutherland",
        "9 Trafalgar Street, Annandale",
        "Plumber",
      ],
      [
        "12:55",
        "13:55",
        "Gas heater not lighting · Frank Romano",
        "31 Balmain Road, Leichhardt",
        "Gasfitter",
      ],
      [
        "14:35",
        "15:05",
        "Replace toilet inlet valve · Zoe Hartley",
        "70 Palace Street, Petersham",
        "Plumber",
      ],
    ],
  ),
  run(
    [
      ["dale", "Dale Nguyen"],
      ["liam", "Liam Kelly"],
    ],
    [
      [
        "07:17",
        "11:17",
        "Bathroom rough-in · Hartley Homes",
        "5 Holden Street, Ashfield",
        "Plumber",
      ],
      ["12:00", "13:00", "Blocked kitchen sink · Wei Chen", "19 Edwin Street, Croydon", "Plumber"],
      [
        "14:00",
        "14:45",
        "Replace two flexi hoses · Sandra Mitchell",
        "2 Lackey Street, Summer Hill",
        "Plumber",
      ],
    ],
  ),
  run(
    [["priya", "Priya Shah"]],
    [
      [
        "07:14",
        "08:14",
        "Gas leak at the meter · Paul Ioannou",
        "27 Unwins Bridge Road, Tempe",
        "Gasfitter",
      ],
      [
        "09:00",
        "09:45",
        "Replace kitchen tap · Linh Pham",
        "8 Calvert Street, Marrickville",
        "Plumber",
      ],
      [
        "10:00",
        "10:45",
        "Hot water not working · Grace Lee",
        "55 Beach Road, Dulwich Hill",
        "Plumber",
      ],
    ],
  ),
];

const NOW = at("11:30");

const shared = {
  title: DATE,
  runHeads: runs.map((r) => ({
    id: r.key,
    crew: crewNames(r),
    van: "",
    licence: [...new Set(r.visits.map((v) => v.kind))].join(", "),
    start: `First visit at ${r.visits[0]?.startsAt.slice(11, 16)}`,
  })),
  toggleGroupItems: runs.map((r, i) => ({ id: r.key, person: crewNames(r), pressed: i === 0 })),
  day: <DayDrawing runs={runs} zone={ZONE} now={NOW} />,
  run: <RunList run={runs[0]} zone={ZONE} now={NOW} />,
};

export const fixture = {
  /** Frame 64881. */
  main: shared,
  /** Frame 65955. */
  mainPhone: shared,
} satisfies Record<string, Partial<DayByPersonViewProps>>;
