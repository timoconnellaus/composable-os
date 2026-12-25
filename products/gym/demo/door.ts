// The demo gym's door (stage 169): one door code, nobody under 18 when nobody is on, who to call
// and where things are, an off-peak plan with two stretches a day, and a few members checked in at
// the desk with nothing booked. The code opens no real door.
import { type DemoOptions, type DemoStep, ref, WEEKDAY_KEYS } from "@composable-os/demo-data";
import type { Member } from "./members.ts";

const plan = (key: string) => ({ object: "memberships.plan", id: ref(`plan:${key}`) });

export function doorSteps(_o: DemoOptions, list: Member[]): DemoStep[] {
  const weekdays = WEEKDAY_KEYS.slice(0, 5);
  const regulars = list
    .filter(
      (m) =>
        m.habit === "regular" && m.holding?.kind === "membership" && m.holding.status === "active",
    )
    // The first two are on hold and limited (`holdSteps`).
    .slice(2, 6);
  return [
    { key: "door:code", op: "door.code.set", input: { code: "2580#" } },
    {
      key: "door:settings",
      op: "door.settings.update",
      input: {
        way: "code",
        aloneAge: 18,
        owingDays: 21,
        helpPhone: "0491 570 006",
        defibrillator: "On the wall by the front door",
        firstAid: "Under the front desk",
        plans: [
          {
            // Off-peak: the middle of the day and late on weekdays, and all weekend.
            ...plan("two"),
            getsIn: "hours",
            hours: [
              { days: weekdays, from: "09:00", to: "15:30" },
              { days: weekdays, from: "20:30", to: "23:59" },
              { days: ["sat", "sun"], from: "00:00", to: "00:00" },
            ],
          },
          { ...plan("kids"), getsIn: "bookings", alone: false },
        ],
      },
    },
    ...regulars.map(
      (m): DemoStep => ({
        key: `visit:${m.key}`,
        op: "visit.checkIn",
        input: { personId: ref(m.key) },
      }),
    ),
  ];
}
