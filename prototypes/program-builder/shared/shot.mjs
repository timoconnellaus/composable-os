// node shot.mjs <file.html> <out.png> [width] [height] [light|dark]
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const require = createRequire(new URL("../../../apps/app/package.json", import.meta.url));
const { chromium } = require("@playwright/test");
const [file, out, w = 1440, h = 900, scheme = "light"] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: +w, height: +h }, colorScheme: scheme });
p.on("pageerror", (e) => console.log("page error:", e.message));
await p.goto(pathToFileURL(file).href);
await p.waitForTimeout(600);
await p.screenshot({ path: out });
await b.close();
