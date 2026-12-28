// Warnings' dummy data (stage 180): Hannah Okafor from account.ts was warned once, answered and had a
// reply, and her son Leo was charged for a lost fob, which was taken back.
import {
  createWarningsHooks,
  WARNINGS_HOOKS_CALL,
  type WarningsOperations,
} from "@composable-os/client";
import { at, fakeClient, react } from "../../src/fake.ts";

type Out<N extends keyof WarningsOperations> = WarningsOperations[N]["output"];

const mine: Out<"me.warnings"> = {
  items: [
    {
      id: "wrn_2",
      person: { id: "per_hannah", name: "Hannah", self: true },
      does: "suspend",
      about: "Don't let anyone else in",
      told: "This is about our house rule: Don't let anyone else in. You're suspended until Mon 16 March, and can't book or come in until then. We've cancelled the 2 bookings you had in that time, and what they used is given back. Payments stop until then. Everything comes back by itself. If you see it differently, tell us your side in your account, under Warnings.",
      at: at("09:10"),
      from: at("09:10"),
      until: at("00:00", "2026-03-16"),
      live: true,
      over: false,
      fee: null,
      takenBackAt: null,
      mayAnswer: true,
      messages: [
        {
          mine: true,
          name: null,
          words: "They were my sister and her partner. I thought a visit was fine.",
          at: at("09:22"),
        },
        {
          mine: false,
          name: null,
          words:
            "Thanks for telling us. Visitors need to sign in at the desk first. Call in and we'll talk it over.",
          at: at("09:28"),
        },
      ],
    },
    {
      id: "wrn_1",
      person: { id: "per_leo", name: "Leo", self: false },
      does: "fee",
      about: "Lost fob",
      told: "We've added a fee of $25.00 for Leo: Lost fob. It's added to your next payment, and you can see it in your account.",
      at: at("16:40", "2026-02-12"),
      from: null,
      until: null,
      live: false,
      over: false,
      fee: { amount: 2500, currency: "AUD" },
      takenBackAt: at("10:05", "2026-02-14"),
      mayAnswer: false,
      messages: [],
    },
  ],
};

/** Every warning hook, answering for Hannah. */
export const warningsHooks = createWarningsHooks(
  react,
  fakeClient<WarningsOperations>(WARNINGS_HOOKS_CALL, { "me.warnings": mine }),
);
