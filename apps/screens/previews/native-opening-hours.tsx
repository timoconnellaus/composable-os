import {
  createOpeningHoursHooks,
  OPENING_HOURS_HOOKS_CALL,
  type OpeningHoursOperations,
} from "@composable-os/client";
import { OpeningHoursScreen } from "../../../blocks/native-opening-hours/opening-hours-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { hoursNow } from "./data/opening-hours.ts";

const hours = createOpeningHoursHooks(
  react,
  fakeClient<OpeningHoursOperations>(OPENING_HOURS_HOOKS_CALL, { "openingHours.now": hoursNow }),
);

export default function Preview() {
  return <OpeningHoursScreen hours={hours} onBack={() => {}} />;
}
