// Choosing the host a build is for, and the products it carries (Node only: build scripts and
// bundler configuration).
//
// COS_HOST names it: a host id (`crm`, read from hosts/<id>/host.ts) or a path to a host.ts.
// Unset means the default host, the one hosts/active.ts points at. COS_PRODUCT, its name before
// stage 81 step 1 (ADR 1002), is still read for one release, with a warning.
import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { defineHost, type HostDefinition } from "./index.ts";

/** The variable a build reads the host from. */
export const HOST_ENV = "COS_HOST";

/** Its name before stage 81 step 1, read for one release when `HOST_ENV` is unset. */
export const RENAMED_HOST_ENV = "COS_PRODUCT";

/** The module bundlers replace with the chosen host's definition. */
export const ACTIVE_HOST_MODULE = "@composable-os/hosts/active";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** The host.ts for an id or a path. Throws when there is none. */
export function hostFile(idOrPath: string, root = REPO_ROOT): string {
  const isPath = idOrPath.includes("/") || idOrPath.endsWith(".ts");
  const file = isPath
    ? isAbsolute(idOrPath)
      ? idOrPath
      : resolve(process.cwd(), idOrPath)
    : join(root, "hosts", idOrPath, "host.ts");
  if (!existsSync(file)) {
    throw new Error(
      isPath
        ? `no host definition at ${file}`
        : `unknown host ${JSON.stringify(idOrPath)}: there is no hosts/${idOrPath}/host.ts`,
    );
  }
  return file;
}

/**
 * Loads and checks the definition for an id or a path (Node 24 imports erasable TypeScript). The
 * file exports `host`; one written before stage 81 step 1 exports `product`, still read.
 */
export async function loadHost(idOrPath: string, root = REPO_ROOT): Promise<HostDefinition> {
  const file = hostFile(idOrPath, root);
  const module = (await import(pathToFileURL(file).href)) as {
    host?: HostDefinition;
    product?: HostDefinition;
  };
  const definition = module.host ?? module.product;
  if (!definition) throw new Error(`${file} does not export \`host\``);
  return defineHost(definition);
}

/** COS_HOST's value, else COS_PRODUCT's (said once on stderr), else undefined. */
export function chosenHost(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const value = env[HOST_ENV]?.trim();
  if (value) return value;
  const renamed = env[RENAMED_HOST_ENV]?.trim();
  if (renamed) {
    if (!warned) {
      warned = true;
      console.warn(
        `${RENAMED_HOST_ENV} is now ${HOST_ENV}: ${RENAMED_HOST_ENV} is still read for this release only.`,
      );
    }
    return renamed;
  }
  return undefined;
}
let warned = false;

/**
 * The chosen host's file when COS_HOST is set, else null (the default host). The file is
 * absolute, so it can be passed to a child process that runs in another directory.
 */
export function chosenHostFile(env: NodeJS.ProcessEnv = process.env): string | null {
  const value = chosenHost(env);
  return value ? hostFile(value) : null;
}

/** Bundler aliases that swap the active host for the chosen one. Empty for the default. */
export function hostAlias(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const file = chosenHostFile(env);
  return file ? { [ACTIVE_HOST_MODULE]: file } : {};
}

/** The variable a build reads the catalogue from (stage 92 Part A). */
export const PRODUCTS_ENV = "COS_PRODUCTS";

/** The module bundlers replace with the chosen catalogue. */
export const CATALOGUE_MODULE = "@composable-os/products/catalogue";

/** The platform's own catalogue: what a build carries when COS_PRODUCTS is unset. */
export const DEFAULT_CATALOGUE = join(REPO_ROOT, "products", "catalogue.ts");

/** The catalogue.ts at a path (relative to the working directory). Throws when there is none. */
export function catalogueFile(path: string): string {
  const file = isAbsolute(path) ? path : resolve(process.cwd(), path);
  if (!existsSync(file)) throw new Error(`no catalogue at ${file} (${PRODUCTS_ENV})`);
  return file;
}

/**
 * The chosen catalogue's file when COS_PRODUCTS is set, else null (the platform's own). Absolute,
 * so it can be passed to a child process that runs in another directory.
 */
export function chosenCatalogueFile(env: NodeJS.ProcessEnv = process.env): string | null {
  const value = env[PRODUCTS_ENV]?.trim();
  return value ? catalogueFile(value) : null;
}

/** Bundler aliases that swap the platform's catalogue for the chosen one. Empty for the default. */
export function productsAlias(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const file = chosenCatalogueFile(env);
  return file ? { [CATALOGUE_MODULE]: file } : {};
}

/** A catalogue as a build reads it: its products by id and their demos by product id. */
export interface LoadedCatalogue {
  file: string;
  products: Readonly<Record<string, { id: string; label: string; packs: readonly string[] }>>;
  demos: Readonly<Record<string, { key: string }>>;
}

/**
 * Loads the chosen catalogue (COS_PRODUCTS, else the platform's own) in Node, for a build script
 * that checks it or writes what it carries. Throws when it does not export both.
 */
export async function loadCatalogue(
  env: NodeJS.ProcessEnv = process.env,
): Promise<LoadedCatalogue> {
  const file = chosenCatalogueFile(env) ?? DEFAULT_CATALOGUE;
  const module = (await import(pathToFileURL(file).href)) as Partial<LoadedCatalogue>;
  if (!module.products || typeof module.products !== "object") {
    throw new Error(`${file} does not export \`products\``);
  }
  if (!module.demos || typeof module.demos !== "object") {
    throw new Error(`${file} does not export \`demos\``);
  }
  return { file, products: module.products, demos: module.demos };
}

/**
 * Why a host cannot be built with a catalogue (stage 92 Part A): its `defaultProduct` is not in
 * it. Null when it can.
 */
export function defaultProductProblem(
  host: Pick<HostDefinition, "id" | "defaultProduct" | "preset">,
  catalogue: Pick<LoadedCatalogue, "file" | "products">,
): string | null {
  const id = host.defaultProduct ?? host.preset;
  if (!id || Object.hasOwn(catalogue.products, id)) return null;
  const known = Object.keys(catalogue.products).sort().join(", ") || "none";
  return `the host ${host.id}'s defaultProduct ${id} is not in its build's catalogue (${catalogue.file}: ${known})`;
}
