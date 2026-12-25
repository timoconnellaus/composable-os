import {
  createLocationHooks,
  createOpeningHoursHooks,
  LOCATION_HOOKS_CALL,
  type LocationOperations,
  OPENING_HOURS_HOOKS_CALL,
  type OpeningHoursOperations,
} from "@composable-os/client";
import { LocationPage } from "../../../blocks/web-locations/location-page.tsx";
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

export const width = 760;

export default function Preview() {
  return <LocationPage locations={locations} hours={hours} id="loc_2" />;
}
