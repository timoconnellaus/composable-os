// The product test (stage 91 Part H and J), run in workerd for every product by its file in
// `products/test/workerd/<id>.test.ts` (one file each: each file has its own database):
//   - its setup on an empty host: every entry by simulation first, then for real, all applied;
//     then again, nothing changed (`productHost` throws with the entry's key otherwise);
//   - the business edits every set-up record and loads the product's demo on top of setup;
//   - the release's upgrade entries then reach it as a running business: each applies (or finds
//     the business's own and skips), and nothing else changes or fails.
// The products' scenarios (`products/<id>/scenarios/`) walk the business's days on the same host.
import { describe, expect, it } from "vitest";
import { productById } from "../built.ts";
import { DEMO_PENDING } from "../check.ts";
import type { Product } from "../product.ts";
import { editEverySetUpRecord, type ProductHost, productHost } from "./index.ts";

/**
 * Registers the product test of the product `id` (or a fixture product given as a value). Its demo
 * is loaded unless the product is on `DEMO_PENDING` (or `demo` says otherwise, for a fixture).
 */
export function productTest(id: string | Product, options: { demo?: boolean } = {}): void {
  const product = typeof id === "string" ? productById(id) : id;
  if (!product) throw new Error(`No product ${String(id)}`);
  const hasDemo = options.demo ?? !DEMO_PENDING.includes(product.id);
  const setup = product.setup ?? [];
  const upgrades = setup.filter((e) => e.upgrade).map((e) => e.key);
  const edits = editEverySetUpRecord(product);

  describe(`the ${product.label} product`, () => {
    let host: ProductHost;

    it("sets up a new business: every entry simulated, then applied once; a second run changes nothing", async () => {
      host = await productHost(product, { upgradesLater: true, edits, demo: hasDemo });
      expect(host.setup.dryRun.map((r) => r.key)).toEqual(setup.map((e) => e.key));
      const first = setup.filter((e) => !e.upgrade).map((e) => e.key);
      expect(host.setup.run.map((r) => [r.key, r.outcome])).toEqual(
        first.map((key) => [key, "applied"]),
      );
      expect(host.setup.again.every((r) => r.outcome === "unchanged")).toBe(true);
      const ledger = Object.fromEntries((await host.ledger()).map((r) => [r.key, r.state]));
      for (const key of first) expect(ledger[key], key).toBe("applied");
      // The limit only catches a hang. The gym's setup and demo took 14 to 30 minutes on CI in late
      // December 2026, depending on the machine, so a 30 minute limit failed on a slow one.
    }, 2_700_000);

    it.runIf(hasDemo)("loads its demo on top of setup, with the business's edits", () => {
      expect(host.demo).toMatchObject({ state: "loaded" });
      expect(host.demo?.done).toBe(host.demo?.total);
    });

    it("gives a running business that edited its setup only the upgrade entries", async () => {
      const results = await host.runSetup();
      const byKey = Object.fromEntries(results.map((r) => [r.key, r]));
      // Each applies, or finds the business's own record and makes nothing ("found").
      for (const key of upgrades) {
        const r = byKey[key];
        const outcome = r?.outcome === "skipped" && r.reason === "found" ? "found" : r?.outcome;
        expect(["applied", "found"], `${key}: ${r?.reason ?? ""}`).toContain(outcome);
      }
      const others = results.filter((r) => !upgrades.includes(r.key));
      // The rest is unchanged: the business's edits are its own, and nothing is re-run.
      expect(others.filter((r) => r.outcome !== "unchanged")).toEqual([]);
    }, 300_000);
  });
}
