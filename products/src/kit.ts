// What a release's client kit says of products (stage 92 Part B, ADR 1180), so the CLI reads the
// release it works against and never a catalogue compiled into it:
//
//   products.json  each product the release carries, whole: its label, packs, retired packs, parts
//                  (`features`, `retiredFeatures`), menu, setup keys and theme (`kitProducts`). A kit
//                  from before stage 92 has only packs, retired packs and features.
//   catalog.json   what a product may name: every carried pack's facts, core's pages, screens,
//                  roles, record tabs and operations (`kitCatalog`): a `Catalog` without the
//                  demos and scenarios, which are the product repository's own (`catalogFromKit`).
import type { DemoDataset } from "@composable-os/demo-data";
import type { Glossary } from "@composable-os/sdk/messages";
import type { Catalog } from "./catalog.ts";
import type { Menu, Product, ProductTheme } from "./product.ts";

/** One product as the client kit's `products.json` carries it. */
export interface KitProduct {
  /** Absent in a kit from before stage 92. */
  label?: string;
  packs: string[];
  retired?: string[];
  features?: Record<string, string[]>;
  /** Absent in a kit from before stage 92. */
  retiredFeatures?: Record<string, string[]>;
  /** Absent in a kit from before stage 92: `cos product copy` then says the release is too old. */
  menu?: Menu;
  /** The keys of its setup entries, in order. Absent in a kit from before stage 92. */
  setup?: string[];
  /** Its staff app's theme (`Product.theme`); absent for the default look and in older kits. */
  theme?: ProductTheme;
  /** Its own words for the platform's terms (`Product.glossary`); absent when it gives none. */
  glossary?: Glossary;
  /** `false` when the product turns Build off (`Product.build`, ADR 1420); absent when it has it. */
  build?: false;
}

const parts = (by: Readonly<Record<string, readonly string[]>> | undefined) =>
  Object.fromEntries(Object.entries(by ?? {}).map(([pack, names]) => [pack, [...names]]));

/** Each product as `products.json` carries it, by id, in id order. */
export function kitProducts(
  products: Readonly<Record<string, Product>>,
): Record<string, KitProduct> {
  return Object.fromEntries(
    Object.keys(products)
      .sort()
      .map((id) => {
        const p = products[id] as Product;
        const product: KitProduct = {
          label: p.label,
          packs: [...p.packs],
          retired: [...(p.retired ?? [])],
          features: parts(p.features),
          retiredFeatures: parts(p.retiredFeatures),
          // A copy through JSON: what the kit carries is data, never the definition's objects.
          menu: JSON.parse(JSON.stringify(p.menu)) as Menu,
          setup: (p.setup ?? []).map((entry) => entry.key),
          ...(p.theme ? { theme: p.theme } : {}),
          ...(p.glossary && Object.keys(p.glossary).length
            ? { glossary: JSON.parse(JSON.stringify(p.glossary)) as Glossary }
            : {}),
          ...(p.build === false ? { build: false as const } : {}),
        };
        return [id, product];
      }),
  );
}

/** A product lookup (the registry's `ProductLookup`) over a kit's `products.json`. */
export function kitProductLookup(
  products: Readonly<Record<string, KitProduct>> | null | undefined,
): (id: string | null | undefined) => KitProduct | null {
  return (id) => (products && id && Object.hasOwn(products, id) ? (products[id] ?? null) : null);
}

/** What `catalog.json` carries: a catalog without the repository's own demos and scenarios. */
export type KitCatalog = Omit<Catalog, "demos" | "scenarios">;

/** The kit's `catalog.json` from a catalog (`carriedCatalog()` where the release is built). */
export function kitCatalog(catalog: Catalog): KitCatalog {
  const { demos: _demos, scenarios: _scenarios, ...carried } = catalog;
  return JSON.parse(JSON.stringify(carried)) as KitCatalog;
}

/**
 * A catalog to check products against from a kit's `catalog.json`, with the demos and scenarios
 * of the repository the check runs in (`demoSetupKeys(demos)` and its scenario files, by product).
 */
export function catalogFromKit(
  kit: KitCatalog,
  demos: Readonly<Record<string, readonly string[]>>,
  scenarios: Readonly<Record<string, readonly string[]>>,
): Catalog {
  return { ...kit, demos, scenarios };
}

/**
 * What is wrong with a catalogue (`@composable-os/products/catalogue`): a product filed under
 * another id, and a demo filed under another key or for no product in it.
 */
export function catalogueProblems(catalogue: {
  products: Readonly<Record<string, Product>>;
  demos: Readonly<Record<string, DemoDataset>>;
}): string[] {
  const problems: string[] = [];
  for (const [id, product] of Object.entries(catalogue.products)) {
    if (product.id !== id) problems.push(`products.${id} is the product ${product.id}`);
  }
  for (const [id, dataset] of Object.entries(catalogue.demos)) {
    if (dataset.key !== id) problems.push(`demos.${id} is the dataset ${dataset.key}`);
    if (!Object.hasOwn(catalogue.products, id)) {
      problems.push(`demos.${id} is the demo of no product in the catalogue`);
    }
  }
  return problems;
}
