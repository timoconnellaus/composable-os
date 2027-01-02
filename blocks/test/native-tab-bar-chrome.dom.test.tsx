// @vitest-environment happy-dom
// The tab bar on a brand whose bar is not its page: Tradies in light, a dark bar under white
// screens. The bar and its tabs take the chrome's colours, never the page's (the Tradies yellow
// on white cannot be read). React Native drawn by react-native-shim.tsx.
import { Search } from "lucide-react-native";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

vi.mock("../brand.ts", () => ({ brand: { product: { name: "Tradies", mode: "light" } } }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("draws the bar and its tabs in the chrome's colours, the open tab in the chrome's current", async () => {
  const { TabBar } = await import("../native-base/tab-bar.tsx");
  const { brands } = await import("../native-base/brands.ts");
  const { readsOn, theme } = await import("../native-base/theme.ts");
  const look = brands.Tradies.light;
  // The brand's bar is not its page, or this would prove nothing.
  expect(look.chrome).not.toBe(look.background);
  expect(theme.color.chrome).toBe(look.chrome);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() =>
    root.render(
      <TabBar
        tabs={[
          { key: "day", label: "My day", icon: Search },
          { key: "stock", label: "Van stock", icon: Search },
        ]}
        current="day"
        onChange={() => {}}
        inset={24}
      />,
    ),
  );
  expect(host.querySelector<HTMLElement>("[data-ground]")?.dataset.ground).toBe(look.chrome);
  const ink = (label: string) =>
    host.querySelector<HTMLElement>(`[data-label="${label}"] rn-text`)?.dataset.ink ?? "";
  expect(ink("My day")).toBe(look.chromeCurrentText);
  expect(ink("Van stock")).toBe(look.chromeMuted);
  expect(readsOn(ink("My day"), look.chrome)).toBe(true);
  expect(readsOn(ink("Van stock"), look.chrome)).toBe(true);
  act(() => root.unmount());
  host.remove();
});
