// Community's names, in one place: its objects, its permission and the reasons a report gives.
export const GROUP = "community.group";
export const MEMBER = "community.member";
export const POST = "community.post";
export const COMMENT = "community.comment";
export const LIKE = "community.like";
export const REPORT = "community.report";
export const BLOCK = "community.block";
export const PROFILE = "community.profile";
/** What was said in a group's chat, a like of it, and what one person read and chose there. */
export const MESSAGE = "community.message";
export const MESSAGE_LIKE = "community.messagelike";
export const CHAT_MARK = "community.chatmark";

/** Which of a chat's messages alert someone on their phone. */
export const ALERTS = ["all", "replies", "none"] as const;

/** Reading the group chats and writing in them: any member of staff, a {term:staffmember} too. */
export const CHATS = "community:chats";
/** Looking at what was reported: restricted, so admins hold it and whoever they choose. */
export const CHECK = "community:check";

/** The most letters in a post or a comment. */
export const MAX_WORDS = 2000;
/** A post's photos, in order: a field each (ADR 2100). */
export const PHOTOS = ["photo1", "photo2", "photo3", "photo4"] as const;
/** Days a person is paused by "Remove and pause". */
export const PAUSE_DAYS = 7;

/**
 * Why someone reports, in the order they are offered. `in_photo` is not offered on a post's
 * words: a screen that shows photos offers it ("I'm in this photo, take it down").
 */
export const REASONS = [
  { value: "unkind", label: "Unkind or bullying" },
  { value: "no_consent", label: "A photo of someone who didn't agree" },
  { value: "spam", label: "Selling or spam" },
  { value: "unsafe", label: "Something unsafe" },
  { value: "other", label: "Something else" },
  { value: "in_photo", label: "I'm in this photo, take it down" },
] as const;
export type Reason = (typeof REASONS)[number]["value"];
export const REASON_VALUES = REASONS.map((r) => r.value) as [Reason, ...Reason[]];

export interface HostRecord {
  id: string;
  createdAt?: string | null;
  values: Record<string, unknown>;
}
export interface Page {
  items: HostRecord[];
  nextCursor: string | null;
}

// --- Challenges (stage 184, ADR 2440) ------------------------------------------------------------

export const CHALLENGE = "community.challenge";
export const ENTRY = "community.entry";
export const LOG = "community.log";

/** What a challenge counts. Body weight and body fat are not here and never may be (ADR 2440). */
export const COUNTS = [
  { value: "classes", label: "Classes" },
  { value: "visits", label: "Visits" },
  { value: "workouts", label: "Their own workouts" },
  { value: "log", label: "A number they log" },
  { value: "test", label: "A result in a test" },
] as const;
export type Counts = (typeof COUNTS)[number]["value"];
export const COUNT_VALUES = COUNTS.map((c) => c.value) as [Counts, ...Counts[]];

/** What a number people log is of. */
export const UNITS = [
  { value: "km", label: "Kilometres" },
  { value: "miles", label: "Miles" },
  { value: "metres", label: "Metres" },
  { value: "minutes", label: "Minutes" },
  { value: "hours", label: "Hours" },
  { value: "steps", label: "Steps" },
  { value: "reps", label: "Reps" },
] as const;
export type Unit = (typeof UNITS)[number]["value"];
export const UNIT_VALUES = UNITS.map((u) => u.value) as [Unit, ...Unit[]];

/** The most people one call gives the prize to: a tool has 30 seconds, and each takes a few calls. */
export const GIVE_AT_ONCE = 20;

/** What someone who makes it gets, beside a shout-out. */
export const PRIZES = [
  { value: "none", label: "Nothing extra" },
  { value: "credit", label: "Credit" },
  { value: "product", label: "Something you hand over" },
  { value: "draw", label: "An entry in a draw" },
] as const;
export type Prize = (typeof PRIZES)[number]["value"];
export const PRIZE_VALUES = PRIZES.map((p) => p.value) as [Prize, ...Prize[]];

/** The most one log adds, in any unit: a day of steps, with room. */
export const LOG_MOST = 200_000;
/** Days a finished challenge stays on the Home of those who were in it. */
export const SHOWN_AFTER = 14;
