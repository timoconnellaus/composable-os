// The timesheets screen's own words (time.tsx) come from the pack's words file, filled with the
// host's figures: no key is left showing, and a count of one reads as one.
import { describe, expect, it } from "vitest";
import { timeProps } from "../blocks/rostering-time/time.tsx";

type Waiting = NonNullable<Parameters<typeof timeProps>[0]>;

const item = (account: string, name: string, minutes: number) => ({
  account,
  name,
  entry: { minutes, localDate: "2026-06-02" },
  shift: { startsAt: "2026-06-02T08:00:00.000Z", endsAt: "2026-06-02T12:00:00.000Z" },
});

describe("timeProps", () => {
  it("writes the week, the people waiting and each row in words", () => {
    const waiting = {
      from: "2026-06-01",
      to: "2026-06-07",
      tolerance: 5,
      items: [item("a", "Pat Lee", 300)],
    } as unknown as Waiting;
    const props = timeProps(waiting);
    expect(props.weekTitle).toMatch(/^Week ending /);
    expect(props.detail).toBe("1 person waiting");
    expect(props.attentionLabel).toBe("Needs attention");
    expect(props.workRows[0]).toMatchObject({ title: "Pat Lee", line: "1 entry" });
    expect(props.workRows[0]?.attention).toMatch(/ over$/);
    expect(props.workRows[0]?.fact3).toMatch(/^Last worked /);
    expect(JSON.stringify(props)).not.toContain("trade.");
  });

  it("is titled Timesheets, with nobody waiting, before the host answers", () => {
    const props = timeProps(undefined);
    expect(props.weekTitle).toBe("Timesheets");
    expect(props.detail).toBe("0 people waiting");
    expect(props.detail3).toBe("None");
  });
});
