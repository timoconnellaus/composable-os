// What a plan can be limited to, and how the plan editor asks for it (stage 151). Its own file,
// with no imports, so a test holds the request to the fields Bookings declares.

/** The field that names each: a class type and a room have a `name`, a one-to-one service a `title`. */
export const PLAN_CHOICE_NAME = {
  "bookings.classtype": "name",
  "bookings.service": "title",
  "bookings.room": "name",
  // What comes with a plan (stage 187).
  "memberships.passtype": "title",
} as const;

export type PlanChoiceOf = keyof typeof PLAN_CHOICE_NAME;

/** The whole request, in order of name. */
export const planChoicesRequest = (of: PlanChoiceOf) => ({
  object: of,
  sort: { field: PLAN_CHOICE_NAME[of], direction: "asc" as const },
  limit: 200,
});
