// localDay is the business's calendar day, not UTC's and not the device's: a paper agreement
// signed at 9am in Sydney is dated that day, also when the owner looks from another country. In
// Node, not workerd, because workerd's clock is always UTC and a Worker never keeps a page's zone.
import { setDisplayZone } from "@composable-os/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const original = process.env.TZ;
let format: typeof import("../src/lib/format.ts");

beforeAll(async () => {
  // The device is in Los Angeles; the business is in Sydney.
  process.env.TZ = "America/Los_Angeles";
  format = await import("../src/lib/format.ts");
});

afterAll(() => {
  process.env.TZ = original;
  setDisplayZone(null);
});

describe("localDay", () => {
  const morning = new Date("2024-03-01T22:00:00.000Z"); // 9am on 2 March in Sydney

  it("is the device's day until the page knows where the business is", () => {
    setDisplayZone(null);
    expect(format.localDay(morning)).toBe("2024-03-01");
  });

  it("is the business's day where UTC's and the device's are still the day before", () => {
    setDisplayZone("Australia/Sydney");
    expect(morning.toISOString().slice(0, 10)).toBe("2024-03-01");
    expect(format.localDay(morning)).toBe("2024-03-02");
  });

  it("words a moment in the business's time", () => {
    setDisplayZone("Australia/Sydney");
    expect(format.formatDateTime("2024-03-01T22:05:00.000Z")).toBe("2 Mar 2024, 9:05 am");
  });
});
