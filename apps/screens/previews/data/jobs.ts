// Dummy data the Jobs previews share: a plumbing business's day (Monday 2 March 2026), its crew's
// places on visits as Rostering's week lists them (shifts of jobs.assignment).
import type { JobsOperations } from "@composable-os/pack-jobs/client";
import type { PipelinesOperations } from "@composable-os/pack-pipelines/client";
import type { RosteringOperations } from "@composable-os/pack-rostering/client";
import { type Answers, at, TIME_ZONE, TODAY } from "../../src/fake.ts";

type Out<K extends keyof RosteringOperations> = RosteringOperations[K]["output"];
type Shift = Out<"x.rostering.week">["shifts"][number];

const ASSIGNMENT = "jobs.assignment";
const plumber = { object: "jobs.visittype", id: "vt_plumb", name: "Plumber" };
const gas = { object: "jobs.visittype", id: "vt_gas", name: "Gasfitter" };

let n = 0;
function place(
  account: string,
  name: string,
  from: string,
  to: string,
  title: string,
  where: string,
  kind = plumber,
): Shift {
  n += 1;
  return {
    object: ASSIGNMENT,
    id: `as_${n}`,
    title,
    kind,
    startsAt: at(from),
    endsAt: at(to),
    zone: TIME_ZONE,
    place: where,
    uncovered: false,
    noAccount: false,
    account,
    name,
    mine: false,
    offer: null,
    warnings: [],
    checklist: null,
  };
}

const sam = ["acc_sam", "Sam Okafor"] as const;
const dale = ["acc_dale", "Dale Nguyen"] as const;
const liam = ["acc_liam", "Liam Kelly"] as const;
const priya = ["acc_priya", "Priya Shah"] as const;

/** The day's visits: Sam on his own, Dale with Liam, Priya on her own. */
export const day: Out<"x.rostering.week"> = {
  zone: TIME_ZONE,
  days: [{ date: TODAY, hours: 24 }],
  truncated: false,
  shifts: [
    place(
      ...sam,
      "07:00",
      "10:00",
      "Replace hot water unit, 250 L · Nick Papadakis",
      "44 Edgeware Road, Enmore",
    ),
    place(
      ...sam,
      "10:30",
      "11:30",
      "Leaking shower mixer · Emma Sutherland",
      "9 Trafalgar Street, Annandale",
    ),
    place(
      ...sam,
      "12:55",
      "13:55",
      "Gas heater not lighting · Frank Romano",
      "31 Balmain Road, Leichhardt",
      gas,
    ),
    place(
      ...dale,
      "07:15",
      "11:15",
      "Bathroom rough-in · Hartley Homes",
      "5 Holden Street, Ashfield",
    ),
    place(
      ...liam,
      "07:15",
      "11:15",
      "Bathroom rough-in · Hartley Homes",
      "5 Holden Street, Ashfield",
    ),
    place(...dale, "12:00", "13:00", "Blocked kitchen sink · Wei Chen", "19 Edwin Street, Croydon"),
    place(...liam, "12:00", "13:00", "Blocked kitchen sink · Wei Chen", "19 Edwin Street, Croydon"),
    place(
      ...priya,
      "07:15",
      "08:15",
      "Gas leak at the meter · Paul Ioannou",
      "27 Unwins Bridge Road, Tempe",
      gas,
    ),
    place(
      ...priya,
      "09:00",
      "09:45",
      "Replace kitchen tap · Linh Pham",
      "8 Calvert Street, Marrickville",
    ),
    place(
      ...priya,
      "10:00",
      "11:00",
      "Hot water not working · Grace Lee",
      "55 Beach Road, Dulwich Hill",
    ),
  ],
};

export const me: Out<"x.rostering.me"> = {
  account: "acc_office",
  name: "Grace Marsh",
  rosters: true,
  pays: false,
  zone: TIME_ZONE,
  today: TODAY,
  cutoffMinutes: 120,
  uncoveredDays: 14,
};

export const answers: Answers<RosteringOperations> = {
  "x.rostering.me": me,
  "x.rostering.week": day,
  // Everyone works the day drawn: no crew's column says otherwise.
  "x.rostering.people": { people: [], kinds: [], truncated: false },
};

