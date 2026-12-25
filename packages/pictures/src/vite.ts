// The picture thread in a built host (stage 150, ADR 2101): the host's image holds its build's output
// and Node, nothing else, so the build writes the thread as one file, ImageMagick's WebAssembly
// beside it as its own file (it holds libheif and libde265, whose licence asks that a person can
// put their own build in its place) and the notices that come with it.
import { cp, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { build } from "esbuild";
import type { Plugin } from "vite";
import { sourcePictureFiles } from "./index.ts";

/** Writes `worker.js`, `magick.wasm` and the notices into `dir` after a build. */
export function pictureThread(dir: string): Plugin {
  return {
    name: "cos-picture-thread",
    apply: "build",
    applyToEnvironment: (environment) => environment.name === "ssr",
    async closeBundle() {
      const files = sourcePictureFiles();
      await mkdir(dir, { recursive: true });
      await build({
        entryPoints: [files.worker],
        outfile: join(dir, "worker.js"),
        bundle: true,
        platform: "node",
        format: "esm",
        target: "node24",
        // Its own require, for the parts of the library written for one.
        banner: {
          js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
        },
        logLevel: "warning",
      });
      await cp(files.wasm, join(dir, "magick.wasm"));
      const magick = dirname(
        dirname(createRequire(import.meta.url).resolve("@imagemagick/magick-wasm")),
      );
      for (const notice of ["LICENSE", "NOTICE"]) {
        await cp(join(magick, notice), join(dir, notice));
      }
    },
  };
}
