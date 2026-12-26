import {
  createTicketingHooks,
  TICKETING_HOOKS_CALL,
  type TicketingOperations,
} from "@composable-os/pack-ticketing/client";
import { EventPage } from "../../../packs/ticketing/blocks/ticketing-native-events/event-page.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { barbecue, eventAnswers } from "./data/events.ts";
import { payInApp } from "./data/pay.ts";

const ticketing = createTicketingHooks(
  react,
  fakeClient<TicketingOperations>(TICKETING_HOOKS_CALL, eventAnswers()),
);
const pay = payInApp();

/** The family and a guest chosen, as the owner's drawing has it. */
export const click = ["Leo", "Ava", "A guest"].map((who) => ({
  role: "button",
  name: `Increase ${who}`,
}));
export const fill = [
  ["Guest 1's first name", "Sam"],
  ["Guest 1's last name", "Reddy"],
];

export default function Preview() {
  return (
    <EventPage
      ticketing={ticketing}
      pay={pay}
      facts={barbecue}
      sale={barbecue}
      back="Home"
      onBack={() => {}}
    />
  );
}
