// What a member is told before a pass ends (stages 170 and 182): at 14 days and 3, and with 3 the
// plan to follow it; and every reason nothing is sent. Who it goes to and what it says are the
// host's, from the declaration.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import memberships from "../index.ts";

const ZONE = "Australia/Sydney";
/** 9 am in Sydney on Mon 1 February 2027. */
const PERIOD = "2027-02-01T09:00";
/** The last moment of a day in Sydney's summer. */
const lastOf = (date: string) => new Date(Date.parse(`${date}T12:59:59.999Z`)).toISOString();
const PASS = {
  id: "pas_intro",
  title: "Intro month",
  person: "per_noor",
  passtype: "pty_intro",
  status: "active",
  from: "2027-01-05T13:00:00.000Z",
  until: lastOf("2027-02-04"),
};

function host(
  more: {
    pass?: object;
    passes?: object[];
    memberships?: object[];
    type?: object;
    plan?: object;
    left?: number | null;
  } = {},
  fits: { who?: boolean; ages?: boolean | null } = {},
) {
  const { who = true, ages = null } = fits;
  return createTestHost(memberships, {
    records: {
      "memberships.plan": [{ id: "pln_two", title: "Two a week", status: "on_sale", ...more.plan }],
      "memberships.passtype": [
        { id: "pty_intro", title: "Intro month", suggestPlan: "pln_two", ...more.type },
      ],
      "memberships.pass": [{ ...PASS, ...more.pass }, ...(more.passes ?? [])],
      "memberships.membership": more.memberships ?? [],
    } as never,
    operations: {
      "settings.timezone": () => ({ timezone: ZONE }),
      "allowance.list": (input) => ({
        items: (input.ids as string[]).map((id) => ({
          id,
          period: { left: more.left === undefined ? 4 : more.left },
        })),
      }),
      "person.whoFits": () => ({ items: [{ fits: who }] }),
      "person.agesFit": () => ({ items: [{ fits: ages }] }),
    },
  });
}

async function sends(h: ReturnType<typeof host>, period = PERIOD) {
  await h.runAutomation("passEnding", { period });
  return h.routineSends.map(({ step: _step, ...send }) => send);
}
const NOTHING = { suggestPlan: null };
const RUNNING_OUT = { kind: "passRunningOut", record: PASS.id, message: "ends" };

describe("the message before a pass ends", () => {
  it("is declared for every morning; the plan is a follow-up anyone may stop", () => {
    // The other packs' objects it names (class types) are not in this host.
    const issues = host().issues.filter((issue) => !issue.message.includes("bookings."));
    expect(issues).toEqual([]);
    expect(memberships.automations?.passEnding?.trigger).toEqual({
      type: "schedule",
      cron: "0 9 * * *",
    });
    expect(memberships.routineMail?.passEnding?.purpose).toBe("follow_up");
    expect(memberships.routineMail?.passRunningOut?.channels).toEqual(["email", "text", "push"]);
  });

  it("suggests the plan the pass type names, instead of saying it runs out", async () => {
    expect(await sends(host())).toEqual([{ kind: "passEnding", record: PASS.id }]);
  });

  it("says it is running out at 14 days and at 3, and on no day between", async () => {
    const told: string[] = [];
    for (let day = 15; day <= 31; day += 1) {
      if ((await sends(host({ type: NOTHING }), `2027-01-${day}T09:00`)).length) {
        told.push(`2027-01-${day}`);
      }
    }
    expect(told).toEqual(["2027-01-21"]);
    expect(await sends(host({ type: NOTHING }))).toEqual([RUNNING_OUT]);
  });

  it("says a plan not on sale, or not for them, by saying only that it runs out", async () => {
    expect(await sends(host({ plan: { status: "draft" } }))).toEqual([RUNNING_OUT]);
    expect(await sends(host({}, { who: false }))).toEqual([RUNNING_OUT]);
    expect(await sends(host({}, { ages: false }))).toEqual([RUNNING_OUT]);
  });

  it("says when one that has not started must start by", async () => {
    const waiting = { from: null, starts: "visit", days: 21 };
    expect(await sends(host({ type: NOTHING, pass: waiting }))).toEqual([
      { kind: "passRunningOut", record: PASS.id, message: "notStarted" },
    ]);
  });

  it("says nothing of one used up, or that was never that long", async () => {
    expect(await sends(host({ left: 0 }))).toEqual([]);
    expect(await sends(host({ type: NOTHING, left: null }))).toHaveLength(1);
    const day = { from: "2027-02-01T13:00:00.000Z" };
    expect(await sends(host({ type: NOTHING, pass: day }))).toEqual([]);
  });

  it("says nothing to someone with a membership or a pass that goes on longer", async () => {
    const theirs = { person: PASS.person };
    const until = lastOf("2027-05-01");
    expect(
      await sends(host({ memberships: [{ id: "mem_1", ...theirs, status: "active" }] })),
    ).toEqual([]);
    expect(
      await sends(host({ passes: [{ id: "pas_2", ...theirs, status: "active", until }] })),
    ).toEqual([]);
    // One that has ended, or is someone else's, is no reason.
    expect(
      await sends(
        host({
          memberships: [
            { id: "mem_1", ...theirs, status: "ended" },
            { id: "mem_2", person: "per_other", status: "active" },
          ],
        }),
      ),
    ).toHaveLength(1);
  });
});
