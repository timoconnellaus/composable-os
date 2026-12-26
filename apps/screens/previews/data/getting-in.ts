import type { DoorCode, DoorReason, GetIn } from "@composable-os/client";

// Getting in at the made-up gym, at 9:40 in the evening of the previews' day: open day and night,
// with nobody on until the morning.
export const getInNow: GetIn = {
  location: { id: "loc_1", name: "Kestrel Lane", timezone: "Europe/London" },
  way: "code",
  button: true,
  comeIn: true,
  reason: null,
  at: "2026-03-02T21:40:00.000Z",
  open: true,
  nobodyOn: true,
  staffFrom: "2026-03-03T06:00:00.000Z",
  help: {
    emergency: "000",
    phone: "02 5550 0100",
    defibrillator: "On the wall by the front desk",
    firstAid: "Under the front desk",
    address: "14 Kestrel Lane",
  },
};

export const doorCode: DoorCode = { code: "4417#", showFor: 30, warning: null, reason: null };

export const owes: DoorReason = {
  code: "owing",
  words: "You owe $64.00. Pay it to get in.",
  step: "pay",
  from: null,
  documentIds: [],
};
