// A fixture gym with plans, passes, classes, one to ones and rooms, for getting in (stage 169) and
// doors that open by themselves (stage 190). The shipped Bookings pack: apps/runner.
import {
  AGES_ADULT,
  adultFields,
  adultWithFields,
  ageFields,
  anywayFields,
} from "@composable-os/sdk";
import { manifest } from "./extension-helpers.ts";

export const options = (...values: string[]) => values.map((value) => ({ value, label: value }));
export const text = (label: string) => ({ type: "text" as const, label });
const at = (label: string) => ({ type: "datetime" as const, label });
export const relation = (label: string, to: string) => ({ type: "relation" as const, label, to });
const sold = (label: string, sellable: Record<string, unknown>) => ({
  label,
  plural: `${label}s`,
  titleField: "title",
  fields: {
    title: { type: "text", label: "Title", required: true },
    price: { type: "currency", label: "Price", currency: "AUD" },
    uses: { type: "number", label: "Uses" },
  },
  public: { read: ["title", "price", "uses"] },
  sellable: { price: "price", ...sellable },
});
const held = (
  label: string,
  plan: string,
  live: string[],
  per: "total" | null,
  readOnly: boolean,
  /** What only a pass has: its days may begin at the first visit. */
  starts = false,
) => ({
  label,
  plural: `${label}s`,
  titleField: "title",
  fields: {
    title: text("Title"),
    person: { ...relation("Member", "person"), readOnly },
    plan: { ...relation("Plan", plan), readOnly },
    uses: { type: "number", label: "Uses", readOnly },
    from: { ...at("From"), readOnly },
    until: { ...at("Until"), readOnly },
    status: { type: "select", label: "Status", options: options(...live, "ended") },
    ...(starts
      ? {
          starts: {
            type: "select",
            label: "Starts",
            options: options("bought", "booking", "visit", "staff"),
            readOnly,
          },
          days: { type: "number", label: "Days", readOnly },
        }
      : {}),
  },
  states: {
    field: "status",
    initial: live[0],
    moves: [
      ...live.flatMap((from) =>
        live.filter((to) => to !== from).map((to) => ({ from, to, by: ["host"] })),
      ),
      { from: live, to: "ended", by: ["host", "staff"], final: true },
    ],
  },
  customer: { field: "person", read: ["title", "until", "status"], write: [] },
  allowance: {
    holds: {
      person: "person",
      uses: "uses",
      per: per ?? "week",
      from: "from",
      until: "until",
      live: live.filter((s) => s !== "paused"),
      ...(per ? {} : { emptyIsUnlimited: true }),
      ...(starts ? { starts: { on: "starts", days: "days" } } : {}),
      spendsOn: { object: "booking" },
    },
  },
});

