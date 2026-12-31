// Bring a friend's dummy data (stage 181): Hannah Okafor's plan gives two free guest visits a month, one
// is left, and Nia Roberts is coming to Reformer with her waiver signed. Tom has not signed yet.
import {
  createGuestsHooks,
  GUESTS_HOOKS_CALL,
  type GuestsOperations,
  type GuestTarget,
} from "@composable-os/client";
import { at, fakeClient, react, TIME_ZONE } from "../../src/fake.ts";

type Out<N extends keyof GuestsOperations> = GuestsOperations[N]["output"];

const reformer = { object: "bookings.class", id: "bok_cls_reformer" };

export const myGuests: Out<"me.guests"> = {
  on: true,
  visits: true,
  memberThere: true,
  youngest: 16,
  free: [{ plan: "Unlimited", left: 1, of: 2, per: "month", again: "2026-04-01" }],
  to: [
    {
      to: reformer,
      title: "Reformer",
      startsAt: at("06:00", "2026-03-12"),
      timezone: TIME_ZONE,
    },
  ],
  coming: [
    {
      id: "gvs_nia",
      name: "Nia Roberts",
      title: "Reformer",
      startsAt: at("06:00", "2026-03-12"),
      allDay: false,
      timezone: TIME_ZONE,
      location: "Kestrel Lane Gym",
      record: reformer,
      ready: true,
      emailed: true,
    },
    {
      id: "gvs_tom",
      name: "Tom",
      title: null,
      startsAt: at("00:00", "2026-03-14"),
      allDay: true,
      timezone: TIME_ZONE,
      location: "Kestrel Lane Gym",
      record: null,
      ready: false,
      emailed: false,
    },
  ],
  before: [{ visitId: "gvs_before", name: "Nia Roberts" }],
};

const free: Out<"me.guests.check">["cost"] = {
  pay: "free",
  amount: null,
  currency: null,
  free: { left: 0, of: 2, per: "month" },
  pass: null,
};

/** The guest hooks, answering for Hannah; `mine` for somebody else. */
export const guestsFor = (mine: Out<"me.guests"> = myGuests) =>
  createGuestsHooks(
    react,
    fakeClient<GuestsOperations>(GUESTS_HOOKS_CALL, {
      "me.guests": mine,
      "me.guests.check": ({ to }: { to: GuestTarget }) => ({
        title: "day" in to ? "A visit" : "Reformer",
        startsAt: "day" in to ? at("00:00", to.day) : at("06:00", "2026-03-12"),
        allDay: "day" in to,
        timezone: TIME_ZONE,
        bookBoth: false,
        cost: free,
      }),
    }),
  );

export const guestsHooks = guestsFor();
