// What a tick in Settings → Messages changes (stage 148): the ways one kind of message goes.
import { describe, expect, it } from "vitest";
import { goesBy, type MessageKind, type MessageWay, wayChange } from "../src/lib/message-ways.ts";

const kind = (
  essential: boolean,
  on: MessageWay[],
  all: MessageWay[] = ["email", "text", "push"],
) =>
  ({
    id: "bookings.reminder",
    essential,
    on: on.length > 0,
    channels: all.map((channel) => ({ channel, on: on.includes(channel) })),
  }) as unknown as MessageKind;
const ID = "bookings.reminder";

describe("a tick in Settings → Messages", () => {
  it("one about a booking keeps its email, and is off without it", () => {
    expect(wayChange(kind(true, ["email"]), "push", true)).toEqual({
      channels: { [ID]: { text: false, push: true } },
    });
    expect(wayChange(kind(true, ["email", "push"]), "email", false)).toEqual({
      kinds: { [ID]: false },
    });
    expect(wayChange(kind(true, []), "push", true)).toEqual({
      kinds: { [ID]: true },
      channels: { [ID]: { text: false, push: true } },
    });
  });

  it("any other goes the ways ticked, and is off once none is", () => {
    expect(wayChange(kind(false, ["email", "push"]), "email", false)).toEqual({
      channels: { [ID]: { email: false, text: false, push: true } },
    });
    expect(wayChange(kind(false, ["push"]), "push", false)).toEqual({ kinds: { [ID]: false } });
    expect(wayChange(kind(false, []), "text", true)).toEqual({
      kinds: { [ID]: true },
      channels: { [ID]: { email: false, text: true, push: false } },
    });
  });

  it("one that is only ever emailed is turned on and off", () => {
    const only = (on: MessageWay[]) => kind(true, on, ["email"]);
    expect(goesBy(only(["email"]), "push")).toBeNull();
    expect(wayChange(only(["email"]), "email", false)).toEqual({ kinds: { [ID]: false } });
    expect(wayChange(only([]), "email", true)).toEqual({ kinds: { [ID]: true } });
  });
});
