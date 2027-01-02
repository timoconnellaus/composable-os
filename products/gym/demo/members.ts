// The demo gym's members: about 200 fictional people, the plans and passes on sale, what each
// holds (active, paused, ended, failing to pay, on a trial, a class pack), and how each comes to
// class: regulars in the same slots each week, drifters now and then, a few who no-show.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  defined,
  imports,
  localInstant,
  type Random,
  ref,
} from "@composable-os/demo-data";
import { emailOf, FAMILY, GIVEN } from "./names.ts";
import { SERIES } from "./timetable.ts";

export const MEMBER_COUNT = 200;

/** The plans, each with what a week of it costs. */
export const PLANS = [
  {
    key: "unlimited",
    title: "Unlimited",
    summary: "Every class, every week",
    price: 69,
    uses: null,
    per: "week",
    // Books two weeks ahead; the other plans have the gym's usual week.
    opensDays: 14,
  },
  {
    key: "three",
    title: "Three a week",
    summary: "Up to three classes a week",
    price: 52,
    uses: 3,
    per: "week",
  },
  {
    key: "two",
    title: "Two a week",
    summary: "Up to two classes a week",
    price: 39,
    uses: 2,
    per: "week",
  },
  // For some ages only (stages 144 and 163): only the Nair children are on one (family.ts). Kids move
  // to Teens on their 13th birthday.
  {
    key: "teens",
    title: "Teens",
    summary: "Two classes a week",
    price: 30,
    uses: 2,
    per: "week",
    ages: { from: 13, to: 17 },
  },
  {
    key: "kids",
    title: "Kids",
    summary: "Two kids' classes a week",
    price: 24,
    uses: 2,
    per: "week",
    ages: { from: 6, to: 12 },
  },
] as const;
export type PlanKey = (typeof PLANS)[number]["key"];

export const PASS_TYPES = [
  {
    key: "ten",
    title: "10-class pack",
    summary: "Ten classes, three months to use them",
    price: 220,
    uses: 10,
    validDays: 90,
  },
  { key: "dropin", title: "Drop-in", summary: "One class", price: 28, uses: 1, validDays: 7 },
  {
    key: "intro",
    title: "Intro week",
    summary: "Three classes in your first fortnight",
    price: 35,
    uses: 3,
    validDays: 14,
    onePerPerson: true,
  },
] as const;

export type Habit = "regular" | "drifter" | "none";

export interface Member {
  n: number;
  key: string;
  given: string;
  family: string;
  email: string;
  /** Days before the anchor they joined. */
  joined: number;
  holding:
    | {
        kind: "membership";
        plan: PlanKey;
        status: "active" | "paused" | "ended" | "past_due" | "trialing";
        from: number;
        until: number | null;
      }
    | { kind: "pass"; type: "ten" | "intro"; from: number; status: "active" | "void" }
    | null;
  habit: Habit;
  /** The timetable lines they come to (series keys), at most what their plan allows a week. */
  slots: string[];
}

/** The members, deterministic for the seed. */
export function members(r: Random): Member[] {
  const out: Member[] = [];
  for (let n = 1; n <= MEMBER_COUNT; n++) {
    const given = r.pick(GIVEN);
    const family = r.pick(FAMILY);
    const joined = r.chance(0.7) ? r.int(90, 900) : r.int(3, 89);
    let holding: Member["holding"] = null;
    const roll = r.next();
    if (roll < 0.66) {
      holding = {
        kind: "membership",
        plan: r.pick(["unlimited", "three", "three", "two"] as const),
        status: "active",
        from: Math.min(joined, 400),
        until: null,
      };
    } else if (roll < 0.71) {
      holding = {
        kind: "membership",
        plan: r.pick(["three", "two"] as const),
        status: "paused",
        from: Math.min(joined, 400),
        until: null,
      };
    } else if (roll < 0.78) {
      // Left: ended between two and six weeks ago.
      holding = {
        kind: "membership",
        plan: r.pick(["three", "two"] as const),
        status: "ended",
        from: Math.min(joined, 400),
        until: r.int(14, 42),
      };
    } else if (roll < 0.81) {
      holding = {
        kind: "membership",
        plan: r.pick(["unlimited", "three"] as const),
        status: "past_due",
        from: Math.min(joined, 400),
        until: null,
      };
    } else if (roll < 0.83) {
      holding = {
        kind: "membership",
        plan: "three",
        status: "trialing",
        from: Math.min(joined, 6),
        until: null,
      };
    } else if (roll < 0.94) {
      holding = {
        kind: "pass",
        type: r.chance(0.8) ? "ten" : "intro",
        from: Math.min(joined, r.int(5, 50)),
        status: r.chance(0.08) ? "void" : "active",
      };
    }
    const habit: Habit =
      holding === null
        ? "none"
        : holding.kind === "pass"
          ? "drifter"
          : r.chance(0.72)
            ? "regular"
            : "drifter";
    const allowed =
      holding?.kind === "membership" ? (PLANS.find((p) => p.key === holding.plan)?.uses ?? 4) : 1;
    const slots = r.sample(
      SERIES.map((s) => s.key),
      Math.max(1, Math.min(allowed, r.int(1, 3))),
    );
    out.push({
      n,
      key: `member:${n}`,
      given,
      family,
      email: emailOf(given, family, n),
      joined,
      holding,
      habit,
      slots,
    });
  }
  return out;
}