/** The day's visits as Jobs lists them: one record for each visit its crew's places are on. */
const visits = [
  ...new Map(
    day.shifts.map((s) => [
      `${s.startsAt}|${s.endsAt}|${s.title}`,
      {
        id: `vis_${s.id}`,
        title: s.title,
        values: {
          title: s.title,
          starts: s.startsAt,
          ends: s.endsAt,
          zone: TIME_ZONE,
          // What ended before the picture's time has been marked done by its crew.
          state: s.endsAt !== null && s.endsAt <= at("09:30") ? "done" : "booked",
        },
      },
    ]),
  ).values(),
];

/** The crews: Sam in Van 1, Dale leading Van 2 with Liam, Priya in Van 3. */
const crews = [
  { id: "crew_1", values: { name: "Van 1" } },
  { id: "crew_2", values: { name: "Van 2" } },
  { id: "crew_3", values: { name: "Van 3" } },
];
const crewMembers = [
  { id: "cm_1", values: { crew: "crew_1", staff: sam[0], lead: true } },
  { id: "cm_2", values: { crew: "crew_2", staff: dale[0], lead: true } },
  { id: "cm_3", values: { crew: "crew_2", staff: liam[0] } },
  { id: "cm_4", values: { crew: "crew_3", staff: priya[0], lead: true } },
];

/** The jobs waiting for a visit, as "Book a visit" lists them. */
const toArrange = [
  ["job_1", "Blocked drain at the back", "Nick Papadakis", "14 Marsh Lane, Leeds"],
  ["job_2", "Switchboard upgrade", "Hartley Homes", "5 Holden Street, Leeds"],
].map(([jobId = "", title = "", customer = "", site = ""]) => ({
  jobId,
  title,
  site,
  customer,
  organisation: null,
  stage: "To book",
  accepted: true,
  missed: false,
  since: null,
}));

export const jobsAnswers: Answers<JobsOperations> = {
  "x.jobs.visitsToArrange": { toMove: [], toArrange, truncated: false },
  "x.jobs.crewDays": { crews: [] },
  "record.list": (input) => ({
    items:
      input.object === "jobs.crewteam"
        ? crews
        : input.object === "jobs.crewmember"
          ? crewMembers
          : visits,
    nextCursor: null,
  }),
};

/** A job's quote, sent this morning, and its card on the Quotes board. */
export const jobQuote: JobsOperations["x.jobs.jobQuote"]["output"] = {
  jobId: "job_1",
  quote: {
    quoteId: "qte_1",
    number: "QUO-0214",
    state: "sent",
    items: [
      {
        description: "Electric hot water system, 250 litres",
        quantity: 1,
        unit: null,
        total: 66_000,
      },
      { description: "Labour", quantity: 2, unit: "hours", total: 22_000 },
    ],
    currency: "AUD",
    tax: "GST",
    replaces: null,
    lines: 2,
    netTotal: 80_000,
    taxTotal: 8_000,
    total: 88_000,
    deposit: { kind: "percent", percent: 10, amount: 8_800 },
    depositWarning: null,
    sentAt: at("09:10"),
    validUntil: "2026-03-16",
    acceptedAt: null,
    version: 2,
  },
  quoteIds: ["qte_1"],
  depositToSet: null,
  jobAccepted: false,
};

/** What a quote for the job would say now: the one sent says the same. */
export const jobQuoteFor: JobsOperations["x.jobs.quoteFor"]["output"] = {
  jobId: "job_1",
  create: { lines: [] } as never,
  lineTotals: [],
  netTotal: 80_000,
  current: { quoteId: "qte_1", state: "sent" },
  inStep: true,
  sameCustomer: true,
};

export const jobCards: PipelinesOperations["x.pipelines.cardsAbout"]["output"] = {
  items: [
    {
      id: "crd_1",
      pipelineId: "pip_quotes",
      pipeline: "Quotes",
      step: "Quote sent",
      status: "open",
      stepSince: at("09:10"),
      ownerId: "usr_tess",
      about: { object: "quote", id: "qte_1" },
    },
  ],
  now: at("10:00"),
};

/** What the customer said about marketing when they booked on the website. */
export const customerAnswer: PipelinesOperations["contact.offers"]["output"]["items"][number] = {
  personId: "per_1",
  answer: "yes",
  how: "form",
  from: "“Book a plumber” form",
  at: at("08:20"),
  wording: "Can we text you about offers and service reminders?",
  stopped: false,
};

/** A trades business's words on the Pipelines pack's parts. */
export const tradeWords = {
  "pipelines.offers": "marketing",
  "pipelines.offersQuestion": "Can we text you about offers and service reminders?",
  "pipelines.yes": "Yes",
  "pipelines.no": "No",
  "pipelines.person": "customer",
};
