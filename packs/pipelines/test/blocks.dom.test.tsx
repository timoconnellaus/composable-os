// The Pipelines forms under the one rule for a form's fields (ADR 1317), pressed as a person
// presses them, in a DOM (happy-dom under Node; test/vitest.dom.config.ts): the button is never
// held back for a missing field, a missed field says what it needs under itself, and nothing is
// sent until every required field is filled.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EnquirySheet } from "../blocks/pipelines-board/enquiry-sheet.tsx";
import { Sources } from "../blocks/pipelines-setup/sources.tsx";
import { PIPELINES_WORDS, type PipelinesHooks } from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const answered = (data: unknown) => ({
  data,
  error: null,
  isPending: false,
  refetch: async () => undefined,
});
const sending = (mutateAsync: (input: never) => Promise<unknown>) => ({
  mutate() {},
  mutateAsync,
  data: undefined,
  isPending: false,
  error: null,
});

function hooks(send: (input: never) => Promise<unknown>) {
  return {
    useSources: () => answered({ items: [{ id: "src_walk", name: "Walk-in", how: "staff" }] }),
    usePipelines: () => answered({ items: [] }),
    useSaveSource: () => sending(send),
    useAddCard: () => sending(send),
    useRecordOffers: () => sending(async () => ({})),
  } as unknown as PipelinesHooks;
}

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

async function mount(node: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root?.render(node));
}

const button = (words: string, last = false) => {
  const found = [...document.body.querySelectorAll("button")].filter(
    (b) => b.textContent?.trim() === words,
  );
  return last ? found.at(-1) : found[0];
};
async function press(element: Element | null | undefined) {
  expect(element, "the button").toBeTruthy();
  await act(async () => {
    (element as HTMLElement).click();
  });
}
/** Type into a field the way a person does: the value, then the event React listens to. */
async function type(input: Element | null | undefined, value: string) {
  expect(input, "the field").toBeTruthy();
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    set?.call(input, value);
    input?.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const field = (label: string) => {
  const found = [...document.body.querySelectorAll("label")].find(
    (l) => l.textContent?.replace(/\s+/g, " ").trim() === label,
  );
  return found?.closest('[data-slot="field"]') ?? null;
};
const said = () => document.body.textContent ?? "";

describe("adding a source", () => {
  it("asks for the name under the field and saves nothing until it is given", async () => {
    const save = vi.fn(async () => ({}));
    await mount(<Sources pipelines={hooks(save)} />);
    await press(button("Add source"));
    const add = button("Add source", true);
    expect(add?.hasAttribute("disabled")).toBe(false);

    await press(add);
    expect(save).not.toHaveBeenCalled();
    expect(field("Name")?.textContent).toContain("Add a name");

    await type(field("Name")?.querySelector("input"), "Open day");
    await press(button("Add source", true));
    expect(save).toHaveBeenCalledWith({ name: "Open day" });
  });
});

describe("adding an enquiry", () => {
  const sheet = (add: (input: never) => Promise<unknown>) => (
    <EnquirySheet
      words={PIPELINES_WORDS}
      pipelines={hooks(add)}
      pipelineId="rec_pipeline"
      firstStep="New"
      onClose={() => {}}
      onAdded={() => {}}
    />
  );

  it("marks only the optional fields", async () => {
    await mount(sheet(async () => ({})));
    expect(field("First name")).toBeTruthy();
    expect(field("Last name (optional)")).toBeTruthy();
    expect(field("Email (optional)")).toBeTruthy();
    expect(field("Source")).toBeTruthy();
    expect(said()).not.toContain("required");
  });

  it("says what each missed field needs and adds no card", async () => {
    const add = vi.fn(async () => ({}));
    await mount(sheet(add));
    const submit = button("Add to New");
    expect(submit?.hasAttribute("disabled")).toBe(false);

    await press(submit);
    expect(add).not.toHaveBeenCalled();
    expect(field("First name")?.textContent).toContain("Add a first name");
    expect(field("Mobile")?.textContent).toContain("Add one way to reach them");
    expect(field("Source")?.textContent).toContain("Choose where they came from");
  });

  it("takes an email as the one way to reach them", async () => {
    const add = vi.fn(async () => ({}));
    await mount(sheet(add));
    await press(button("Add to New"));
    await type(field("Email (optional)")?.querySelector("input"), "aroha@example.com");
    expect(field("Mobile")?.textContent).not.toContain("Add one way to reach them");
    // The source is still missing, so nothing is added yet.
    await press(button("Add to New"));
    expect(add).not.toHaveBeenCalled();
  });
});
