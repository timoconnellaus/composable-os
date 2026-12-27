// The email before an intro ends (stage 170): when it is sent, and every reason it is not. Who it
// goes to and what it says are the host's, from the declaration.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import memberships from "../index.ts";

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const PASS = {
  id: "pas_intro",
  title: "Intro week",
  person: "per_noor",
  passtype: "pty_intro",
  status: "active",
  until: inDays(3),
};

function host(
  more: { passes?: object[]; memberships?: object[]; type?: object; plan?: object } = {},
  fits: { who?: boolean; ages?: boolean | null } = {},
) {
  const { who = true, ages = null } = fits;
  return createTestHost(memberships, {
    records: {
      "memberships.plan": [{ id: "pln_two", title: "Two a week", status: "on_sale", ...more.plan }],
      "memberships.passtype": [
        { id: "pty_intro", title: "Intro week", suggestPlan: "pln_two", ...more.type },
      ],
      "memberships.pass": [PASS, ...(more.passes ?? [])],
      "memberships.membership": more.memberships ?? [],
    } as never,
    operations: {
      "person.whoFits": () => ({ items: [{ fits: who }] }),
      "person.agesFit": () => ({ items: [{ fits: ages }] }),
    },
  });
}

async function sends(h: ReturnType<typeof host>) {
  await h.runAutomation("passEnding", {
    record: { object: "memberships.pass", id: PASS.id },
  });
  return h.routineSends.map(({ step: _step, ...send }) => send);
}

describe("the email before an intro ends", () => {
  it("is declared three days before, as a follow-up anyone may stop", () => {
    // The other packs' objects it names (class types) are not in this host.
    const issues = host().issues.filter((issue) => !issue.message.includes("bookings."));
    expect(issues).toEqual([]);
    expect(memberships.automations?.passEnding?.trigger).toEqual({
      type: "dateRelative",
      object: "memberships.pass",
      field: "until",
      minutesBefore: 4_320,
    });
    expect(memberships.routineMail?.passEnding?.purpose).toBe("follow_up");
  });

  it("suggests the plan the pass type names", async () => {
    expect(await sends(host())).toEqual([{ kind: "passEnding", record: PASS.id }]);
  });

  it("says nothing with no plan to suggest, or one not on sale", async () => {
    expect(await sends(host({ type: { suggestPlan: null } }))).toEqual([]);
    expect(await sends(host({ plan: { status: "draft" } }))).toEqual([]);
  });

  it("says nothing to someone with a membership or a pass that goes on longer", async () => {
    const theirs = { person: PASS.person };
    expect(
      await sends(host({ memberships: [{ id: "mem_1", ...theirs, status: "active" }] })),
    ).toEqual([]);
    expect(
      await sends(
        host({ passes: [{ id: "pas_2", ...theirs, status: "active", until: inDays(60) }] }),
      ),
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

  it("says nothing of a plan that is not for them", async () => {
    expect(await sends(host({}, { who: false }))).toEqual([]);
    expect(await sends(host({}, { ages: false }))).toEqual([]);
  });
});
