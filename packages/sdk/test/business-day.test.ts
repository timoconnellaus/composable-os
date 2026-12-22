// The business's own day: a pack reads the organisation's zone and the date in it, never UTC's.
import { describe, expect, it } from "vitest";
import { addDays, businessDay, businessZone, dateIn } from "../src/index.ts";

const ctxIn = (timezone: unknown) => {
  const calls: string[] = [];
  return {
    calls,
    ops: {
      call: async <T>(operation: string) => {
        calls.push(operation);
        return { timezone } as T;
      },
    },
  } as unknown as Parameters<typeof businessZone>[0] & { calls: string[] };
};

describe("businessZone", () => {
  it("is the organisation's time zone, from its general settings", async () => {
    const ctx = ctxIn("Australia/Sydney");
    expect(await businessZone(ctx)).toBe("Australia/Sydney");
    expect(ctx.calls).toEqual(["settings.get"]);
  });

  it("is UTC when the organisation names none, or one the runtime does not know", async () => {
    expect(await businessZone(ctxIn(""))).toBe("UTC");
    expect(await businessZone(ctxIn(null))).toBe("UTC");
    expect(await businessZone(ctxIn("Mars/Olympus"))).toBe("UTC");
  });
});

describe("businessDay", () => {
  // 09:00 on 23 December in Sydney, 14:00 on 22 December in Los Angeles.
  const at = "2026-12-22T22:00:00.000Z";

  it("is the date where the business is, east or west of UTC", async () => {
    expect(await businessDay(ctxIn("Australia/Sydney"), at)).toBe("2026-12-23");
    expect(await businessDay(ctxIn("America/Los_Angeles"), at)).toBe("2026-12-22");
    expect(await businessDay(ctxIn("America/Los_Angeles"), "2026-12-23T03:00:00.000Z")).toBe(
      "2026-12-22",
    );
    expect(await businessDay(ctxIn(""), at)).toBe("2026-12-22");
  });

  it("is today when no moment is given", async () => {
    expect(await businessDay(ctxIn("UTC"))).toBe(new Date().toISOString().slice(0, 10));
  });

  it("comes with the display helpers a pack needs beside it", () => {
    expect(dateIn(at, "Australia/Sydney")).toBe("2026-12-23");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});
