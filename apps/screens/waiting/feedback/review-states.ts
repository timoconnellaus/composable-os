// A comment's states and their words (stage 98), shared by review mode on the web and the phone.
export type ReviewState = "open" | "seen" | "working" | "fixed" | "done";

export const STATE_LABEL: Record<ReviewState, string> = {
  open: "Open",
  seen: "Seen",
  working: "Working on it",
  fixed: "Fixed",
  done: "Done",
};
