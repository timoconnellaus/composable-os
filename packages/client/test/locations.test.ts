// What a client app says about more than one location (stage 168): which one a screen opens on,
// when a time names its zone, and that one location shows nothing.
import { describe, expect, it, vi } from "vitest";
import {
  callUrl,
  clockAt,
  homePriceLine,
  keptLocation,
  locationOn,
  locationsToPick,
  type ShownLocation,
} from "../src/index.ts";

const place = (id: string): ShownLocation => ({
  id,
  name: id,
  shortName: null,
  address: null,
  timezone: "Australia/Sydney",
});
const two = [place("a"), place("b")];

describe("which location a screen is about", () => {
  it("with one there is nothing to pick and nothing chosen", () => {
    expect(locationsToPick([place("a")])).toEqual([]);
    expect(locationsToPick(undefined)).toEqual([]);
    expect(locationOn([place("a")], "a", "a")).toBeNull();
  });

  it("the one last looked at, else home, else the first", () => {
    expect(locationOn(two, "a", "b")).toBe("a");
    expect(locationOn(two, null, "b")).toBe("b");
    expect(locationOn(two, null, null)).toBe("a");
  });

  it("one that has gone is not opened", () => {
    expect(locationOn(two, "gone", "b")).toBe("b");
  });

  it("is kept on the phone and heard by every tab", () => {
    const write = vi.fn();
    const read = vi.fn(() => "a");
    const kept = keptLocation({ read, write });
    const heard = vi.fn();
    const stop = kept.subscribe(heard);
    expect(kept.get()).toBe("a");
    kept.set("a");
    expect(write).not.toHaveBeenCalled();
    kept.set("b");
    expect(kept.get()).toBe("b");
    expect(write).toHaveBeenCalledExactlyOnceWith("b");
    expect(heard).toHaveBeenCalledOnce();
    expect(read).toHaveBeenCalledOnce();
    stop();
    kept.set("a");
    expect(heard).toHaveBeenCalledOnce();
  });
});

describe("a time at a location", () => {
  // 6 am on Tuesday 2 June in Perth.
  const at = "2026-06-01T22:00:00.000Z";

  it("is on the location's own clock, with the zone when this phone's clock differs", () => {
    const words = clockAt(at, "Australia/Perth", "Australia/Sydney");
    expect(words).toMatch(/^6:00 am \S+/);
    expect(clockAt(at, "Australia/Perth", "Australia/Perth")).toBe("6:00 am");
  });

  it("does not name a zone whose clock says the same", () => {
    expect(clockAt(at, "Australia/Brisbane", "Australia/Sydney")).toBe("8:00 am");
  });
});

it("says a payment as it is and as it will be", () => {
  const price = {
    subscriptionId: "s",
    title: "Unlimited",
    was: 3200,
    amount: 2700,
    currency: "GBP",
    from: "2027-03-03T00:00:00.000Z",
  };
  expect(homePriceLine({ ...price, every: { interval: "week", count: 1 } })).toMatch(
    /^£32\.00 a week now, £27\.00 a week from 3 Mar/,
  );
  expect(homePriceLine({ ...price, every: { interval: "week", count: 2 } })).toContain(
    "£27.00 every 2 weeks",
  );
});

it("a number is called without its spaces", () => {
  expect(callUrl("+44 (0)191 498 0102")).toBe("tel:+4401914980102");
});
