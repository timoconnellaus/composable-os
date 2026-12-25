// @vitest-environment happy-dom
// A member reads when the gym is open and staffed (native-opening-hours): what each state says,
// what a gym that has set nothing shows, and what happens with no signal.
import type { OpeningHoursHooks, OpeningNow } from "@composable-os/client";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hoursNow } from "../../apps/screens/previews/data/opening-hours.ts";
import { OpeningHoursScreen } from "../native-opening-hours/opening-hours-screen.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const refetch = vi.fn();
let unmount = () => {};
afterEach(() => {
  unmount();
  refetch.mockClear();
  vi.useRealTimers();
});

function show(data: OpeningNow | undefined, isPending = false): HTMLElement {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const hours = {
    useOpeningNow: () => ({ data, isPending, error: null, refetch }),
  } as unknown as OpeningHoursHooks;
  act(() => root.render(<OpeningHoursScreen hours={hours} onBack={() => {}} />));
  unmount = () => {
    act(() => root.unmount());
    el.remove();
  };
  return el;
}

describe("a member's opening hours", () => {
  it("open day and night with someone on until noon", () => {
    const text = show(hoursNow).textContent;
    expect(text).toContain("Open now");
    expect(text).toContain("Staffed until 12:00 pm");
    expect(text).toContain("Open 24 hours");
    expect(text).toContain("Mon to Fri, 3:30 pm to 7:30 pm");
    // Only rooms that differ are listed.
    expect(text).not.toContain("Weights floor");
    expect(text).toContain("Boxing areaOpen while staffed, until 12:00 pm");
    expect(text).toContain("CrecheOpens tomorrow, 8:45 am");
    expect(text).toContain("Good Friday, Fri 3 AprilNo staff, no classes");
  });

  it("shut: when it opens comes first", () => {
    const text = show({
      ...hoursNow,
      open: { now: false, changesAt: "2026-03-02T15:30:00.000Z", always: false },
      staffed: { now: false, changesAt: "2026-03-02T15:30:00.000Z", always: false },
    }).textContent;
    expect(text).toContain("Closed nowOpens 3:30 pm");
  });

  it("a gym that has set nothing says so", () => {
    const unsaid = { now: null, changesAt: null, always: false };
    const text = show({
      ...hoursNow,
      open: unsaid,
      staffed: unsaid,
      week: { open: null, staffed: null },
      things: [],
      comingUp: [],
    }).textContent;
    expect(text).toContain("No opening hours yet");
    expect(text).not.toContain("Closed");
  });

  it("with no signal it offers to try again", () => {
    const el = show(undefined);
    expect(el.textContent).toContain("We could not load the opening hours");
    const again = [...el.querySelectorAll<HTMLElement>("rn-pressable")].find(
      (b) => b.textContent === "Try again",
    );
    act(() => again?.click());
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("reads again when the next change comes", () => {
    vi.useFakeTimers({ now: new Date(hoursNow.at) });
    show(hoursNow);
    act(() => void vi.advanceTimersByTime(2.5 * 3_600_000 - 1000));
    expect(refetch).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(3000));
    expect(refetch).toHaveBeenCalled();
  });
});
