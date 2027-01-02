import { describe, expect, it } from "vitest";
import { byArea, notSent } from "../src/components/settings/mail-to-connect.tsx";

describe("the automatic emails with no address", () => {
  it("counts one and several", () => {
    expect(notSent(1)).toBe("1 automatic email isn't being sent");
    expect(notSent(44)).toBe("44 automatic emails aren't being sent");
  });

  it("lists each under its area", () => {
    const email = (id: string, extensionLabel: string) => ({ id, label: id, extensionLabel });
    const a = email("a", "Bookings");
    const b = email("b", "Shop");
    const c = email("c", "Bookings");
    expect(byArea([a, b, c])).toEqual([
      ["Bookings", [a, c]],
      ["Shop", [b]],
    ]);
  });
});
