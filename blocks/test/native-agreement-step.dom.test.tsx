// @vitest-environment happy-dom
// What must be agreed to before a booking, on a phone: each document on a screen of its own, what
// is missing said where it is missing, the way back with everything still filled in, and nothing
// recorded until the last button.
import type {
  AgreeInput,
  AgreementsHooks,
  AskedState,
  RefusedDocument,
} from "@composable-os/client";
import { wordedForChild } from "@composable-os/client";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { healthForm, waiver } from "../../apps/screens/previews/data/agreements.ts";
import { AgreementStep } from "../native-agree/agreement-step.tsx";
import { inputs, pad } from "./react-native-shim.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const documents = [waiver, healthForm].map((v) => ({
  documentId: v.documentId,
  title: v.title,
})) as RefusedDocument[];

let el: HTMLElement;
let root: Root;
let accepted: AgreeInput[];
let refuse: Error | null;
let left: number;
let agreedTo: number;
// How long reading what is due again takes, and the booking tried again.
let reading: () => Promise<void>;
let booking: () => Promise<void> | void;
/** What the host says about asking, and what was pressed; null: the client cannot ask. */
let askable: AskedState | null;
let asks: unknown[];
let told: boolean[];
let answerAsk: () => AskedState;
beforeEach(() => {
  askable = null;
  asks = [];
  told = [];
  answerAsk = () => {
    throw new TypeError("offline");
  };
  inputs.clear();
  accepted = [];
  refuse = null;
  left = 0;
  agreedTo = 0;
  reading = async () => {};
  booking = () => {};
  el = document.createElement("div");
  root = createRoot(el);
});
afterEach(() => act(() => root.unmount()));

const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await new Promise((done) => setTimeout(done, 0));
  });

async function draw({ canAgree = true, child = false } = {}) {
  const person = {
    personId: child ? "p_child" : "p_me",
    name: child ? "Fixture Child" : "Fixture Person",
    firstName: child ? "Fixture" : null,
    self: !child,
    canAgree,
  };
  const due = () => ({
    data: {
      people: [
        {
          ...person,
          due: [waiver, healthForm]
            .filter((v) => !accepted.some((a) => a.versionId === v.id))
            .map((version) => ({
              documentId: version.documentId,
              kind: version.kind,
              title: version.title,
              reason: canAgree ? "first" : "guardian",
              version,
            })),
        },
      ],
    },
    isPending: false,
    refetch: () => reading(),
  });
  const accept = () => ({
    mutateAsync: async (input: AgreeInput) => {
      if (refuse && input.versionId === healthForm.id) throw refuse;
      accepted.push(input);
      return { told: child && accepted.length === 2 };
    },
  });
  await act(async () =>
    root.render(
      <AgreementStep
        agreements={
          {
            useDue: due,
            useAccept: accept,
            ...(askable
              ? {
                  useAsked: () => ({ data: askable, isPending: false, refetch: async () => {} }),
                  useAsk: () => ({
                    mutateAsync: async (input: unknown) => {
                      asks.push(input);
                      return answerAsk();
                    },
                  }),
                  useAskBusiness: () => ({
                    mutateAsync: async () => {
                      asks.push("business");
                      return answerAsk();
                    },
                  }),
                }
              : {}),
          } as unknown as Pick<AgreementsHooks, "useDue" | "useAccept">
        }
        documents={child ? documents.map((d) => ({ ...d, personId: person.personId })) : documents}
        back="Evening Spin"
        onBack={() => {
          left += 1;
        }}
        submitLabel="Agree and book class"
        ask={{ about: { object: "bookings.class", id: "cl_spin" }, zone: "UTC" }}
        onAgreed={(result) => {
          told.push(result.told);
          agreedTo += 1;
          return booking();
        }}
      />,
    ),
  );
  await settle();
}
const said = () => el.textContent ?? "";
async function press(words: string) {
  const target = [...el.querySelectorAll<HTMLElement>("rn-pressable")]
    .filter((n) => n.textContent === words || n.dataset.label === words)
    .at(-1);
  if (!target) throw new Error(`nothing to press says "${words}": ${said()}`);
  await act(async () => target.click());
  await settle();
}
async function type(label: string, text: string) {
  const field = [...inputs].find(([name]) => name.startsWith(`${label}, required`));
  if (!field) throw new Error(`no field ${label}: ${[...inputs.keys()].join(" | ")}`);
  await act(async () => field[1](text));
}
const sign = () =>
  act(async () =>
    pad.draw([
      [10, 10],
      [40, 30],
      [80, 12],
    ]),
  );
const typedIn = (label: string) =>
  [...el.querySelectorAll<HTMLElement>("rn-input")].find((n) => n.dataset.label?.startsWith(label))
    ?.textContent;

