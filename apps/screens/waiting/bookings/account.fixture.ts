// The sample data of AccountView's mock-ups: each one's rows and data, in the operation's output
// shape.
import type { AccountViewProps } from "./account.tsx";

export const fixture = {
  /** Frame 82874. */
  main: {
    membershipName: "The Athlete",
    line: "$65 a week · next payment Mon 14 Dec",
    name: "Nina Kowalski",
    detail: "Set",
    detail2: "Visa ending 4242",
  },
} satisfies Record<string, Partial<AccountViewProps>>;
