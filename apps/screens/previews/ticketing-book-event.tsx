import {
  createTicketingHooks,
  TICKETING_HOOKS_CALL,
  type TicketingOperations,
} from "@composable-os/pack-ticketing/client";
import { BookEvent } from "../../../packs/ticketing/blocks/ticketing-book-event/book-event.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { barbecue, eventAnswers } from "./data/events.ts";

const ticketing = createTicketingHooks(
  react,
  fakeClient<TicketingOperations>(TICKETING_HOOKS_CALL, eventAnswers()),
);

export const width = 640;
export const click = [
  { role: "checkbox", name: "Leo" },
  { role: "button", name: "Add a guest" },
];
export const fill = [
  ["Guest 1's first name", "Sam"],
  ["Guest 1's last name", "Reddy"],
];

export default function Preview() {
  return (
    <BookEvent
      ticketing={ticketing}
      event={barbecue}
      signedIn
      returnUrl="https://example.com/orders"
      messageUrl="https://example.com/contact"
      onStarted={() => undefined}
    />
  );
}
