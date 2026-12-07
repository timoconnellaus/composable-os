// Stage 58 step 3: Rostering declares the switch the host reads, "pay counts recorded hours from"
// (`recordedFrom`): a date, empty by default (pay exactly as today), a person's to change.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import rostering from "../index.ts";

describe("Rostering's recordedFrom setting (stage 58 step 3)", () => {
  it("is declared for the host's pay rules, empty by default and a person's to change", () => {
    const host = createTestHost(rostering, {});
    expect(host.issues).toEqual([]);
    const m = host.manifest as unknown as {
      staffing: { settings: Record<string, string> };
      settings: Record<string, { type: string; default?: unknown; personApproves?: boolean }>;
    };
    const key = m.staffing.settings.recordedFrom as string;
    expect(typeof key).toBe("string");
    const setting = m.settings[key];
    expect(setting).toMatchObject({ type: "text", personApproves: true });
    expect(setting?.default ?? "").toBe("");
  });
});
