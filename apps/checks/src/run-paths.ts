// Where the checks run: this package's folder, inside the platform's checkout (the container's
// working tree, or a developer's checkout under `pnpm dev`).
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** This package's folder (apps/checks): the work folders are made under it. */
export const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
