import {
  createTicketingHooks,
  TICKETING_HOOKS_CALL,
  type TicketingOperations,
} from "@composable-os/pack-ticketing/client";
import { WhoIsComing } from "../../../packs/ticketing/blocks/ticketing-who-is-coming/who-is-coming.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { barbecue, going } from "./data/events.ts";

const ticketing = createTicketingHooks(
  react,
  fakeClient<TicketingOperations>(TICKETING_HOOKS_CALL, { "x.ticketing.whoIsComing": going }),
);

export const width = 720;

export default function Preview() {
  return <WhoIsComing ticketing={ticketing} eventId={barbecue.id} />;
}
