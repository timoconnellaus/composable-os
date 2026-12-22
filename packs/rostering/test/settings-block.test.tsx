// Team settings (stage 96 step 13): a sentence's switch shows the business's saved setting, never
// the design's. The view is generated from the design, so the switch's checked is the screen's data;
// settingsProps gives it from core's extensionSettings, and its change saves the setting.
import { describe, expect, it } from "vitest";
import { settingsProps } from "../blocks/rostering-settings/settings.tsx";
import type { ExtensionSettings, SettingValue } from "../client/index.ts";

const settings = (values: Record<string, SettingValue>): ExtensionSettings => ({
  extension: "rostering",
  label: "Rostering",
  settings: {},
  values,
  updatedAt: null,
});

describe("Team settings' switch", () => {
  it("is on or off as the business saved it", () => {
    const save = () => {};
    expect(settingsProps(settings({ recordsTime: true }), "2026-12-08", save).checked).toBe(true);
    expect(settingsProps(settings({ recordsTime: false }), "2026-12-08", save).checked).toBe(false);
    expect(settingsProps(settings({}), "2026-12-08", save).checked).toBe(false);
  });

  it("saves the setting when it is turned", () => {
    const saved: [string, SettingValue][] = [];
    const props = settingsProps(
      settings({ recordsTime: false }),
      "2026-12-08",
      (name: string, value: SettingValue) => saved.push([name, value]),
    );
    expect(props.settingSentencePress4?.switchProps?.checked).toBe(false);
    props.settingSentencePress4?.switchProps?.onCheckedChange?.(true);
    expect(saved).toEqual([["recordsTime", true]]);
  });
});
