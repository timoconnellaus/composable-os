import type {
  HomeLocation,
  LocationOperations,
  LocationPage,
  OpeningNow,
} from "@composable-os/client";
import { hoursNow } from "./opening-hours.ts";

type Out<K extends keyof LocationOperations> = LocationOperations[K]["output"];

// The made-up gym's locations. Most previews are a gym with one, where nothing names it; Harbour
// Road is its second.
const kestrelLane = {
  id: "loc_1",
  name: "Kestrel Lane",
  shortName: "Kestrel",
  address: "14 Kestrel Lane\nNewcastle",
  timezone: "Europe/London",
};
const harbourRoad = {
  id: "loc_2",
  name: "Harbour Road",
  shortName: "Harbour",
  address: "3 Harbour Road\nNewcastle",
  timezone: "Europe/London",
};

export const oneLocation: Out<"location.shown"> = { items: [kestrelLane], home: "loc_1" };
export const twoLocations: Out<"location.shown"> = {
  items: [kestrelLane, harbourRoad],
  home: "loc_1",
};

export const harbourRoadPage: LocationPage = {
  ...harbourRoad,
  phone: "0191 498 0102",
  mapUrl: "https://maps.example.com/harbour-road",
  photo: null,
  gettingThere: "Free parking behind the building. The entrance is on the harbour side.",
  has: [
    { id: "step_free", label: "Step-free entrance" },
    { id: "accessible_toilet", label: "Accessible toilet" },
    { id: "showers", label: "Showers" },
    { id: "lockers", label: "Lockers" },
  ],
};

export const harbourRoadHours: OpeningNow = {
  ...hoursNow,
  location: { id: "loc_2", name: "Harbour Road", timezone: "Europe/London" },
  things: [],
};

/** The member may move, and moving to Harbour Road costs less. */
export const myHome = ({ to }: { to?: string }): HomeLocation => ({
  location: "loc_1",
  chosen: true,
  canChange: true,
  from: null,
  prices:
    to === "loc_2"
      ? [
          {
            subscriptionId: "sub_1",
            title: "Unlimited",
            was: 6400,
            amount: 5400,
            currency: "GBP",
            every: { interval: "week", count: 2 },
            from: "2026-03-12T09:00:00.000Z",
          },
        ]
      : [],
});
