// A gym's weekly updates, made up: the four ready questions, one to send, one answered.
import type { UpdateSent, UpdatesMine, UpdateToSend } from "@composable-os/pack-programs/client";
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
