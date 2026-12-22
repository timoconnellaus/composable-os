// Where the checks run: this package's folder, inside the platform's checkout (the checks image's
// working tree, or a developer's checkout), and where runs write.
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** This package's folder (apps/checks): the toolchain resolves from its node_modules. */
export const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Where runs write their folders: the system's temporary folder, the one place a Lambda function
 * may write (the image's files are read-only there, as they are to the image's user).
 */
export const WORK_ROOT = join(tmpdir(), "cos-checks");
