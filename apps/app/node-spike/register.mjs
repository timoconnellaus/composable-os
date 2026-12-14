// Stage 68 step 1 (the spike): registers loader.mjs, the `cloudflare:*` stand-ins for externals.
import { register } from "node:module";
register("./loader.mjs", import.meta.url);
