// A made-up gym's texts with one person, for the conversation's pictures. Fixture values only.
import type { SavedText, TextMessage, TextThread } from "@composable-os/client";
import { at, dayAfter } from "../../src/fake.ts";

const text = (
  id: string,
  direction: "in" | "out",
  body: string,
  occurredAt: string,
  more: Partial<TextMessage> = {},
): TextMessage => ({
  id,
  direction,
  body,
  source: direction === "in" ? "person" : "staff",
  sourceLabel: null,
  author: null,
  status: direction === "in" ? "received" : "delivered",
  error: null,
  keyword: null,
  segments: 1,
  sendAfter: null,
  occurredAt,
  deliveredAt: null,
  ...more,
});

const dana = { id: "usr_dana", name: "Dana Example" };

export const thread: TextThread = {
  person: { id: "per_aroha", name: "Aroha Example", firstName: "Aroha", number: "0491 570 110" },
  items: [
    text(
      "txm_1",
      "out",
      "Example Gym: You're booked for a free trial class, Thu 26 Feb at 6 pm. Reply STOP to stop",
      at("14:15", dayAfter(-6)),
      { source: "program", sourceLabel: "Free trial booked" },
    ),
    text(
      "txm_2",
      "out",
      "Example Gym: See you at 6 pm today for your free trial. Bring water. Reply STOP to stop",
      at("16:00", dayAfter(-4)),
      { source: "follow_up", sourceLabel: "Class reminder" },
    ),
    text("txm_3", "in", "Thanks! Is there parking?", at("16:12", dayAfter(-4))),
    text(
      "txm_4",
      "out",
      "Yes, free on Foundry Lane after 5 pm. See you soon",
      at("16:20", dayAfter(-4)),
      {
        author: dana,
      },
    ),
    text(
      "txm_5",
      "out",
      "Example Gym: Hi Aroha, our beginners block starts Mon 9 Mar, 6 pm. Reply YES for a place. Reply STOP to stop",
      at("10:02", dayAfter(-1)),
      { source: "campaign", sourceLabel: "Beginners block" },
    ),
    text("txm_6", "in", "Yes please! Can my sister come too?", at("08:41")),
  ],
  earlierCursor: null,
  writer: {
    canText: true,
    refusal: null,
    quietUntil: null,
    mayAnswerNow: false,
    details: [
      { key: "first name", value: "Aroha" },
      { key: "business name", value: "Example Gym" },
      { key: "my first name", value: "Dana" },
    ],
  },
};

export const saved: SavedText[] = [
  {
    id: "svr_1",
    name: "After an enquiry call",
    words: "Hi {first name}, it's {my first name} from {business name}. Good to talk today.",
    starter: true,
    reworded: false,
    readyWhen: null,
    version: 0,
    updatedAt: at("09:00", dayAfter(-30)),
  },
  {
    id: "svr_2",
    name: "Where to park",
    words:
      "There's free parking on Foundry Lane after 5 pm, and the door is the roller door at number 12.",
    starter: false,
    reworded: false,
    readyWhen: null,
    version: 0,
    updatedAt: at("09:00", dayAfter(-12)),
  },
];
