// The Pipelines previews' dummy data: one gym's Enquiries board, as `x.pipelines.board` answers.
import type {
  Board,
  BoardCard,
  BoardStep,
  FollowUpPlan,
  Move,
  PipelineSummary,
  StaffUser,
} from "@composable-os/pack-pipelines/client";
import { at, dayAfter } from "../../src/fake.ts";

export const NOW_ISO = at("09:30");
const ago = (days: number, time = "09:00") => at(time, dayAfter(-days));

const step = (
  id: string,
  name: string,
  position: number,
  quietDays = 0,
  movesOn: BoardStep["movesOn"] = null,
  type: BoardStep["type"] = "open",
): BoardStep => ({ id, name, type, position, movesOn, quietDays });

export const steps: BoardStep[] = [
  step("stp_new", "New", 1, 2),
  step("stp_contacted", "Contacted", 2, 5),
  step("stp_trial", "Trial booked", 3, 0, "mov_trialBooked"),
  step("stp_came", "Came to trial", 4, 3, "mov_trialAttended"),
  step("stp_joined", "Joined", 1, 0, "mov_joined", "won"),
  step("stp_notnow", "Not now", 2, 0, null, "lost"),
];

export const staff: StaffUser[] = [
  { id: "usr_sam", name: "Sam Okoro" },
  { id: "usr_ravi", name: "Ravi Patel" },
  { id: "usr_tess", name: "Tess Lindgren" },
];

let n = 0;
function card(
  name: string,
  stepId: string,
  source: string,
  days: number,
  ownerId: string,
  note: string | null,
  more: Partial<BoardCard> = {},
): BoardCard {
  n += 1;
  const id = `crd_${n}`;
  const ended = stepId === "stp_joined" ? "won" : stepId === "stp_notnow" ? "lost" : "open";
  return {
    id,
    person: {
      id: `per_${n}`,
      name,
      firstName: name.split(" ")[0] ?? name,
      mobile: "07700 900000",
      email: null,
      instagram: null,
    },
    pipelineId: "pip_enquiries",
    stepId,
    status: ended,
    ownerId,
    sourceId: null,
    source,
    note,
    stepSince: ago(days),
    movedBy: "hand",
    movedWhy: null,
    lastContactAt: null,
    group: `pipelines.card:${id}:1`,
    createdAt: ago(days + 1),
    next: null,
    replied: false,
    quietDays: null,
    about: null,
    ...more,
  };
}

export const cards: BoardCard[] = [
  card("Dani Ortiz", "stp_new", "Instagram message", 0, "usr_sam", "Asked what a week costs", {
    next: { id: "fup_1", kind: "text", dueAt: NOW_ISO, held: true },
  }),
  card("Noah Petrovic", "stp_new", "Referral", 1, "usr_sam", "A member's brother"),
  card("Jessica Nguyen", "stp_new", "Website form", 2, "usr_sam", "Asked about morning classes", {
    quietDays: 2,
  }),
  card("Marcus Bell", "stp_contacted", "Instagram message", 1, "usr_ravi", "Wants to try lifting"),
  card(
    "Hannah Weiss",
    "stp_contacted",
    "Phone call",
    1,
    "usr_sam",
    "Call back Thursday after 5 pm",
    {
      replied: true,
    },
  ),
  card("Samir Qureshi", "stp_contacted", "Website form", 5, "usr_tess", "Emailed prices", {
    quietDays: 5,
  }),
  card("Priya Raman", "stp_trial", "Website form", 1, "usr_ravi", null, {
    movedBy: "itself",
    movedWhy: "Booked Strength Basics",
  }),
  card("Ben Ashworth", "stp_trial", "Walk-in", 2, "usr_tess", null, {
    movedBy: "itself",
    movedWhy: "Booked Barbell Beginners",
  }),
  card("Aroha Ngata", "stp_came", "Phone call", 2, "usr_tess", null, {
    movedBy: "itself",
    movedWhy: "Came to Barbell Beginners",
  }),
  card("Kirra Thompson", "stp_came", "Referral", 1, "usr_ravi", "Asked about twice a week"),
  card("Mei-Ling Zhou", "stp_joined", "Phone call", 1, "usr_sam", null, {
    movedBy: "itself",
    movedWhy: "Bought a 10-class pass",
  }),
  card("Oscar Lindqvist", "stp_notnow", "Walk-in", 5, "usr_sam", "Moving away in January"),
];

export const board: Board = {
  pipelines: [
    { id: "pip_enquiries", name: "Enquiries" },
    { id: "pip_online", name: "Online coaching" },
  ],
  pipeline: {
    id: "pip_enquiries",
    name: "Enquiries",
    newCardsGoTo: null,
    oneCardFor: "person",
    steps,
  },
  cards,
  openCard: null,
  more: false,
  now: NOW_ISO,
};

export const pipelinesList: PipelineSummary[] = [
  {
    id: "pip_enquiries",
    name: "Enquiries",
    newCardsGoTo: "usr_sam",
    oneCardFor: "person",
    steps,
    open: 10,
    onSteps: {
      stp_new: 3,
      stp_contacted: 3,
      stp_trial: 2,
      stp_came: 2,
    },
  },
];

export const newStepPlan: FollowUpPlan = {
  key: "pipelines.step:stp_new",
  stopOnReply: true,
  marketing: true,
  updatedAt: NOW_ISO,
  items: [
    {
      id: "f1",
      after: 0,
      kind: "text",
      words:
        "Hi {first name}, thanks for getting in touch. One of us will call you today. Any questions, just reply here.",
    },
    { id: "f2", after: 1440, kind: "task", words: "Follow up with {first name}" },
    {
      id: "f3",
      after: 2880,
      kind: "text",
      words: "Hi {first name}, your first class with us is free. Reply here to book it.",
    },
  ],
};

/** What moves a card, as the gym's setup makes them. */
export const moves: Move[] = [
  {
    id: "mov_trialBooked",
    key: "trialBooked",
    name: "when they book a free trial class",
    signals: ["bookings.booked"],
  },
  {
    id: "mov_trialAttended",
    key: "trialAttended",
    name: "when they come to their trial class",
    signals: ["bookings.attended"],
  },
  {
    id: "mov_joined",
    key: "joined",
    name: "when they start a membership or buy a pass",
    signals: ["memberships.started", "memberships.passStarted"],
  },
];

/** The gym's own words for the pack's screens, as the host hands them over. */
export const gymWords = {
  "pipelines.offersQuestion": "Want free trials and offers by text?",
  "pipelines.termsCount": "Accepting the terms for a free trial or a membership counts as a yes.",
  "pipelines.endingHint": "Joined, Not now",
};
