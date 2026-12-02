// The Events slice of the gym product (stage 86 Part J, ADR 1080). It holds only what exists
// today: the Events step (step 4) adds Check-in and moves Who's coming and "Add a guest" onto the
// event. Tickets are a log: on the person, reached by link and search (U31). Ticket types stay in
// Events settings until stage 84 step 12's event editor holds them as its rows: today nothing else
// reaches them.
import type { MenuPlace, MenuSlice } from "../../src/product.ts";

export const eventsPlaces: MenuPlace[] = [
  { key: "events", label: "Events", icon: "ticket", holds: [{ list: "ticketing.event" }] },
];

export const events: MenuSlice = {
  key: "events",
  label: "slice.events",
  icon: "ticket",
  places: ["events"],
  settings: { packs: ["ticketing"], lists: ["ticketing.tickettype"] },
};
