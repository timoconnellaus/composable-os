// @vitest-environment happy-dom
// Agreeing to a document on a phone: the typed name is two boxes, each heard with whose name it
// is, and it goes to the host as one name.
import type { AgreeInput, AgreementVersion } from "@composable-os/client";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { Agree } from "../native-agree/agree-screen.tsx";
import { inputs, presses } from "./react-native-shim.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
beforeEach(() => {
  presses.length = 0;
  inputs.clear();
});
afterEach(() => act(() => root?.unmount()));

const version: AgreementVersion = {
  id: "ver_1",
  documentId: "doc_1",
  number: 1,
  kind: "waiver",
  title: "Waiver",
  body: { blocks: [] },
  tickLabel: "I agree",
  questions: null,
  how: "typed",
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  hash: "hash",
};

function draw(onAgree: (input: AgreeInput) => void, forName?: string) {
  root = createRoot(document.createElement("div"));
  act(() => root?.render(<Agree version={version} forName={forName ?? null} onAgree={onAgree} />));
}
function type(label: string, text: string) {
  const typed = inputs.get(label);
  if (!typed) throw new Error(`no field is called ${label}: ${[...inputs.keys()].join(" | ")}`);
  act(() => typed(text));
}
async function press(text: string) {
  const found = presses.filter((p) => p.text === text).at(-1);
  if (!found) throw new Error(`nothing to press reads ${text}`);
  await act(async () => found.onPress());
}

it("joins the two boxes into the one name the host keeps", async () => {
  const agreed: AgreeInput[] = [];
  draw((input) => agreed.push(input));
  type("First name, required", " Fixture ");
  type("Last name, required", "Person");
  await press("I agree");
  await press("Agree");
  expect(agreed).toHaveLength(1);
  expect(agreed[0]).toMatchObject({ typedName: "Fixture Person" });
});

it("wants a last name too, and says so once Agree is pressed", async () => {
  const agreed: AgreeInput[] = [];
  draw((input) => agreed.push(input));
  type("First name, required", "Fixture");
  await press("I agree");
  expect([...inputs.keys()].join()).not.toContain("Enter your last name");
  await press("Agree");
  expect(agreed).toHaveLength(0);
  expect([...inputs.keys()].join()).toContain("Enter your last name");
});

it("says whose name is wanted when agreeing for a child", () => {
  draw(() => {}, "Fixture Child");
  expect([...inputs.keys()]).toContain(
    "Your name, as Fixture Child's parent or guardian, First name, required",
  );
});
