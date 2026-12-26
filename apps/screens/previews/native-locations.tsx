import {
  createLocationHooks,
  createOpeningHoursHooks,
  LOCATION_HOOKS_CALL,
  type LocationOperations,
  OPENING_HOURS_HOOKS_CALL,
  type OpeningHoursOperations,
} from "@composable-os/client";
import { LocationScreen } from "../../../blocks/native-locations/location-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { harbourRoadHours, harbourRoadPage } from "./data/locations.ts";

const locations = createLocationHooks(
  react,
  fakeClient<LocationOperations>(LOCATION_HOOKS_CALL, { "location.page": harbourRoadPage }),
);
const hours = createOpeningHoursHooks(
  react,
  fakeClient<OpeningHoursOperations>(OPENING_HOURS_HOOKS_CALL, {
    "openingHours.now": harbourRoadHours,
  }),
);

export default function Preview() {
  return (
    <LocationScreen
      app={{ locations, hours, openUrl: () => {} }}
      id="loc_2"
      back="Book"
      onBack={() => {}}
    />
  );
}