/** `granted`: as the contract has it, what is held written by the host alone; tests write it. */
export const doorGym = (id: string, granted = false) =>
  manifest(id, {
    objects: {
      plan: sold("Plan", {
        recurring: {
          interval: "month",
          grants: {
            object: "membership",
            set: { person: "subscription.holder", plan: "item", title: "item.title" },
            from: "from",
            until: "until",
            states: {
              trialing: "active",
              active: "active",
              past_due: "active",
              unpaid: "paused",
              paused: "paused",
              ended: "ended",
            },
          },
        },
      }),
      membership: held("Membership", `${id}.plan`, ["active", "paused"], null, granted),
      passtype: sold("Pass type", {
        grants: {
          object: "pass",
          set: { person: "order.person", plan: "item", title: "item.title", uses: "item.uses" },
          void: "ended",
        },
      }),
      pass: held("Pass", `${id}.passtype`, ["active"], "total", granted, true),
      klass: {
        label: "Class",
        plural: "Classes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          startsAt: at("Starts at"),
          endsAt: at("Ends at"),
          // Checking oneself in closes so long after the start (ADR 2331); empty: never.
          closesAfter: { type: "number", label: "Check-in closes (minutes after)" },
          ...ageFields(),
          ...adultFields(),
        },
        ages: AGES_ADULT,
        public: { read: ["name", "startsAt"] },
      },
      // One to ones: marked only from their start, and by the host once over if nobody did.
      session: {
        label: "Session",
        plural: "Sessions",
        titleField: "name",
        fields: {
          name: text("Name"),
          person: relation("Person", "person"),
          startsAt: at("Starts at"),
          endsAt: at("Ends at"),
          state: {
            type: "select",
            label: "State",
            options: options("booked", "attended", "no_show"),
          },
          markedAt: at("Marked at"),
          amount: { type: "currency", label: "To pay" },
          paidAt: at("Paid on"),
          ...anywayFields(),
        },
        states: {
          field: "state",
          initial: "booked",
          moves: [
            {
              from: "booked",
              to: "attended",
              by: ["staff", "host"],
              window: { from: "startsAt" },
              bindsStaff: true,
            },
            { from: "attended", to: "no_show", by: ["staff"] },
            { from: "no_show", to: "attended", by: ["staff"] },
          ],
          after: [{ from: "booked", to: "attended", at: "endsAt", minutesAfter: 30 }],
        },
        customer: { field: "person", read: ["name", "state"], write: [] },
        personRules: {
          person: "person",
          enter: ["booked"],
          at: "startsAt",
          anyway: "anywayRules",
          came: {
            state: "attended",
            ends: "endsAt",
            at: "markedAt",
            paid: { amount: "amount", at: "paidAt" },
          },
        },
      },
      room: {
        label: "Room",
        plural: "Rooms",
        titleField: "name",
        fields: { name: { type: "text", label: "Name", required: true } },
      },
      // A room to themselves: the door it leads to opens for it (stage 190).
      hire: {
        label: "Room booking",
        plural: "Room bookings",
        titleField: "name",
        fields: {
          name: text("Name"),
          person: relation("Person", "person"),
          room: relation("Room", `${id}.room`),
          startsAt: { ...at("Starts at"), required: true },
          endsAt: { ...at("Ends at"), required: true },
          state: {
            type: "select",
            label: "State",
            options: options("booked", "attended", "cancelled"),
          },
          amount: { type: "currency", label: "To pay" },
          paidAt: at("Paid on"),
          ...anywayFields(),
        },
        states: {
          field: "state",
          initial: "booked",
          moves: [
            { from: "booked", to: "attended", by: ["staff", "host"] },
            { from: "booked", to: "cancelled", by: ["staff", "host"], final: true },
          ],
        },
        customer: { field: "person", read: ["name", "state"], write: [] },
        occupies: {
          thing: "room",
          starts: "startsAt",
          ends: "endsAt",
          live: ["booked", "attended"],
        },
        personRules: {
          person: "person",
          enter: ["booked"],
          at: "startsAt",
          what: ["room"],
          cancel: "cancelled",
          anyway: "anywayRules",
          came: {
            state: "attended",
            ends: "endsAt",
            paid: { amount: "amount", at: "paidAt" },
          },
        },
      },
      booking: {
        label: "Booking",
        plural: "Bookings",
        titleField: "name",
        fields: {
          name: text("Name"),
          klass: relation("Class", `${id}.klass`),
          person: relation("Person", "person"),
          holder: text("Paid by"),
          state: {
            type: "select",
            label: "State",
            options: options("booked", "attended", "cancelled"),
          },
          markedAt: at("Marked at"),
          ...adultWithFields(),
          withChild: { type: "boolean", label: "There with a child", readOnly: true },
          ...anywayFields(),
        },
        agesOf: {
          person: "person",
          of: "klass",
          on: "klass.startsAt",
          enter: ["booked"],
          anyway: "anywayRules",
          adult: {
            with: "adult",
            name: "adultName",
            states: ["booked", "attended"],
            same: "klass",
            as: "withChild",
            release: "cancelled",
          },
        },
        states: {
          field: "state",
          initial: "booked",
          moves: [
            { from: "booked", to: "attended", by: ["staff", "host"] },
            { from: "attended", to: "booked", by: ["staff"] },
            { from: ["booked", "attended"], to: "cancelled", by: ["staff", "host"], final: true },
          ],
        },
        allowance: {
          spends: {
            person: "person",
            holder: "holder",
            spendIn: ["booked", "attended"],
            returnIn: ["cancelled"],
          },
        },
        customer: { field: "person", read: ["klass", "state"], write: [] },
        personRules: {
          person: "person",
          enter: ["booked"],
          at: "klass.startsAt",
          what: ["klass"],
          cancel: "cancelled",
          anyway: "anywayRules",
          came: {
            state: "attended",
            ends: "klass.endsAt",
            at: "markedAt",
            closes: [{ until: { at: "klass.startsAt", minutesAfter: "klass.closesAfter" } }],
          },
        },
      },
    },
  } as never);
