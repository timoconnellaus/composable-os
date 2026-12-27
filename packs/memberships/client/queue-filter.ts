// What the memberships queue asks the host for (stage 96 step 9): the subscriptions to a plan
// that need someone. Its own file, with no imports, so the host's tests run the same request.

/**
 * A payment failing or waiting, the first payment not made, paused, or set to end: when its
 * period ends (`cancelAtPeriodEnd`), or on a date set at the payment provider (`cancelAt`), which
 * the provider reports without the flag.
 */
export const membershipsQueueFilter = (planObject: string) => ({
  and: [
    { field: "planObject", op: "eq", value: planObject },
    {
      or: [
        { field: "state", op: "in", value: ["past_due", "unpaid", "incomplete", "paused"] },
        {
          and: [
            { field: "state", op: "in", value: ["active", "trialing"] },
            {
              or: [
                { field: "cancelAtPeriodEnd", op: "eq", value: true },
                { field: "cancelAt", op: "is_not_null" },
              ],
            },
          ],
        },
      ],
    },
  ],
});

/** The whole request: the oldest membership is first. */
export const membershipsQueueRequest = (planObject: string) => ({
  filter: membershipsQueueFilter(planObject),
  sort: { field: "createdAt", direction: "asc" as const },
  limit: 100,
});
