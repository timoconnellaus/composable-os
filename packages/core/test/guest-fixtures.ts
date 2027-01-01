// The fixture gym of getting in (door-fixtures.ts), whose members can bring somebody (stage 181): a
// class has a type and so many places, and a room booking is for so many people.
import { doorGym, options, relation } from "./door-fixtures.ts";

// biome-ignore lint/suspicious/noExplicitAny: a declaration changed part by part.
type Any = any;

export const guestGym = (id: string, granted = false): Any => {
  const gym = doorGym(id, granted) as Any;
  const { klass, booking, hire } = gym.objects;
  gym.objects.kind = {
    label: "Class type",
    plural: "Class types",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name", required: true },
      dropIn: { type: "currency", label: "Drop-in" },
    },
    public: { read: ["name"] },
  };
  Object.assign(klass.fields, {
    kind: relation("Class type", `${id}.kind`),
    places: { type: "number", label: "Places" },
    state: { type: "select", label: "State", options: options("on", "off") },
  });
  Object.assign(klass, {
    capacity: { places: "places" },
    states: { field: "state", initial: "on", moves: [{ from: "on", to: "off", by: ["staff"] }] },
    public: { read: ["name", "startsAt", "endsAt", "kind"] },
  });
  Object.assign(booking.fields, {
    state: {
      type: "select",
      label: "State",
      options: options("booked", "attended", "cancelled", "called_off", "no_show"),
    },
    paidOtherwise: { type: "boolean", label: "Paid another way", readOnly: true },
    guestOf: { ...relation("Guest of", "person"), readOnly: true },
  });
  booking.states = {
    field: "state",
    initial: "booked",
    requests: { cancel: ["cancelled"] },
    follows: { relation: "klass", when: { off: "called_off" }, from: ["booked", "attended"] },
    moves: [
      { from: "booked", to: "attended", by: ["staff", "host"] },
      { from: "attended", to: "booked", by: ["staff"] },
      { from: "booked", to: "no_show", by: ["staff"] },
      { from: ["booked", "attended"], to: "cancelled", by: ["staff", "customer", "host"] },
      { from: ["booked", "attended"], to: "called_off", by: ["host"], final: true },
    ],
  };
  booking.agesOf.adult = { ...booking.agesOf.adult, release: "cancel" };
  booking.allowance.spends = {
    ...booking.allowance.spends,
    spendIn: ["booked"],
    returnIn: ["cancelled", "called_off"],
    waived: "paidOtherwise",
  };
  booking.personRules = {
    ...booking.personRules,
    what: ["klass.kind"],
    came: { state: "attended", ends: "klass.endsAt", at: "markedAt" },
  };
  booking.claims = { on: "klass", confirmed: ["booked", "attended", "no_show"] };
  booking.unique = [{ fields: ["person", "klass"], states: ["booked", "attended"] }];
  booking.customer = { field: "person", read: ["klass", "state"], write: ["klass", "state"] };
  booking.calendarEntry = {
    starts: "klass.startsAt",
    ends: "klass.endsAt",
    title: "klass.name",
    live: ["booked", "attended"],
  };
  booking.guests = { place: "own", mark: "guestOf" };
  hire.fields.people = { type: "number", label: "People", default: 1, min: 1 };
  hire.states.requests = { cancel: ["cancelled"] };
  hire.states.moves[1].by = ["staff", "customer", "host"];
  hire.customer = { field: "person", read: ["name", "state"], write: ["state"] };
  hire.guests = { place: "inside", people: "people" };
  return gym;
};
