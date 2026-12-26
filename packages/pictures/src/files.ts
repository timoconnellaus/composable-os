// Where the picture thread's files are in a checkout: this package's own source and its dependency.
// For `pnpm dev`, the build (vite.ts) and tests; a built host's are beside its server.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import type { PictureFiles } from "./index.ts";

export function sourcePictureFiles(): PictureFiles {
  return {
    worker: fileURLToPath(new URL("./worker.ts", import.meta.url).href),
    wasm: createRequire(import.meta.url).resolve("@imagemagick/magick-wasm/magick.wasm"),
  };
}
