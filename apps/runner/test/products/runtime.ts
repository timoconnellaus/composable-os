// The product harness's runtime (stage 91 Part H): what `@composable-os/products/testing` is built
// on, from this suite's own host (helpers.ts): the real extension host shipping the product's
// packs as a release does (`shippedExtensions`, COS_PACKS), the real install, the real setup
// runner and its ledger, and operation calls through the pipeline as a staff account or a
// customer. Loaded by the products harness (harness.ts registers it), and by a Node test file that
// registers it itself: there the suite's setup has started the runner already, and `env` is the
// file's own (`@composable-os/db/testing/env`, the pool's `env` in workerd).
import { exports as workerExports } from "cloudflare:workers";
import { createHash } from "node:crypto";
import {
  type ActingUser,
  beginProductSetup,
  type CustomerPrincipal,
  dryRunProductSetup,
  type ExtensionHost,
  type InvocationContext,
  installShippedExtensions,
  invokeByName,
  newId,
  personCodeKeys,
  productDefinitionKey,
  refreshSchemaRegistry,
  runProductSetup,
  setDeployedProduct,
  setDeployedTestEnvironment,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import type { Product } from "@composable-os/products";
import { productById } from "@composable-os/products/built";
import type {
  CustomerHandle,
  HarnessRuntime,
  LedgerRow,
  StaffHandle,
} from "@composable-os/products/testing";
import { automationHost } from "../../src/automations/host.ts";
import { shippedExtensions } from "../../src/extensions/shipped-list.ts";
import { integrationRuntime } from "../../src/integrations/runtime.ts";
import { rawSql } from "../database.ts";
import { db, host, unique } from "../helpers.ts";

/** The keys of check-in codes, PINs and door codes, which the app derives from its own secret. */
const PERSON_CODES = personCodeKeys("a-made-up-secret-for-the-products-tests");

/** The extension host of a deployment whose product lists `packs`. */
function deployment(packs: readonly string[]): ExtensionHost {
  const list = { COS_PACKS: packs.join(",") };
  return {
    ...host,
    shipped: async () => (await shippedExtensions(list)).map(({ files: _files, ...meta }) => meta),
    commitShipped: async (id) => {
      const pack = (await shippedExtensions(list)).find((p) => p.id === id);
      if (!pack) throw new Error(`No shipped extension ${id}`);
      return host.commit({
        id,
        files: pack.files,
        message: `Shipped ${id} ${pack.version}`,
        author: { name: "Composable OS", email: "release@composableos.dev" },
      });
    },
  };
}

/**
 * What a deployment of `product` sets: the id of a product this release carries as it is, or a
 * product written in a test pinned by its hash, as `cos deploy` pins a client repository's own.
 */
async function deployedAs(product: Product): Promise<object> {
  if (productById(product.id)) return { COS_PRODUCT: product.id };
  const bytes = new TextEncoder().encode(JSON.stringify(product));
  const hash = createHash("sha256").update(bytes).digest("hex");
  return {
    COS_PRODUCT_DEFINITION: hash,
    BLOBS: {
      get: async (key: string) =>
        key === productDefinitionKey(hash) ? { arrayBuffer: async () => bytes.buffer } : null,
    },
  };
}

export function harnessRuntime(): HarnessRuntime {
  let extensionHost: ExtensionHost = host;
  const integrations = integrationRuntime(env);
  const staffContext = (user: ActingUser, at?: Date): InvocationContext => ({
    actor: "human",
    user,
    origin: { surface: "ui" },
    db,
    integrations,
    extensionHost,
    automationHost: automationHost(env),
    personCodes: PERSON_CODES,
    ...(at ? { clock: () => at } : {}),
  });
  /** The account as the pipeline reads it now (its role changes with a pack role). */
  async function acting(handle: StaffHandle): Promise<ActingUser> {
    const row = await rawSql.first<ActingUser>(
      "SELECT id, name, email, role FROM core_user WHERE id = ?",
      handle.id,
    );
    if (!row) throw new Error(`No user ${handle.id}`);
    return row;
  }
  return {
    async deploy(product) {
      // The runner's main module starts the deployment (startRunner) when first loaded, setting
      // the product and the test environment from the suite's own: loaded before they are set here.
      // In Node the suite's setup started it, and there is no main module to ping.
      const main = (workerExports as { default?: { ping(): Promise<unknown> } }).default;
      if (main) await main.ping();
      extensionHost = deployment(product.packs);
      await setDeployedProduct(await deployedAs(product));
      setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
      await refreshSchemaRegistry(db.query);
      const installed = await installShippedExtensions({ db, host: extensionHost });
      const failed = installed.filter((r) => r.outcome === "failed");
      if (failed.length) {
        throw new Error(`${product.id}'s packs did not install: ${JSON.stringify(failed)}`);
      }
      await refreshSchemaRegistry(db.query);
    },
    async beginSetup(product, as) {
      await beginProductSetup(db, product, { as });
    },
    dryRunSetup: (product) => dryRunProductSetup({ db, product, extensionHost }),
    runSetup: (product) => runProductSetup({ db, product, extensionHost }),
    async ledger(product) {
      const results = await rawSql.all<{
        key: string;
        kind: string;
        state: string;
        made: { id?: string | null } | null;
      }>(
        "SELECT key, kind, state, made FROM core_product_setup WHERE product = ? ORDER BY key",
        product,
      );
      return results.map(
        (r): LedgerRow => ({
          key: r.key,
          kind: r.kind,
          state: r.state,
          id: r.made?.id ?? null,
        }),
      );
    },
    async staffAccount(name, role) {
      const id = newId("user");
      const email = `${unique("staff")}@example.com`;
      const now = new Date().toISOString();
      await rawSql.run(
        "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, ?)",
        id,
        name,
        email,
        now,
        now,
        role,
      );
      return { id, name };
    },
    async customerAccount(by, label) {
      const tag = unique(label).toLowerCase();
      const email = `${tag}@members.test`;
      const person = (await invokeByName(
        "person.create",
        { givenName: `Given-${tag}`, familyName: "Customer", emails: [{ email }] },
        staffContext(await acting(by)),
      )) as { id: string };
      const customerId = `cus_${tag}`;
      const now = new Date().toISOString();
      await rawSql.run(
        "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, TRUE, ?, ?)",
        customerId,
        person.id,
        email,
        now,
        now,
      );
      return { personId: person.id, customerId, email };
    },
    async callAsStaff(as, op, input, at) {
      return invokeByName(op, input, staffContext(await acting(as), at));
    },
    async callAsCustomer(as: CustomerHandle, op, input, at) {
      const principal: CustomerPrincipal = {
        kind: "customer",
        customerId: as.customerId,
        personId: as.personId,
      };
      return invokeByName(op, input, {
        principal,
        db,
        integrations,
        extensionHost,
        personCodes: PERSON_CODES,
        ...(at ? { clock: () => at } : {}),
      });
    },
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}
