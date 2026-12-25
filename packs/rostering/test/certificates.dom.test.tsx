// The certificate screens pressed through (stage 186), over a stand-in for the host's answers:
// whoever rosters sees who is missing what and checks one, the business says a children's class
// needs one, and a coach is told theirs runs out and adds the new one. The rules themselves are
// the host's, tried in packages/core/test/staff-certificates.test.ts.
import { act, type ReactNode, useCallback, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { Certificates } from "../blocks/rostering-certificates/certificates.tsx";
import { MyCertificates } from "../blocks/rostering-certificates/my-certificates.tsx";
import { CertificateSetup } from "../blocks/rostering-certificates/setup.tsx";
import {
  type CertificatesAsked,
  type CertificatesTeam,
  createRosteringHooks,
  type PersonCertificates,
  ROSTERING_HOOKS_CALL,
  type RosteringHooks,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Call = (input: unknown) => Promise<unknown>;

function useQuery({
  call,
  input,
  enabled = true,
}: {
  call: Call;
  input: unknown;
  enabled?: boolean;
}) {
  const key = JSON.stringify(input);
  const [state, setState] = useState<{ key?: string; data?: unknown; error?: unknown }>({});
  const refetch = useCallback(async () => {
    try {
      setState({ key, data: await call(JSON.parse(key)) });
    } catch (error) {
      setState({ key, error });
    }
  }, [call, key]);
  useEffect(() => {
    if (enabled) void refetch();
  }, [enabled, refetch]);
  const here = state.key === key;
  return {
    data: here ? state.data : undefined,
    error: here ? (state.error ?? null) : null,
    isPending: enabled && !here,
    refetch,
  };
}
const useMutation = ({ call, mutationFn }: { call?: Call; mutationFn?: Call }) => ({
  isPending: false,
  error: null,
  mutateAsync: call ?? mutationFn,
  reset: () => {},
});

const ME = {
  account: "usr_sam",
  name: "Sam",
  rosters: true,
  pays: false,
  zone: "Australia/Sydney",
  today: "2027-02-01",
  cutoffMinutes: 60,
  uncoveredDays: 14,
};

/** What was asked of the host, in order. */
let asked: [string, unknown][] = [];

function hooksOver(answers: Record<string, unknown>): RosteringHooks {
  const calls = Object.fromEntries(
    [...new Set(Object.values(ROSTERING_HOOKS_CALL).flat())].map((name): [string, Call] => [
      name,
      async (input) => {
        asked.push([name, input]);
        const answer = answers[name];
        if (answer === undefined) throw new Error(`no answer for ${name}`);
        return JSON.parse(JSON.stringify(typeof answer === "function" ? answer(input) : answer));
      },
    ]),
  );
  return createRosteringHooks(
    { useQuery, useMutation } as never,
    {
      operations: calls,
      query: (name: string, input: unknown) => ({ call: calls[name], input }),
      mutation: (name: string) => ({ call: calls[name] }),
    } as never,
  ) as unknown as RosteringHooks;
}

let root: Root | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  asked = [];
});
const settled = () =>
  act(async () => {
    for (let i = 0; i < 5; i += 1) await new Promise((done) => setTimeout(done, 5));
  });