async function fillWaiver() {
  await press(waiver.tickLabel);
  await type("First name", "Fixture");
  await type("Last name", "Person");
  await sign();
}
async function fillHealth() {
  for (const q of healthForm.questions ?? []) await press(`${q.text}: No`);
  await press(healthForm.tickLabel);
}
/** The same two, in the words a parent or guardian reads. */
async function fillWaiverForChild() {
  const words = wordedForChild(waiver, "Fixture");
  await press(words.tickLabel);
  await type("Your name, as Fixture's parent or guardian, First name", "Fixture");
  await type("Your name, as Fixture's parent or guardian, Last name", "Parent");
  await sign();
}
async function fillHealthForChild() {
  const words = wordedForChild(healthForm, "Fixture");
  for (const q of words.questions ?? []) await press(`${q.text}: No`);
  await press(words.tickLabel);
}

it("one document at a time, and nothing is recorded before the last button", async () => {
  await draw();
  expect(said()).toContain("1 of 2");
  expect(said()).not.toContain("Agree and book class");
  await fillWaiver();
  await press("Agree");
  expect(said()).toContain("2 of 2");
  expect(said()).toContain(healthForm.title);
  expect(accepted).toEqual([]);
  // The same person signs both: their name is typed once.
  expect(typedIn("First name")).toBe("Fixture");
  await fillHealth();
  await press("Agree and book class");
  expect(accepted.map((a) => [a.versionId, a.typedName])).toEqual([
    [waiver.id, "Fixture Person"],
    [healthForm.id, "Fixture Person"],
  ]);
  expect(accepted[0]?.signature?.strokes).toEqual([
    [
      [100, 100],
      [400, 300],
      [800, 120],
    ],
  ]);
  expect(agreedTo).toBe(1);
});

it("says each thing that is missing, and stays", async () => {
  await draw();
  for (const words of ["Tick the box to agree", "Sign in the box"]) {
    expect(said()).not.toContain(words);
  }
  await press("Agree");
  for (const words of [
    "Tick the box to agree",
    "Enter your first name",
    "Enter your last name",
    "Sign in the box",
  ]) {
    expect(said()).toContain(words);
  }
  expect(said()).toContain("1 of 2");
  // Each goes as it is put right.
  await sign();
  expect(said()).not.toContain("Sign in the box");
  await press("Clear signature");
  expect(said()).toContain("Sign in the box");
});

it("goes back to the document before with everything still in it, then to the class", async () => {
  await draw();
  await fillWaiver();
  await press("Agree");
  await press("Agree and book class");
  expect(said()).toContain("Answer yes or no");
  await press(waiver.title);
  expect(said()).toContain("1 of 2");
  expect(typedIn("Last name")).toBe("Person");
  expect(said()).toContain("Clear");
  await press("Agree");
  expect(said()).not.toContain("Answer yes or no");
  await press(waiver.title);
  await press("Evening Spin");
  expect(left).toBe(1);
  expect(accepted).toEqual([]);
});

it("one that was not taken is said there, and only it is sent again", async () => {
  await draw();
  await fillWaiver();
  await press("Agree");
  await fillHealth();
  refuse = new Error("the host is down");
  await press("Agree and book class");
  expect(agreedTo).toBe(0);
  expect(accepted.map((a) => a.versionId)).toEqual([waiver.id]);
  expect(said()).toContain("That did not go through. Please try again.");
  refuse = null;
  await press("Agree and book class");
  expect(accepted.map((a) => a.versionId)).toEqual([waiver.id, healthForm.id]);
  expect(agreedTo).toBe(1);
});

it("for a child: whose it is, and it is recorded for them", async () => {
  await draw({ child: true });
  expect(said()).toContain("1 of 2 · For Fixture Child");
  await fillWaiverForChild();
  await press("Agree");
  await fillHealthForChild();
  await press("Agree and book class");
  expect(accepted).toHaveLength(2);
  expect(told).toEqual([true]);
  expect(accepted.every((a) => (a as { forPersonId?: string }).forPersonId === "p_child")).toBe(
    true,
  );
});

it("a member under 18 is told who can agree for them, with nothing to fill in", async () => {
  await draw({ canAgree: false });
  expect(said()).toContain("A parent or guardian needs to agree to this for you");
  expect(said()).not.toContain("1 of 2");
  expect(el.querySelectorAll("rn-input")).toHaveLength(0);
  await press("Evening Spin");
  expect(left).toBe(1);
});

it("with no connection, what went wrong is said at once and the way back works", async () => {
  await draw();
  await fillWaiver();
  await press("Agree");
  await fillHealth();
  refuse = new Error("no signal");
  reading = () => new Promise(() => {});
  await press("Agree and book class");
  expect(el.querySelector('[data-role="alert"]')?.textContent).toBeTruthy();
  await press("Evening Spin");
  expect(left).toBe(1);
});