const PHONE = (r: Random) => `+61 4${r.int(10, 99)} ${r.int(100, 999)} ${r.int(100, 999)}`;

export function memberSteps(o: DemoOptions, r: Random, list: Member[]): DemoStep[] {
  const opened = localInstant(addDays(o.anchor, -HISTORY_FOR_SALES), "05:00", o.timeZone);
  const steps: DemoStep[] = [
    ...imports(
      "memberships.plan",
      PLANS.map((p) => ({
        key: `plan:${p.key}`,
        values: defined({
          title: p.title,
          summary: p.summary,
          uses: p.uses ?? undefined,
          per: p.per,
          opensDays: "opensDays" in p ? p.opensDays : undefined,
          covers: ["classes"],
          // Members pause themselves (stage 162), as a new plan starts: 1 to 8 weeks, 8 weeks a
          // year, the contract that much longer. Unlimited costs $5 for each week paused.
          pauseMinDays: 7,
          pauseMaxDays: 60,
          pauseWho: "members",
          pauseUnit: "weeks",
          pauseMin: 1,
          pauseMax: 8,
          pauseMostIn: "year",
          pauseMost: 8,
          pauseFee: p.key === "unlimited" ? "week" : "free",
          pauseFeeAmount: p.key === "unlimited" ? 5 : undefined,
          pauseStarts: "any",
          pauseAdds: true,
          trialDays: p.key === "three" ? 7 : undefined,
          agesFrom: "ages" in p ? p.ages.from : undefined,
          agesTo: "ages" in p ? p.ages.to : undefined,
          agesIn: "ages" in p ? "years" : undefined,
          // What leaving takes (stage 161). It counts for people who join once the gym turns
          // notice and leaving fees on, which the demo does not.
          noticeUnit: "weeks",
          noticeCount: 2,
          ...(p.key === "unlimited"
            ? {
                leaveEarly: "amount",
                leaveAmount: 200,
                leaveReasons: "Injury or illness, Moving away",
              }
            : {}),
          status: "on_sale",
        }),
      })),
      { at: opened },
    ),
    // Paid every 2 weeks with no contract, as the plan editor starts one; Unlimited is less a week
    // on a 12 month contract.
    ...imports(
      "memberships.price",
      [
        ...PLANS.map((p) => ({
          key: `price:${p.key}`,
          values: { plan: ref(`plan:${p.key}`), amount: p.price * 2, unit: "week", count: 2 },
        })),
        {
          key: "price:unlimited:year",
          values: {
            plan: ref("plan:unlimited"),
            amount: 118,
            unit: "week",
            count: 2,
            lengthUnit: "months",
            length: 12,
            contract: true,
            position: 1,
          },
        },
      ],
      { at: opened },
    ),
    {
      key: "plan:kids:too-old",
      op: "record.update",
      input: {
        object: "memberships.plan",
        id: ref("plan:kids"),
        values: { tooOld: "move", tooOldPlan: ref("plan:teens"), tooOldPrice: ref("price:teens") },
      },
      at: opened,
    },
    // Outside the yearly limit, beside the Illness or injury every gym starts with (stage 162).
    ...imports(
      "memberships.pausereason",
      [{ key: "pause-reason:pregnancy", values: { name: "Pregnancy", free: true, proof: false } }],
      { at: opened },
    ),
    // A joining fee on Unlimited without the contract, as gyms often have it (stage 160).
    ...imports(
      "memberships.fee",
      [
        {
          key: "fee:unlimited",
          values: {
            name: "Joining fee",
            plan: ref("plan:unlimited"),
            price: ref("price:unlimited"),
            amount: 75,
            position: 0,
          },
        },
      ],
      { at: opened },
    ),
    ...imports(
      "memberships.passtype",
      PASS_TYPES.map((p) => ({
        key: `passtype:${p.key}`,
        values: defined({
          title: p.title,
          summary: p.summary,
          price: p.price,
          uses: p.uses,
          validDays: p.validDays,
          covers: ["classes"],
          onePerPerson: "onePerPerson" in p ? p.onePerPerson : undefined,
          status: "on_sale",
        }),
      })),
      { at: opened },
    ),
  ];
  // Each person, made on the day they joined (capped to the history the host keeps for the demo).
  for (const m of list) {
    steps.push({
      key: m.key,
      op: "person.create",
      input: defined({
        givenName: m.given,
        familyName: m.family,
        emails: [{ email: m.email }],
        phones: r.chance(0.8) ? [{ number: PHONE(r) }] : undefined,
        location: r.chance(0.5)
          ? r.pick(["North Wollongong", "Thirroul", "Corrimal", "Figtree", "Bulli", "Woonona"])
          : undefined,
      }),
      at: localInstant(
        addDays(o.anchor, -Math.min(m.joined, HISTORY_FOR_SALES)),
        "09:00",
        o.timeZone,
      ),
      makes: { object: "person" },
      together: "people",
    });
  }
  // Passes, given by hand at the desk (a person's act, with the reason) on the day they began.
  for (const m of list) {
    const h = m.holding;
    if (h?.kind !== "pass" || h.status !== "active") continue;
    steps.push({
      key: `pass:${m.n}`,
      op: "x.memberships.givePass",
      input: {
        personId: ref(m.key),
        passTypeId: ref(`passtype:${h.type}`),
        reason: h.type === "intro" ? "Intro week, booked by phone" : "Class pack paid at the desk",
      },
      at: localInstant(addDays(o.anchor, -h.from), "08:30", o.timeZone),
      makes: { object: "memberships.pass", idField: "passId" },
      together: "passes",
      tolerate: ["refused"],
    });
  }
  return steps;
}

