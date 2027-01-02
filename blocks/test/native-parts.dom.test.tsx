// @vitest-environment happy-dom
// The native base layer's parts for a phone app used on a job (the trades crew app's designs), pressed
// as a person presses them (happy-dom under Node; React Native drawn by react-native-shim.tsx):
// the tab bar's tabs with their icons, the way back, a search that clears, a stepper that stops
// at its limits and turns for a screen reader, a large button, and danger words readable on
// every surface in the light set and the dark one.
import { Search } from "lucide-react-native";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BackHeader } from "../native-base/back-header.tsx";
import { brands } from "../native-base/brands.ts";
import { Button } from "../native-base/button.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { drawsOwnDivider } from "../native-base/list.tsx";
import { Row } from "../native-base/row.tsx";
import { SearchField } from "../native-base/search-field.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Stepper, stepperNext } from "../native-base/stepper.tsx";
import { TabBar } from "../native-base/tab-bar.tsx";
import { isDark, palettes, readsOn, theme } from "../native-base/theme.ts";
import { adjustables, keyboard, modalBack, motion } from "./react-native-shim.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  adjustables.clear();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const draw = (node: ReactNode) => act(() => root.render(node));
const byLabel = (label: string) => {
  const found = host.querySelector(`[data-label="${label}"]`);
  if (!found) throw new Error(`nothing labelled ${label}`);
  return found as HTMLElement;
};
const press = (label: string) => act(() => byLabel(label).click());

describe("TabBar", () => {
  it("names each tab, draws its icon above its label, and changes tab on a press", () => {
    const pressed: string[] = [];
    draw(
      <TabBar
        tabs={[
          { key: "day", label: "My day" },
          { key: "stock", label: "Van stock", icon: Search },
        ]}
        current="day"
        onChange={(key) => pressed.push(key)}
      />,
    );
    const stock = byLabel("Van stock");
    expect(stock.dataset.role).toBe("tab");
    expect(stock.querySelector("[data-icon=search]")).not.toBeNull();
    expect(byLabel("My day").querySelector("rn-icon")).toBeNull();
    press("Van stock");
    expect(pressed).toEqual(["stock"]);
  });

  it("keeps each tab at least 48 high, the larger of Apple's 44pt and Android's 48dp", () => {
    expect(theme.target).toBeGreaterThanOrEqual(48);
  });

  it("leaves the space under it clear, from the inset given or the safe area", () => {
    draw(<TabBar tabs={[{ key: "a", label: "A" }]} current="a" onChange={() => {}} />);
    expect(host.querySelector("rn-safe-area")).not.toBeNull();
    draw(<TabBar tabs={[{ key: "a", label: "A" }]} current="a" onChange={() => {}} inset={34} />);
    expect(host.querySelector("rn-safe-area")).toBeNull();
  });
});

describe("the tab bar's colours", () => {
  it("every brand's open tab and its other tabs read on that brand's bar, light and dark", () => {
    for (const [name, modes] of Object.entries(brands)) {
      for (const [mode, look] of Object.entries(modes)) {
        expect(readsOn(look.chromeCurrent, look.chrome), `${name} ${mode} open tab`).toBe(true);
        expect(readsOn(look.chromeMuted, look.chrome), `${name} ${mode} other tabs`).toBe(true);
      }
    }
  });
});

describe("Sheet", () => {
  it("slides up, and opens at once for somebody who asked for less motion", () => {
    draw(
      <Sheet open onClose={() => {}}>
        <Button label="Cancel" onPress={() => {}} />
      </Sheet>,
    );
    expect(motion.opening).toBe("slide");
    act(() => motion.less(true));
    expect(motion.opening).toBe("none");
    act(() => motion.less(false));
    expect(motion.opening).toBe("slide");
  });

  it("Android's back puts the keyboard away first, and then closes the sheet", () => {
    let closed = 0;
    draw(
      <Sheet open title="Finish visit" onClose={() => closed++}>
        <Button label="Cancel" onPress={() => {}} />
      </Sheet>,
    );
    act(() => keyboard.show());
    act(() => modalBack.press());
    expect(keyboard.up).toBe(false);
    expect(closed).toBe(0);
    act(() => modalBack.press());
    expect(closed).toBe(1);
  });

  it("a keyboard whose going was never heard does not hold the sheet open", () => {
    let closed = 0;
    draw(
      <Sheet open onClose={() => closed++}>
        <Button label="Cancel" onPress={() => {}} />
      </Sheet>,
    );
    act(() => keyboard.show());
    // The phone put it away without saying so.
    keyboard.up = false;
    act(() => modalBack.press());
    act(() => modalBack.press());
    expect(closed).toBe(1);
  });
});

describe("Button", () => {
  it("is still named by its words while busy, when the spinner has none", () => {
    draw(<Button label="Finish visit" busy onPress={() => {}} />);
    expect(byLabel("Finish visit").dataset.role).toBe("button");
    expect(byLabel("Finish visit").textContent).toBe("");
  });
});

