/** What a yes does: only tells staff who read answers, or holds until they read it, until a doctor's letter is read, or for a number of days. */
export const HEALTH_DOES = ["tell", "read", "letter", "days"] as const;
export type HealthDoes = (typeof HEALTH_DOES)[number];
