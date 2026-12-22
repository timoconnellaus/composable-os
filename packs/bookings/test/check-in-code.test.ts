// The member's check-in code as the app shows it (stage 96 step 9): the host's payload's digits in
// two groups, and the seconds until the host makes the next one.
import { describe, expect, it } from "vitest";
import { codeDigits, secondsUntil } from "../client/index.ts";

describe("codeDigits", () => {
  it("reads the digits after the code's id, in two groups", () => {
    expect(codeDigits("pc_01HZX.48291573")).toBe("4829 1573");
  });
  it("groups an odd count with the longer group first", () => {
    expect(codeDigits("pc_1.4829157")).toBe("4829 157");
  });
});

describe("secondsUntil", () => {
  it("counts whole seconds up to the host's refreshAt", () => {
    const now = Date.parse("2026-12-08T06:21:12.400Z");
    expect(secondsUntil("2026-12-08T06:21:30.000Z", now)).toBe(18);
  });
  it("is never below 0 once the time has passed", () => {
    const now = Date.parse("2026-12-08T06:21:31.000Z");
    expect(secondsUntil("2026-12-08T06:21:30.000Z", now)).toBe(0);
  });
});