async function mount(node: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root?.render(node));
  await settled();
}
const words = () => document.body.textContent ?? "";
const named = (e: Element) => e.getAttribute("aria-label") ?? e.textContent?.trim() ?? "";
async function press(name: string) {
  const all = [...document.querySelectorAll<HTMLElement>("button")];
  const found = all.find((b) => named(b) === name) ?? all.find((b) => named(b).startsWith(name));
  if (!found) throw new Error(`no button "${name}" among: ${all.map(named).join(" | ")}`);
  await act(async () => found.click());
  await settled();
}
async function type(label: string, value: string) {
  const labelled = [...document.querySelectorAll("label")].find((l) => l.textContent === label);
  const input = document.getElementById(labelled?.htmlFor ?? "") as HTMLInputElement | null;
  if (!input) throw new Error(`no field "${label}"`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const sent = (name: string) => asked.filter(([n]) => n === `x.rostering.${name}`).map(([, i]) => i);

const AID = "crt_aid";
const WWC = "crt_wwc";
const ASKED: CertificatesAsked = {
  certificates: [
    {
      id: AID,
      name: "First aid",
      needed: true,
      lastsMonths: 36,
      needs: [{ object: "role", id: "pack:staffmember" }],
    },
  ],
  rosters: true,
  maySet: true,
  rule: "warn",
  remindDays: [60, 14],
  kinds: [
    {
      object: "bookings.classtype",
      objectLabel: "Class type",
      id: "ct_1",
      name: "Strength",
      children: false,
    },
    {
      object: "bookings.classtype",
      objectLabel: "Class type",
      id: "ct_2",
      name: "Junior Movers",
      children: true,
    },
  ],
  roles: [{ id: "pack:staffmember", label: "Coach" }],
};
const held = (over: Partial<PersonCertificates["held"][number]> = {}) => ({
  id: "sct_1",
  certificate: AID,
  name: "First aid",
  number: "FA-100",
  from: "2024-03-04",
  until: "2027-03-03",
  file: { id: "fil_1", name: "aid.pdf", type: "application/pdf" },
  shown: false,
  checkedBy: "Sam",
  checkedAt: "2024-03-05T00:00:00.000Z",
  ...over,
});
const person = (over: Partial<PersonCertificates> = {}): PersonCertificates => ({
  account: "usr_mei",
  name: "Mei",
  own: false,
  mayCheck: true,
  standing: [
    { certificate: AID, name: "First aid", needed: true, state: "soon", until: "2027-03-03" },
  ],
  held: [held()],
  asked: [{ id: AID, name: "First aid", lastsMonths: 36 }],
  standIns: [],
  ...over,
});

describe("everyone's certificates", () => {
  const team: CertificatesTeam = {
    people: [
      {
        account: "usr_ann",
        name: "Ann",
        certificates: [
          { certificate: AID, name: "First aid", needed: true, state: "fine", until: null },
        ],
      },
      {
        account: "usr_mei",
        name: "Mei",
        certificates: [
          {
            certificate: WWC,
            name: "Working with children check",
            needed: true,
            state: "unchecked",
            until: null,
          },
        ],
      },
      {
        account: "usr_rae",
        name: "Rae",
        certificates: [
          {
            certificate: AID,
            name: "First aid",
            needed: true,
            state: "ran_out",
            until: "2027-01-29",
          },
        ],
      },
    ],
    standIns: [
      {
        object: "bookings.class",
        id: "cls_1",
        title: "Junior Movers",
        startsAt: "2027-02-05T23:00:00.000Z",
        endsAt: "2027-02-06T00:00:00.000Z",
        account: "usr_rae",
        name: "Rae",
        why: ["Rae's First aid ran out on 29 Jan 2027."],
      },
    ],
    truncated: false,
  };

  it("puts what needs doing first, and lists the work to find a stand-in for", async () => {
    await mount(
      <Certificates
        rostering={hooksOver({
          "x.rostering.me": ME,
          "x.rostering.certificatesTeam": team,
          "x.rostering.certificatesAsked": ASKED,
        })}
      />,
    );
    const headings = [...document.querySelectorAll("h2")].map((h) => h.textContent);
    expect(headings).toEqual([
      "Needs a stand-in",
      "Missing or ran out",
      "Waiting for you to check",
      "Fine",
    ]);
    expect(words()).toContain("Rae's First aid ran out on 29 Jan 2027");
    expect(words()).toContain("Sat 6 Feb");
  });

  it("finds a stand-in from the list itself", async () => {
    const work = team.standIns[0];
    await mount(
      <Certificates
        rostering={hooksOver({
          "x.rostering.me": ME,
          "x.rostering.certificatesTeam": team,
          "x.rostering.certificatesAsked": ASKED,
          "x.rostering.week": {
            zone: ME.zone,
            days: [],
            shifts: [{ ...work, person: null, place: null, warnings: [] }],
          },
          "x.rostering.candidates": {
            current: { account: "usr_rae", name: "Rae" },
            pattern: null,
            people: [
              { account: "usr_ann", name: "Ann", eligible: true, clash: false, warnings: [] },
            ],
          },
          "x.rostering.assign": { warnings: [] },
        })}
      />,
    );
    await press("Find a stand-in");
    // The day the class is on where the business is, not the day it is in UTC.
    expect(sent("week")).toEqual([{ from: "2027-02-06", to: "2027-02-06" }]);
    expect(sent("candidates")[0]).toEqual({ object: "bookings.class", id: "cls_1" });
    await press("Put Ann on it");
    expect(sent("assign")).toMatchObject([{ id: "cls_1", account: "usr_ann" }]);
  });

  it("opens one person, and checking theirs is one press", async () => {
    let checked = false;
    await mount(
      <Certificates
        rostering={hooksOver({
          "x.rostering.me": ME,
          "x.rostering.certificatesTeam": team,
          "x.rostering.certificatesAsked": ASKED,
          "x.rostering.certificatesPerson": () =>
            person({ held: [held(checked ? {} : { checkedAt: null, checkedBy: null })] }),
          "x.rostering.certificateCheck": () => {
            checked = true;
            return { id: "sct_1", checked };
          },
        })}
      />,
    );
    await press("Mei");
    expect(sent("certificatesPerson")).toEqual([{ account: "usr_mei" }]);
    expect(words()).toContain("Waiting to be checked");
    await press("Mark as checked");
    expect(sent("certificateCheck")).toEqual([{ id: "sct_1", checked: true }]);
    expect(words()).toContain("Checked by Sam");
    // What is on their page is theirs to choose.
    expect(words()).not.toContain("Show on my page");
  });

  it("asks nothing of the host for somebody who doesn't roster", async () => {
    await mount(
      <Certificates rostering={hooksOver({ "x.rostering.me": { ...ME, rosters: false } })} />,
    );
    expect(words()).toContain("seen only by whoever rosters");
    expect(asked.map(([name]) => name)).toEqual(["x.rostering.me"]);
  });
});

describe("what the business asks for", () => {
  it("every children's class can need a working with children check", async () => {
    await mount(
      <CertificateSetup
        rostering={hooksOver({
          "x.rostering.certificatesAsked": ASKED,
          "x.rostering.certificateSave": (input: object) => ({ id: WWC, ...input }),
        })}
      />,
    );
    expect(words()).toContain("Needed: Coach");
    expect(words()).toContain("Lasts 3 years");
    await press("Working with children check");
    await press("Add all the children's ones");
    await press("Save");
    expect(sent("certificateSave")).toEqual([
      {
        name: "Working with children check",
        needed: true,
        lastsMonths: null,
        needs: [{ object: "bookings.classtype", id: "ct_2" }],
      },
    ]);
    expect(words()).toContain("Working with children check saved");
  });

  it("only an admin changes what one out of date does; others read it", async () => {
    await mount(
      <CertificateSetup
        rostering={hooksOver({
          "x.rostering.certificatesAsked": { ...ASKED, maySet: false, rule: "block" },
        })}
      />,
    );
    expect(words()).toContain("they can't be put on");
    expect(document.querySelectorAll('[role="combobox"]')).toHaveLength(0);
  });
});

describe("your own certificates", () => {
  const mine = person({ own: true, mayCheck: false });

  it("says what runs out, and adding the new one fills in when it ends", async () => {
    await mount(
      <MyCertificates
        rostering={hooksOver({
          "x.rostering.me": { ...ME, rosters: false },
          "x.rostering.certificatesPerson": mine,
          "x.rostering.certificateHold": { id: "sct_2", checked: false },
        })}
      />,
    );
    expect(words()).toContain("Your First aid runs out on 3 Mar. Add the new one.");
    // A checked one is no longer theirs to delete, and may go on their page.
    expect(words()).toContain("Show on my page");
    expect([...document.querySelectorAll("button")].map(named)).not.toContain("Delete First aid");
    await press("Add");
    await type("From", "2027-03-04");
    await type("Number", "FA-200");
    const add = [...document.querySelectorAll<HTMLElement>('button[type="submit"]')].at(-1);
    await act(async () => add?.click());
    await settled();
    expect(sent("certificateHold")).toEqual([
      { certificate: AID, number: "FA-200", from: "2027-03-04", until: "2030-03-03" },
    ]);
    expect(words()).toContain("It counts once it has been checked.");
  });

  it("stops asking once the new one waits to be checked", async () => {
    await mount(
      <MyCertificates
        rostering={hooksOver({
          "x.rostering.me": { ...ME, rosters: false },
          "x.rostering.certificatesPerson": {
            ...mine,
            held: [
              held(),
              held({ id: "sct_2", until: "2030-03-03", checkedAt: null, checkedBy: null }),
            ],
          },
        })}
      />,
    );
    expect(words()).not.toContain("Add the new one.");
    expect(words()).toContain("Waiting to be checked");
  });
});
