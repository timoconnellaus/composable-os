// @vitest-environment happy-dom
// The Warnings block (stage 180) used as a person does, over a fake host:
//   1. it says what they were told, until when, and what was said since;
//   2. "Tell us your side" sends what was written, and an empty box sends nothing;
//   3. a refusal keeps what was written and says why, in the host's words;
//   4. one taken back says so and has nothing to answer.

import { ApiError, type MyWarning, type WarningsHooks } from "@composable-os/client";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { YourWarnings } from "../web-account-warnings/warnings.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
});

const WARNING: MyWarning = {
  id: "wrn_1",
  person: { id: "per_1", name: "Priya", self: true },
  does: "suspend",
  about: "Don't let anyone else in",
  told: "You're suspended until Tue 16 February.",
  at: "2027-02-02T01:00:00.000Z",
  from: "2027-02-02T01:00:00.000Z",
  until: "2027-02-15T13:00:00.000Z",
  live: true,
  over: false,
  fee: null,
  takenBackAt: null,
  mayAnswer: true,
  messages: [
    { mine: false, name: null, words: "Call in any time.", at: "2027-02-02T03:00:00.000Z" },
  ],
};

function draw(items: MyWarning[], send = vi.fn(async (_: unknown) => ({ id: "wrn_1" }))) {
  const refetch = vi.fn();
  const warnings = {
    useWarnings: () => ({ data: { items }, isPending: false, error: null, refetch }),
    useAnswerWarning: () => ({ isPending: false, mutateAsync: send }),
  } as unknown as WarningsHooks;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(<YourWarnings warnings={warnings} />));
  return { send, refetch };
}
const button = (words: string) => {
  const found = [...host.querySelectorAll("button")].find((b) => b.textContent === words);
  if (!found) throw new Error(`no button ${words}: ${host.textContent}`);
  return found;
};
const press = (words: string) => act(async () => button(words).click());
const write = (value: string) =>
  act(() => {
    const box = host.querySelector("textarea");
    if (!box) throw new Error("no box");
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(box, value);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });

describe("Warnings in My account", () => {
  it("says what they were told and what was said since", () => {
    draw([WARNING]);
    expect(host.textContent).toContain("Suspended until");
    expect(host.textContent).toContain("Don't let anyone else in");
    expect(host.textContent).toContain("You're suspended until Tue 16 February.");
    expect(host.textContent).toContain("The team");
    expect(host.textContent).toContain("Call in any time.");
  });

  it("names the other parent, and says You only for what the reader wrote", () => {
    const at = "2027-02-02T03:00:00.000Z";
    draw([
      {
        ...WARNING,
        messages: [
          { mine: false, name: "Sam", words: "He was tired.", at },
          { mine: true, name: null, words: "It won't happen again.", at },
        ],
      },
    ]);
    expect([...host.querySelectorAll("li li span.font-medium")].map((s) => s.textContent)).toEqual([
      "Sam",
      "You",
    ]);
  });

  it("sends their side, and nothing when nothing is written", async () => {
    const { send, refetch } = draw([{ ...WARNING, messages: [] }]);
    await press("Tell us your side");
    await press("Send");
    expect(send).not.toHaveBeenCalled();
    expect(host.textContent).toContain("Write something first");
    write("  It was my sister.  ");
    await press("Send");
    expect(send).toHaveBeenCalledWith({ id: "wrn_1", words: "It was my sister." });
    expect(refetch).toHaveBeenCalled();
    expect(host.querySelector("[role=status]")?.textContent).toContain("Sent.");
  });

  it("keeps what was written when it is refused, and says why", async () => {
    const why = "You've written a lot about this. We'll read it and answer.";
    draw(
      [WARNING],
      vi.fn(async () => {
        throw new ApiError("rate_limited", why, 429);
      }),
    );
    await press("Write again");
    write("One more thing");
    await press("Send");
    expect(host.textContent).toContain(why);
    expect(host.querySelector("textarea")?.value).toBe("One more thing");
  });

  it("names a child, and has nothing to answer once it is taken back", () => {
    draw([
      {
        ...WARNING,
        person: { id: "per_2", name: "Leo", self: false },
        does: "fee",
        fee: { amount: 2500, currency: "AUD" },
        takenBackAt: "2027-02-03T01:00:00.000Z",
        mayAnswer: false,
        messages: [],
      },
    ]);
    expect(host.textContent).toContain("Leo: Fee, $25.00");
    expect(host.textContent).toContain("It no longer counts.");
    expect(host.querySelector("button")).toBeNull();
  });
});