describe("BackHeader", () => {
  it("names the way back for where it goes, and offers one action", () => {
    const done: string[] = [];
    draw(
      <BackHeader
        back="Van stock"
        onBack={() => done.push("back")}
        title="Parts used"
        line="Blocked kitchen sink"
        action={{ label: "Add a part", onPress: () => done.push("add") }}
      />,
    );
    press("Back to Van stock");
    expect(host.querySelector("[data-role=header]")?.textContent).toBe("Parts used");
    expect(host.textContent).toContain("Blocked kitchen sink");
    act(() => (host.querySelectorAll("[data-role=button]")[1] as HTMLElement).click());
    expect(done).toEqual(["back", "add"]);
  });
});

describe("SearchField", () => {
  it("is a labelled search, cleared by one press once something is typed", () => {
    const typed: string[] = [];
    draw(<SearchField label="Search parts" value="" onChangeText={(t) => typed.push(t)} />);
    expect(byLabel("Search parts").dataset.role).toBe("search");
    expect(host.querySelector('[data-label="Clear search"]')).toBeNull();
    draw(<SearchField label="Search parts" value="trap" onChangeText={(t) => typed.push(t)} />);
    press("Clear search");
    expect(typed).toEqual([""]);
  });
});

describe("Stepper", () => {
  it("steps by one between its limits", () => {
    expect(stepperNext(2, 1)).toBe(3);
    expect(stepperNext(0, -1)).toBe(0);
    expect(stepperNext(5, 1, { max: 5 })).toBe(5);
    expect(stepperNext(10, -1, { min: 0, step: 5 })).toBe(5);
    expect(stepperNext(2, -1, { min: 1, step: 5 })).toBe(1);
  });

  it("changes on minus and plus, and cannot go below the least", () => {
    let value = 1;
    const drawn = () =>
      draw(
        <Stepper
          label="PVC trap 50 mm"
          value={value}
          onChange={(next) => {
            value = next;
          }}
          max={2}
        />,
      );
    drawn();
    press("Increase PVC trap 50 mm");
    expect(value).toBe(2);
    drawn();
    press("Increase PVC trap 50 mm"); // at the most: nothing happens
    expect(value).toBe(2);
    press("Decrease PVC trap 50 mm");
    expect(value).toBe(1);
    drawn();
    press("Decrease PVC trap 50 mm");
    expect(value).toBe(0);
    drawn();
    press("Decrease PVC trap 50 mm"); // at the least: nothing happens
    expect(value).toBe(0);
  });

  it("reads its label, number and caption, and turns for a screen reader", () => {
    let value = 2;
    draw(
      <Stepper
        size="large"
        label="Cistern inlet valve"
        caption="2 in Van 1"
        value={value}
        onChange={(next) => {
          value = next;
        }}
      />,
    );
    const wheel = adjustables.get("Cistern inlet valve");
    expect(wheel?.value).toBe("2, 2 in Van 1");
    act(() => wheel?.act("increment"));
    expect(value).toBe(3);
    act(() => wheel?.act("decrement"));
    expect(value).toBe(1);
  });
});

describe("Button", () => {
  it("has a large size for a screen's main action", () => {
    const pressed: string[] = [];
    draw(<Button size="large" label="Use 1 on this job" onPress={() => pressed.push("use")} />);
    act(() => (host.querySelector("[data-role=button]") as HTMLElement).click());
    expect(pressed).toEqual(["use"]);
  });
});

/** WCAG's contrast ratio of two `#rrggbb` colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const c = [1, 3, 5].map((at) => {
      const v = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

describe("the theme's danger words (WCAG 2.2 AA, 4.5:1 for text)", () => {
  const backgrounds = { light: ["#ffffff"], dark: ["#09090b", "#18181b"] } as const;
  for (const scheme of ["light", "dark"] as const) {
    const set = palettes[scheme];
    it(`are readable on every surface of the ${scheme} set`, () => {
      for (const behind of [...backgrounds[scheme], set.surface, set.dangerSurface]) {
        expect(contrast(set.dangerText, behind)).toBeGreaterThanOrEqual(4.5);
      }
      for (const behind of [...backgrounds[scheme], set.surface]) {
        expect(contrast(set.muted, behind)).toBeGreaterThanOrEqual(4.5);
      }
      // The danger colour itself marks a border or an icon: 3:1 is enough for those.
      for (const behind of backgrounds[scheme]) {
        expect(contrast(set.danger, behind)).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it("takes the dark set for a dark brand background", () => {
    expect(isDark("#ffffff")).toBe(false);
    expect(isDark("#f4f4f5")).toBe(false);
    expect(isDark("#09090b")).toBe(true);
    expect(isDark("#1e3a8a")).toBe(true);
    expect(theme.color.dangerText).toBe(palettes.light.dangerText);
  });
});

describe("List", () => {
  it("leaves the line to a row that draws its own (as the design's rows do), even wrapped", () => {
    expect(drawsOwnDivider(<ItemRow title="Wall walk" divider />)).toBe(true);
    expect(drawsOwnDivider(<ItemRow title="Wall walk" divider={false} />)).toBe(true);
    expect(
      drawsOwnDivider(
        <div>
          <ItemRow title="Wall walk" divider />
        </div>,
      ),
    ).toBe(true);
    expect(drawsOwnDivider(<Row title="Wall walk" />)).toBe(false);
  });
});
