// What moves a card, and the pipelines a business may start from (stage 103, ADR 1370). A starter
// is a suggestion: the business names and orders every step itself, and may start blank. Each
// starter step may carry the follow-ups the screen offers to save with it (the host keeps a
// step's follow-ups, saved by a person; ADR 1370 decision 5).

/** What moves a card to a step: one per step (ADR 1370 decision 3). */
export const MOVES_ON = [
  { value: "hand", label: "when someone moves it" },
  { value: "trialBooked", label: "when they book a free trial class" },
  { value: "trialAttended", label: "when they come to their trial class" },
  { value: "classBooked", label: "when they book any class" },
  { value: "appointmentBooked", label: "when they book an appointment" },
  { value: "joined", label: "when they start a membership or buy a pass" },
  { value: "membershipEnded", label: "when their membership ends" },
] as const;
export type MovesOn = (typeof MOVES_ON)[number]["value"];
export const MOVES_ON_VALUES = MOVES_ON.map((m) => m.value) as [MovesOn, ...MovesOn[]];

/** The triggers that need free trial classes switched on. */
export const TRIAL_MOVES: readonly MovesOn[] = ["trialBooked", "trialAttended"];

/** Days a card may sit on a step with no contact before it is quiet. 0 is never. */
export const QUIET_DAYS = [0, 1, 2, 3, 5, 7, 14] as const;

/** When a follow-up is due, in minutes from the card reaching the step. */
export const FOLLOW_UP_AFTER = [
  { minutes: 0, label: "At once" },
  { minutes: 60, label: "After 1 hour" },
  { minutes: 120, label: "After 2 hours" },
  { minutes: 1440, label: "After 1 day" },
  { minutes: 2880, label: "After 2 days" },
  { minutes: 4320, label: "After 3 days" },
  { minutes: 7200, label: "After 5 days" },
  { minutes: 10080, label: "After 1 week" },
] as const;

export interface StarterFollowUp {
  after: number;
  kind: "text" | "task";
  words: string;
}

export interface StarterStep {
  name: string;
  movesOn: MovesOn;
  quietDays: number;
  followUps?: readonly StarterFollowUp[];
}

export interface StarterEnding {
  name: string;
  movesOn: MovesOn;
  /** `won`: it ended well (shown as Done). `lost`: it did not (Dropped). */
  type: "won" | "lost";
}

export interface Starter {
  key: string;
  name: string;
  steps: readonly StarterStep[];
  ends: readonly StarterEnding[];
}

const step = (
  name: string,
  quietDays = 0,
  movesOn: MovesOn = "hand",
  followUps: readonly StarterFollowUp[] = [],
): StarterStep => ({ name, movesOn, quietDays, followUps });
const done = (name: string, movesOn: MovesOn = "hand"): StarterEnding => ({
  name,
  movesOn,
  type: "won",
});
const dropped = (name: string): StarterEnding => ({ name, movesOn: "hand", type: "lost" });

const DAY = 1440;

export const STARTERS: readonly Starter[] = [
  {
    key: "enquiries",
    name: "Enquiries",
    steps: [
      step("New", 2, "hand", [
        {
          after: 0,
          kind: "text",
          words:
            "Hi {first name}, thanks for getting in touch. One of us will call you today. Any questions, just reply here.",
        },
        { after: DAY, kind: "task", words: "Follow up with {first name}" },
        {
          after: 2 * DAY,
          kind: "text",
          words: "Hi {first name}, your first class with us is free. Reply here to book it.",
        },
      ]),
      step("Contacted", 5),
      step("Trial booked", 0, "trialBooked"),
      step("Came to trial", 3, "trialAttended", [
        {
          after: 120,
          kind: "text",
          words: "How was your first class, {first name}? Any questions, just reply here.",
        },
        { after: 2 * DAY, kind: "task", words: "Call {first name} about joining" },
      ]),
    ],
    ends: [done("Joined", "joined"), dropped("Not now")],
  },
  {
    key: "onlineCoaching",
    name: "Online coaching",
    steps: [
      step("Enquiry", 3),
      step("Discovery call booked", 0, "appointmentBooked"),
      step("Plan sent", 5),
    ],
    ends: [done("Signed up", "joined"), dropped("Not a fit")],
  },
  {
    key: "winBack",
    name: "Win back",
    steps: [
      step("Membership ended", 0, "membershipEnded"),
      step("Contacted", 5),
      step("Booked a class", 0, "classBooked"),
    ],
    ends: [done("Back", "joined"), dropped("Not coming back")],
  },
  {
    key: "memberCheckIn",
    name: "Member check-in",
    steps: [step("To contact", 3), step("Contacted", 5), step("Booked in", 0, "classBooked")],
    ends: [done("Back"), dropped("Not coming back")],
  },
];

/** The sources every business starts with, each added by staff or arriving by itself. */
export const SOURCE_SEEDS = {
  websiteForm: { name: "Website form", how: "itself", position: 1 },
  freeTrialBooking: { name: "Free trial booking", how: "itself", position: 2 },
  walkIn: { name: "Walk-in", how: "staff", position: 3 },
  phoneCall: { name: "Phone call", how: "staff", position: 4 },
  instagramMessage: { name: "Instagram message", how: "staff", position: 5 },
  referral: { name: "Referral", how: "staff", position: 6 },
} as const;

/** The key the host keeps a step's follow-ups under (`core_follow_up_plan.key`). */
export const stepPlanKey = (stepId: string) => `pipelines.step:${stepId}`;
/** The key a card's follow-ups are grouped by: a card reopened after it ended is a new round. */
export const cardGroupKey = (cardId: string, round: number) =>
  `pipelines.card:${cardId}:${Math.max(1, Math.floor(round) || 1)}`;