it("nothing left to agree to: the booking is tried again once, and stays until its answer", async () => {
  accepted = [waiver, healthForm].map((v) => ({ versionId: v.id }) as AgreeInput);
  let answer = () => {};
  booking = () =>
    new Promise<void>((done) => {
      answer = done;
    });
  await draw();
  await press("Try again");
  for (const node of el.querySelectorAll<HTMLElement>("rn-pressable")) {
    await act(async () => node.click());
  }
  expect(agreedTo).toBe(1);
  expect(left).toBe(0);
  await act(async () => answer());
  await press("Evening Spin");
  expect(left).toBe(1);
});

const HANNAH = { name: "Hannah Okafor", reachable: true, asked: false };
const state = (over: Partial<AskedState> = {}): AskedState => ({
  needsGuardian: true,
  guardians: [HANNAH],
  ask: null,
  businessAskedAt: null,
  agreed: null,
  ...over,
});
const openAsk = (minutesAgo: number, documentIds = documents.map((d) => d.documentId)) => {
  const at = Date.now() - minutesAgo * 60_000;
  return {
    documentIds,
    about: null,
    askedAt: new Date(at).toISOString(),
    againAt: null,
    askAgainFrom: new Date(at + 120 * 60_000).toISOString(),
  };
};
const buttons = () =>
  [...el.querySelectorAll<HTMLElement>("rn-pressable")].map((n) => n.textContent ?? "");

it("a member under 18 asks: who can do it, one press for every document, and who was asked", async () => {
  askable = state({ guardians: [HANNAH, { name: "Sam Okafor", reachable: false, asked: false }] });
  answerAsk = () => state({ guardians: [{ ...HANNAH, asked: true }], ask: openAsk(0) });
  await draw({ canAgree: false });
  expect(said()).toContain("Hannah Okafor can do it on their phone");
  expect(said()).not.toContain("Sam Okafor");
  await press("Ask a parent");
  expect(asks).toEqual([
    {
      documentIds: documents.map((d) => d.documentId),
      about: { object: "bookings.class", id: "cl_spin" },
    },
  ]);
  expect(said()).toContain("We asked Hannah Okafor");
  expect(buttons()).not.toContain("Ask a parent");
});

it("an ask that fails says so and keeps its button; one whose email was refused never says it was sent", async () => {
  askable = state();
  await draw({ canAgree: false });
  await press("Ask a parent");
  expect(said()).toContain("We could not ask just now.");
  answerAsk = () => state({ ask: openAsk(0) });
  await press("Ask a parent");
  expect(said()).toContain("We could not email Hannah Okafor");
  expect(said()).not.toContain("We asked");
});

it("asked already: who it waits for, and Ask again only once the host allows it", async () => {
  askable = state({ guardians: [{ ...HANNAH, asked: true }], ask: openAsk(10) });
  await draw({ canAgree: false });
  expect(said()).toContain("Waiting for Hannah Okafor to agree");
  expect(buttons()).not.toContain("Ask again");
  askable = state({ guardians: [{ ...HANNAH, asked: true }], ask: openAsk(121) });
  await draw({ canAgree: false });
  expect(buttons()).toContain("Ask again");
  // One of the documents was not in that ask: it is asked for as new.
  askable = state({
    guardians: [{ ...HANNAH, asked: true }],
    ask: openAsk(10, [waiver.documentId]),
  });
  await draw({ canAgree: false });
  expect(buttons()).toContain("Ask a parent");
});

it("nobody linked: the business is asked, once a day", async () => {
  askable = state({ guardians: [] });
  answerAsk = () => state({ guardians: [], businessAskedAt: new Date().toISOString() });
  await draw({ canAgree: false });
  expect(said()).toContain("Nobody is linked to your account yet.");
  await press("Ask us to link them");
  expect(asks).toEqual(["business"]);
  expect(said()).toContain("Once your parent or guardian is linked");
  expect(buttons()).not.toContain("Ask us to link them");
});

it("nobody who can be emailed: how else, and nothing to press but the way back", async () => {
  askable = state({ guardians: [{ ...HANNAH, reachable: false }] });
  await draw({ canAgree: false });
  expect(said()).toContain("They can do it in their own account");
  await press("Back");
  expect(left).toBe(1);
  expect(asks).toHaveLength(0);
});

it("a parent answers about the child by name, and learns whether the child is told", async () => {
  await draw({ child: true });
  expect(said()).toContain("1 of 2 · For Fixture Child");
  expect(said()).toContain("agree to it for Fixture.");
  expect(said()).toContain("Your name, as Fixture's parent or guardian");
  await fillWaiverForChild();
  await press("Agree");
  expect(said()).toContain("Answer for Fixture.");
  expect(said()).toContain("Does Fixture have an injury that is still healing?");
  // This one has no words for a parent: whose it is comes first.
  expect(said()).toContain("About Fixture: Are you pregnant");
  expect(said()).not.toContain("Do you have");
});
