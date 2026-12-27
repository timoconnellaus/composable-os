// Who is told of a make-up class nobody has used (stage 182): three days before its last day, and
// the morning after it. What the email says and who gets it are the host's, from the declaration.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import bookings from "../index.ts";

const ZONE = "Australia/Sydney";
/** The last moment of a day in Sydney's summer. */
const lastOf = (date: string) => new Date(Date.parse(`${date}T12:59:59.999Z`)).toISOString();

async function sends(makeUp: Record<string, unknown>, period: string, left = 1) {
  const h = createTestHost(bookings, {
    records: {
      "bookings.makeup": [
        {
          id: "mup_1",
          title: "Strength",
          person: "per_leo",
          state: "ready",
          until: lastOf("2027-02-28"),
          ...makeUp,
        },
      ],
    } as never,
    operations: {
      "settings.timezone": () => ({ timezone: ZONE }),
      "allowance.list": (input) => ({
        items: (input.ids as string[]).map((id) => ({ id, period: { left } })),
      }),
    },
  });
  await h.runAutomation("makeUpEnding", { period });
  return h.routineSends.map(({ step: _step, ...send }) => send);
}

describe("a make-up class running out", () => {
  it("is told 3 days before its last day and the day after it, and on no other", async () => {
    const told: Record<string, unknown> = {};
    for (const date of ["2027-02-14", "2027-02-24", "2027-02-25", "2027-02-26", "2027-02-28"]) {
      const sent = await sends({}, `${date}T09:00`);
      if (sent.length) told[date] = sent;
    }
    expect(told).toEqual({
      "2027-02-25": [{ kind: "makeUpEnding", record: "mup_1", message: "ending" }],
    });
    expect(await sends({}, "2027-03-01T09:00")).toEqual([
      { kind: "makeUpEnding", record: "mup_1", message: "ended" },
    ]);
    expect(await sends({}, "2027-03-02T09:00")).toEqual([]);
  });

  it("is not told of one used, taken off, or with no last day", async () => {
    for (const period of ["2027-02-25T09:00", "2027-03-01T09:00"]) {
      expect(await sends({}, period, 0)).toEqual([]);
      expect(await sends({ state: "taken_off" }, period)).toEqual([]);
      expect(await sends({ until: null }, period)).toEqual([]);
    }
  });
});
