// The demo gym's grading day (stage 175): a Saturday two or three weeks out, for the juniors' belts
// from orange up. Leo has done all that orange takes and is invited, so his mother's app says so
// with Book, Zara is nearly ready for green, and Mia for orange. Noah passed for his green belt at
// the last one, with a note from his coach and a certificate.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  imports,
  localInstant,
  ref,
  weekday,
} from "@composable-os/demo-data";
import { LEO } from "./family.ts";

const SATURDAY = 5;

/** The first Saturday two weeks or more from now. */
const saturday = (o: DemoOptions) =>
  [14, 15, 16, 17, 18, 19, 20].find((n) => weekday(addDays(o.anchor, n)) === SATURDAY) ?? 14;

export function gradingSteps(o: DemoOptions): DemoStep[] {
  const day = addDays(o.anchor, saturday(o));
  return [
    ...imports("ticketing.event", [
      {
        key: "event:grading",
        values: {
          name: "Grading",
          startsAt: localInstant(day, "10:00", o.timeZone),
          endsAt: localInstant(day, "12:00", o.timeZone),
          timezone: o.timeZone,
          venue: "Studio",
          description: "For juniors their coach has invited. Come ten minutes early to warm up.",
          status: "on_sale",
          places: 20,
        },
      },
    ]),
    ...imports("ticketing.tickettype", [
      {
        key: "tickettype:grading",
        values: { event: ref("event:grading"), name: "Grading", price: 25, maxPerOrder: 2 },
      },
    ]),
    {
      key: "grading:juniors",
      op: "x.levels.setGrading",
      input: {
        eventId: ref("event:grading"),
        setId: ref("levels:juniors"),
        levelIds: ["orange", "green", "blue", "black"].map((belt) => ref(`level:${belt}`)),
      },
      makes: { object: "levels.grading", idField: "gradingId" },
    },
    {
      key: "invited:leo",
      op: "x.levels.invite",
      input: { gradingId: ref("grading:juniors"), personIds: [ref(LEO)] },
    },
    {
      key: "graded:noah",
      op: "x.levels.grade",
      input: {
        personId: ref("person:noah"),
        levelId: ref("level:green"),
        outcome: "passed",
        note: "Calm and exact. Keep working on the sweep.",
        share: true,
        on: addDays(o.anchor, -50),
      },
      makes: { object: "levels.result", idField: "resultId" },
    },
  ];
}
