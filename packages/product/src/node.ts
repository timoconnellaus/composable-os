// Choosing the host a build is for (Node only: build scripts and bundler configuration).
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
