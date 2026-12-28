// Dummy data of the Class settings preview: a gym whose Unlimited members book further ahead, with
// two limits on, make-ups for two of its class types, and fees for late cancels and no-shows (which
// start off).
import type { BookingsOperations } from "@composable-os/pack-bookings/client";

type Out<K extends keyof BookingsOperations> = BookingsOperations[K]["output"];

export const bookingSettings: Out<"extensionSettings.list"> = {
  items: [
    {
      extension: "bookings",
      values: {
        opensDays: 7,
        opensMinute: 480,
        closesMinutes: 0,
        payPerClassOpensDays: 3,
        mostAtOnce: 8,
        overlapAllowed: false,
        lateMinutes: 240,
        nightBeforeMinute: 600,
        nightCutoffMinute: 1260,
        afterFree: "uses",
        lateFee: 10,
        noShowFee: 20,
        missedMost: 3,
        missedDays: 30,
        missedHoldDays: 7,
        promotionMinutes: 120,
        reminderMinutes: 180,
        remindWhatToBring: true,
        dropInPrice: 28,
        dropInHoldPercent: 50,
        appointmentOpensDays: 28,
        appointmentClosesMinutes: 720,
        appointmentLateMinutes: 1440,
        appointmentReminderMinutes: 1440,
        feedbackMinutes: 180,
        timetableFor: "everyone",
        placesLeft: "low",
        onlineOpensMinutes: 15,
        payHoldMinutes: 10,
        tellCoachChange: true,
        makeUps: "chosen",
        makeUpMinutes: 240,
        makeUpMost: 2,
        makeUpOver: "at_once",
        makeUpUseBy: "next_month",
      },
    },
  ],
};

const RECORDS: Record<string, Out<"record.list">["items"]> = {
  "memberships.plan": [
    { id: "pln_unlimited", values: { title: "Unlimited", opensDays: 14 } },
    { id: "pln_three", values: { title: "3 a week" } },
  ],
  "memberships.passtype": [{ id: "pst_ten", values: { title: "10-class pass" } }],
  "bookings.classtype": [
    { id: "ct_junior", values: { name: "Junior climbing", makeUps: true } },
    { id: "ct_mobility", values: { name: "Mobility" } },
    { id: "ct_strength", values: { name: "Strength", makeUps: true, makeUpIn: ["ct_mobility"] } },
  ],
};

export const onSale = (input: { object: string }): Out<"record.list"> => ({
  items: RECORDS[input.object] ?? [],
});
