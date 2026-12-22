// A product's theme on its staff app (ADR 1041 as amended 2026-12-11): the gym product names the
// `Gym` brand, and the page the server renders for it wears it on <html>, so its first paint is
// themed. A product without one renders the default look; a client's own brand is never a theme.
import { currentProductTheme, parseBespokeProduct, setDeployedProduct } from "@composable-os/core";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { ThemedHtml } from "../src/components/product-theme.tsx";
import { THEME_INIT_SCRIPT } from "../src/components/theme.tsx";

const ROOT = import.meta.glob<string>("../src/routes/__root.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The <html> the server renders for the product this deployment runs. */
function renderedHtml(): string {
  return renderToStaticMarkup(
    <ThemedHtml theme={currentProductTheme()}>
      <body />
    </ThemedHtml>,
  );
}

afterEach(() => setDeployedProduct(null));

describe("the staff app's theme", () => {
  it("is the Gym brand on the gym product's page, from the server", async () => {
    await setDeployedProduct({ COS_PRODUCT: "gym" });
    expect(currentProductTheme()).toBe("Gym");
    expect(renderedHtml()).toContain('<html lang="en" data-brand="Gym">');
  });

  it("is the default look for a product that names none", async () => {
    await setDeployedProduct({ COS_PRODUCT: "fixture" });
    expect(currentProductTheme()).toBeNull();
    expect(renderedHtml()).not.toContain("data-brand");
  });

  it("is what the root document wears", () => {
    const root = ROOT["../src/routes/__root.tsx"] ?? "";
    expect(root).toContain("<ThemedHtml theme={staffTheme()}>");
  });

  it("keeps the person's light or dark: dark sets the library's Theme mode too", () => {
    expect(THEME_INIT_SCRIPT).toContain('h.setAttribute("data-theme","Dark")');
    expect(THEME_INIT_SCRIPT).toContain('h.removeAttribute("data-theme")');
  });

  it("is never a client's own brand in a bespoke product", () => {
    const product = {
      id: "ghetto",
      label: "Ghetto",
      packs: [],
      menu: { places: [{ key: "today", label: "Today", icon: "sun", holds: [] }], menus: {} },
    };
    expect(parseBespokeProduct({ ...product, theme: "Ghetto Movement" })).toMatch(
      /its theme is not a product theme/,
    );
    expect(parseBespokeProduct({ ...product, theme: "Gym" })).toMatchObject({ theme: "Gym" });
  });
});
