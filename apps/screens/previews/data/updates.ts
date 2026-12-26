// A gym's weekly updates, made up: the four ready questions, one to send, one answered.
import type {
  CoachUpdates,
  UpdatePlans,
  UpdateSent,
  UpdateSetUps,
  UpdatesMine,
  UpdateToSend,
} from "@composable-os/pack-programs/client";
import { at, dayAfter, TODAY } from "../../src/fake.ts";

export const updateQuestions: UpdateToSend["questions"] = [
  { id: "training", kind: "rating", words: "How did training go?", low: "Tough", high: "Great" },
  { id: "sleep", kind: "rating", words: "How did you sleep?", low: "Badly", high: "Well" },
  { id: "sore", kind: "words", words: "Anything sore?" },
  { id: "need", kind: "words", words: "What do you need from me?" },
];

export const updateToSend: UpdateToSend = {
  id: "upd_now",
  every: "week",
  day: TODAY,
  dueAt: at("18:00"),
  hour: 18,
  state: "waiting",
  coach: "Tess Walker",
  questions: updateQuestions,
};

export const updateSent: UpdateSent = {
  id: "upd_last",
  every: "week",
  day: dayAfter(-7),
  dueAt: at("18:00", dayAfter(-7)),
  hour: 18,
  sentAt: at("08:12", dayAfter(-7)),
  late: false,
  coach: "Tess Walker",
  answers: [
    {
      id: "training",
      kind: "rating",
      words: "How did training go?",
      low: "Tough",
      high: "Great",
      number: 4,
    },
    {
      id: "sleep",
      kind: "rating",
      words: "How did you sleep?",
      low: "Badly",
      high: "Well",
      number: 3,
    },
    { id: "sore", kind: "words", words: "Anything sore?", text: "Left knee on the last two sets." },
    { id: "need", kind: "words", words: "What do you need from me?" },
  ],
  photo: null,
  reply: "Good week. I’ve swapped Saturday’s lunges for step-ups to rest that knee.",
  repliedAt: at("17:40", dayAfter(-4)),
};

export const updatesMine: UpdatesMine = {
  today: TODAY,
  toSend: [updateToSend],
  sent: [updateSent],
  messages: [],
  earlier: null,
  help: {
    name: "Lifeline",
    phone: "13 11 14",
    dial: "131114",
    emergency: "000",
    url: "https://www.lifeline.org.au",
  },
};

/** A member no coach asks for an update. */
export const noUpdates: UpdatesMine = { ...updatesMine, toSend: [], sent: [] };

const person = (personId: string, name: string) => ({ personId, person: name });
/** A coach's list: two to read, one who missed several, one still to send. */
export const coachUpdates: CoachUpdates = {
  on: true,
  today: TODAY,
  tellAfter: 2,
  unanswered: 2,
  clients: [
    { personId: "per_dean", name: "Dean Harrow", setUps: [] },
    {
      personId: "per_priya",
      name: "Priya Nair",
      setUps: [
        {
          id: "ups_1",
          every: "week",
          day: "sun",
          hour: 18,
          questions: updateQuestions,
          on: true,
          next: dayAfter(6),
        },
      ],
    },
  ],
  fresh: [
    {
      ...updateSent,
      ...person("per_priya", "Priya Nair"),
      day: dayAfter(-1),
      dueAt: at("18:00", dayAfter(-1)),
      reply: null,
      repliedAt: null,
      before: updateSent.answers.map((a) => (a.kind === "rating" ? { ...a, number: 3 } : a)),
      beforeDay: dayAfter(-8),
      sessions: [
        { name: "Lower body A", date: dayAfter(-6), state: "done" },
        { name: "Upper body", date: dayAfter(-4), state: "done" },
        { name: "Lower body B", date: dayAfter(-2), state: "skipped" },
      ],
    },
    {
      ...updateSent,
      ...person("per_sam", "Sam Okoro"),
      id: "upd_sam",
      day: dayAfter(-1),
      late: true,
      reply: null,
      repliedAt: null,
      before: [],
      beforeDay: null,
      sessions: [],
    },
  ],
  answered: [
    { ...updateSent, ...person("per_ruth", "Ruth Adler"), id: "upd_ruth", day: dayAfter(-3) },
  ],
  waiting: [{ ...updateToSend, ...person("per_dean", "Dean Harrow"), id: "upd_dean" }],
  missed: [
    {
      id: "upd_missed",
      ...person("per_mia", "Mia Castellan"),
      every: "week",
      count: 2,
      days: [
        { id: "upd_missed", day: dayAfter(-1) },
        { id: "upd_missed_2", day: dayAfter(-8) },
      ],
      words:
        "Hi Mia, I haven't had your last 2 updates. Is everything OK? Send me one when you can.",
      messagedOn: null,
    },
  ],
};
const start = { every: "week", day: "sun", hour: 18, questions: updateQuestions } as const;
export const updateSetUps: UpdateSetUps = {
  allowed: true,
  adult: true,
  today: TODAY,
  setUps: coachUpdates.clients[1]?.setUps ?? [],
  start: { ...start, questions: updateQuestions },
};
export const updatePlans: UpdatePlans = {
  allowed: true,
  today: TODAY,
  plans: [
    { planId: "pln_1", plan: "Coaching, monthly", setUp: null },
    { planId: "pln_2", plan: "Unlimited classes", setUp: null },
  ],
  start: { ...start, questions: updateQuestions },
};
