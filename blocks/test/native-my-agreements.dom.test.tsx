// @vitest-environment happy-dom
// My agreements, for a parent on their phone: a child's documents one by one, in words that name
// the child, then what the child can do now; and what stays out of a parent's reach.
import { type AgreeInput, type AgreementsHooks, wordedForChild } from "@composable-os/client";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  dueForFamily,
  healthForm,
  mine,
  waiver,
} from "../../apps/screens/previews/data/agreements.ts";
import { MyAgreementsScreen } from "../native-my-agreements/my-agreements-screen.tsx";
import { inputs, pad } from "./react-native-shim.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLElement;
let root: Root;
let accepted: AgreeInput[];
let waits: boolean;
/** The child is no longer the parent's: they leave what is due. */
let unlinked: boolean;
beforeEach(() => {
  inputs.clear();
  accepted = [];
  waits = true;
  unlinked = false;
  el = document.createElement("div");
  root = createRoot(el);
});
afterEach(() => act(() => root.unmount()));

const said = () => el.textContent ?? "";
async function press(label: string) {
  const found = [...el.querySelectorAll<HTMLElement>("rn-pressable")].find(
    (n) => n.textContent === label || n.dataset.label === label,
  );
  if (!found) throw new Error(`nothing to press says "${label}": ${said()}`);
  await act(async () => found.click());
  await settle();
}
const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await new Promise((done) => setTimeout(done, 0));
  });
async function type(label: string, text: string) {
  const field = [...inputs].find(([name]) => name.startsWith(`${label}, required`));
  if (!field) throw new Error(`no field ${label}: ${[...inputs.keys()].join(" | ")}`);
  await act(async () => field[1](text));
}

const [me, mia] = dueForFamily.people;
/** Hannah's account: her own terms, and her child's waiver and health questions. */
async function open(props: { childAgreed?: (name: string) => string; canAgree?: boolean } = {}) {
  if (!me || !mia) throw new Error("the previews have no family");
  const { canAgree = true, ...rest } = props;
  const due = [waiver, healthForm].map((version) => ({
    documentId: version.documentId,
    kind: version.kind,
    title: version.title,
    reason: canAgree ? "never" : "guardian",
    version,
  }));
  const agreements = {
    useDue: () => ({
      data: {
        people: [
          me,
          ...(unlinked
            ? []
            : [
                {
                  ...mia,
                  canAgree,
                  due: due.filter((d) => !accepted.some((a) => a.versionId === d.version.id)),
                },
              ]),
        ],
      },
      isPending: false,
      refetch: async () => {},
    }),
    useMine: () => ({ data: mine, isPending: false, refetch: async () => {} }),
    useAcceptance: () => ({ data: undefined, isPending: true }),
    useAccept: () => ({
      mutateAsync: async (input: AgreeInput) => {
        accepted.push(input);
        return { told: waits && accepted.length === 2 };
      },
    }),
  } as unknown as AgreementsHooks;
  await act(async () => root.render(<MyAgreementsScreen agreements={agreements} {...rest} />));
  await settle();
}
/** Both documents, as Mia's parent. */
async function agreeForMia() {
  // Her own terms are due again, so only Mia's reads just that.
  await press("Read and agree");
  expect(said()).toContain("1 of 2 · For Mia Lee");
  await press("I have read the liability waiver and agree to it for Mia.");
  await type("Your name, as Mia's parent or guardian, First name", "Hannah");
  await type("Your name, as Mia's parent or guardian, Last name", "Lee");
  await act(async () =>
    pad.draw([
      [10, 10],
      [40, 30],
      [80, 12],
    ]),
  );
  await press("Agree");
  expect(said()).toContain("Does Mia have an injury that is still healing?");
  const { questions = [], tickLabel } = wordedForChild(healthForm, "Mia");
  for (const q of questions ?? []) await press(`${q.text}: No`);
  await press(tickLabel);
  await press("Agree");
}

it("a child's documents take the screen one by one, and end on what the child can do now", async () => {
  await open({ childAgreed: (name) => `${name} can book now` });
  await agreeForMia();
  expect(accepted.map((a) => a.versionId)).toEqual([waiver.id, healthForm.id]);
  expect(accepted.every((a) => a.forPersonId === mia?.personId)).toBe(true);
  expect(said()).toContain("Mia can book now");
  expect(said()).toContain("We've told them.");
  expect(said()).toContain("Agreed");
  expect(said()).toContain("Answered");
  await press("Done");
  expect(said()).toContain("Your agreements");
  expect(said()).toContain("Nothing to agree to.");
});

it("a child who never asked is not said to have been told", async () => {
  waits = false;
  await open();
  await agreeForMia();
  expect(said()).toContain("Mia's agreements are done");
  expect(said()).not.toContain("We've told them.");
});

it("nothing is recorded for a parent who goes back", async () => {
  await open();
  await press("Read and agree");
  await press("Agreements");
  expect(accepted).toHaveLength(0);
  expect(said()).toContain("Mia Lee's agreements");
});

it("someone who cannot agree for them has nothing to press", async () => {
  await open({ canAgree: false });
  const labels = [...el.querySelectorAll("rn-pressable")].map((n) => n.textContent);
  expect(labels).not.toContain("Read and agree");
});

it("a child unlinked while the form is open is never said to be done", async () => {
  await open({ childAgreed: (name) => `${name} can book now` });
  await press("Read and agree");
  unlinked = true;
  await act(async () => [...inputs.values()][0]?.("H"));
  await settle();
  await press("Try again");
  expect(accepted).toHaveLength(0);
  expect(said()).not.toContain("Mia can book now");
  expect(said()).toContain("Your agreements");
});