/** How far back people and what they hold are dated (the timetable's history and a little more). */
export const HISTORY_FOR_SALES = 190;

/**
 * One member on hold for ten days, their bookings kept, and one who comes only on weekday mornings:
 * what a person's page and a class list look like then (stage 146). Nobody is emailed.
 */
export function holdSteps(o: DemoOptions, list: Member[]): DemoStep[] {
  const regulars = list.filter(
    (m) =>
      m.habit === "regular" && m.holding?.kind === "membership" && m.holding.status === "active",
  );
  const [held, limited] = regulars;
  if (!held || !limited) return [];
  return [
    {
      key: "hold:one",
      op: "person.hold.start",
      input: {
        personId: ref(held.key),
        until: addDays(o.anchor, 10),
        words: "Come and see us at the front desk first.",
        note: "Asked for a break while they move house.",
      },
    },
    {
      key: "limit:one",
      op: "person.limit.set",
      input: {
        personId: ref(limited.key),
        hours: [{ days: [1, 2, 3, 4, 5], from: "06:00", to: "12:00" }],
        until: addDays(o.anchor, 30),
      },
    },
  ];
}

/** Two warned (stage 180): one a first time, one a second time and suspended for a while. */
export function warningSteps(o: DemoOptions, list: Member[]): DemoStep[] {
  const regulars = list.filter(
    (m) =>
      m.habit === "regular" && m.holding?.kind === "membership" && m.holding.status === "active",
  );
  // The last of them: the first are on hold, limited and at the door.
  const [suspended, warned] = regulars.reverse();
  if (!suspended || !warned) return [];
  const warn = (key: string, member: Member, note: string): DemoStep => ({
    key,
    op: "warning.give",
    input: {
      personId: ref(member.key),
      does: "warn",
      note,
      message:
        "Please put your weights back when you're done, so the next person can find them. This is a " +
        "warning. If you see it differently, tell us your side in your account, under Warnings.",
    },
  });
  return [
    warn("warning:one", warned, "Left two plates and a bar on the floor after the 6 am class."),
    warn("warning:two", suspended, "Plates left on the floor again."),
    {
      key: "warning:suspended",
      op: "warning.give",
      input: {
        personId: ref(suspended.key),
        does: "suspend",
        until: addDays(o.anchor, 9),
        // Their bookings stay, so the demo's classes keep the people it put on them.
        bookings: "keep",
        note: "Held the side door open for two people who aren't members.",
        message:
          "You let people in who aren't members, so you're suspended for a while and can't book or " +
          "come in. If you see it differently, tell us your side in your account, under Warnings.",
      },
    },
  ];
}
