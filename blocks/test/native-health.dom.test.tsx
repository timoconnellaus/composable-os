// @vitest-environment happy-dom
// Your health on the phone (native-health): the letter that is asked for, sent to the check it is
// for; what was sent waiting to be read; once read, until when, and the line the coaches see; a
// child's, from the parent's app; and nothing of it for a child whose parent answers.
import type { HealthCheck, HealthHooks, MyHealth, SentPhoto } from "@composable-os/client";
import { ApiError, NetworkError } from "@composable-os/client";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  childDaysOff,
  cleared,
  letterSent,
  needsLetter,
} from "../../apps/screens/previews/data/health.ts";
import { type HealthParts, HealthScreen } from "../native-health/health-screen.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const refetch = vi.fn();
const send = vi.fn();
let unmount = () => {};
afterEach(() => {
  unmount();
  refetch.mockReset();
  send.mockReset();
});

const parts = (data: MyHealth | undefined, more: Partial<HealthParts> = {}): HealthParts => ({
  health: {
    useHealth: () => ({ data, isPending: false, error: null, refetch }),
    useSendHealth: () => ({ mutateAsync: send, isPending: false }),
  } as unknown as HealthHooks,
  device: { take: async () => ({ uri: "file:///letter.jpg", name: "letter.jpg" }) },
  upload: vi.fn(async () => ({ id: "mfl_9" }) as SentPhoto),
  ...more,
});

async function draw(node: ReactNode) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  await act(async () => root.render(node));
  unmount = () => {
    act(() => root.unmount());
    el.remove();
  };
  return el;
}
const screen = (data: MyHealth | undefined, more: Partial<HealthParts> = {}) =>
  draw(
    <HealthScreen
      {...parts(data, more)}
      back="Account"
      onBack={() => {}}
      book={{ label: "Book a class", onPress: () => {} }}
    />,
  );
const press = (el: HTMLElement, words: string) =>
  act(async () => {
    const target = [...el.querySelectorAll<HTMLElement>("rn-pressable")].find((n) =>
      n.textContent?.includes(words),
    );
    if (!target) throw new Error(`nothing to press says "${words}": ${el.textContent}`);
    target.click();
  });
const first = (data: MyHealth) => data.people[0]?.checks[0] as HealthCheck;
const withCheck = (data: MyHealth, change: Partial<HealthCheck>): MyHealth => ({
  ...data,
  people: data.people.map((p) => ({ ...p, checks: [{ ...first(data), ...change }] })),
});

describe("Your health", () => {
  it("asks for a letter in plain words, and says when they pay", async () => {
    const el = await screen(needsLetter);
    expect(el.textContent).toContain("We need a letter from your doctor");
    expect(el.textContent).toContain(
      "It should say you're OK to train, and anything to avoid. You can finish joining now. Booking opens when we've read it.",
    );
    expect(el.textContent).toContain("Your first payment starts when you can train.");
    expect(el.textContent).toContain("Only you, Jo and Rosa can read your answers.");
    expect(el.textContent).not.toContain("Book a class");
  });

  it("can be left for later, until the letter is sent", async () => {
    const onBack = vi.fn();
    const el = await draw(<HealthScreen {...parts(needsLetter)} back="Account" onBack={onBack} />);
    await press(el, "I'll do it later");
    expect(onBack).toHaveBeenCalledOnce();
    unmount();
    expect((await screen(letterSent)).textContent).not.toContain("I'll do it later");
  });

  it("sends a photo of the letter as a private file, to the check it is for", async () => {
    const upload = vi.fn(async () => ({ id: "mfl_9" }) as SentPhoto);
    const el = await screen(needsLetter, { upload });
    await press(el, "Take a photo of it");
    expect(upload).toHaveBeenCalledWith(
      expect.objectContaining({ uri: "file:///letter.jpg" }),
      expect.objectContaining({ use: "private" }),
    );
    expect(send).toHaveBeenCalledWith({ checkId: "hck_sam", file: "mfl_9" });
    expect(refetch).toHaveBeenCalled();
  });

  it("keeps a letter the host did not take, to try again without picking it twice", async () => {
    send.mockRejectedValueOnce(new NetworkError("no signal"));
    const el = await screen(needsLetter);
    await press(el, "Take a photo of it");
    expect(el.textContent).toContain("It hasn't been sent. Check your signal and try again.");
    expect(refetch).not.toHaveBeenCalled();
    await press(el, "Try again");
    expect(send).toHaveBeenLastCalledWith({ checkId: "hck_sam", file: "mfl_9" });
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("says a letter is waiting to be read, and takes another", async () => {
    const el = await screen(letterSent);
    expect(el.textContent).toContain("Sent. We'll read it by tomorrow.");
    expect(el.textContent).not.toContain("Take a photo of it");
    await press(el, "Send another letter");
    expect(el.textContent).toContain("Take a photo of it");
  });

  it("asks how they are in their own words, and never sends nothing", async () => {
    const el = await screen(
      withCheck(needsLetter, { wants: "words", asked: "How is your knee now?" }),
    );
    expect(el.textContent).toContain("Tell us how you are");
    expect(el.textContent).toContain("How is your knee now?");
    await press(el, "Send");
    expect(el.textContent).toContain("Say how you are");
    expect(send).not.toHaveBeenCalled();
  });

  it("says until when they are OK to train, with the coaches' line and the way to book", async () => {
    const el = await screen(cleared);
    expect(el.textContent).toContain("You're OK to train");
    expect(el.textContent).toMatch(/Until 2 Aug(ust)? 2026\. We'll remind you two weeks before\./);
    expect(el.textContent).toContain("What we told your staff members");
    expect(el.textContent).toContain("Start light. Talk to Sam before heavy lifts.");
    expect(el.textContent).toContain("Book a class");
  });

  it("names a child's in the parent's app, and says only that a parent answers in the child's", async () => {
    expect((await screen(childDaysOff)).textContent).toMatch(/Leo can't book before then\./);
    unmount();
    const own = await screen({
      ...childDaysOff,
      people: [
        {
          personId: "per_leo",
          firstName: null,
          parentAnswers: true,
          paymentWaits: false,
          checks: [],
        },
      ],
    });
    expect(own.textContent).toContain("Ask your parent or guardian");
    expect(own.textContent).not.toContain("Time off");
  });

  it("gives the host's own words for a refusal", async () => {
    send.mockRejectedValueOnce(new ApiError("conflict", "Nothing is needed for this one.", 409));
    const el = await screen(needsLetter);
    await press(el, "Take a photo of it");
    expect(el.textContent).toContain("Nothing is needed for this one.");
  });
});
