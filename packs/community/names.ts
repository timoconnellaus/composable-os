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
