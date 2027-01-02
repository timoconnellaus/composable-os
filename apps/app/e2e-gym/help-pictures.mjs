// The pictures on the gym's help pages (products/gym/help), taken from the demo gym: one of the
// screen each page names in its front matter (`screen`), into apps/docs/public/help/gym/.
//
//   node e2e-gym/help-pictures.mjs [page …]
//
// Needs a gym freshly filled and up (`node e2e-gym/server.mjs`, then the tests' global setup), since
// the days leave their own marks on it. It writes and publishes the gym's waiver when it has none.
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const ROOT = join(import.meta.dirname, "../../..");
const HELP = join(ROOT, "products/gym/help");
const OUT = join(ROOT, "apps/docs/public/help/gym");
const baseURL = process.env.GYM_URL ?? `http://localhost:${process.env.GYM_PORT ?? 5190}`;
const only = process.argv.slice(2);

const pages = readdirSync(HELP)
  .filter((file) => file.endsWith(".md"))
  .map((file) => ({
    id: file.replace(/\.md$/, ""),
    screen: /^screen: (.+)$/m.exec(readFileSync(join(HELP, file), "utf8"))?.[1],
  }))
  .filter((page) => page.screen && (only.length === 0 || only.includes(page.id)));

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  baseURL,
  storageState: join(import.meta.dirname, ".auth/owner.json"),
  viewport: { width: 1280, height: 860 },
  timezoneId: "Australia/Sydney",
  locale: "en-AU",
  reducedMotion: "reduce",
});

async function op(name, input = {}) {
  const response = await context.request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = await response.json();
  if (!response.ok()) throw new Error(`${name}: ${JSON.stringify(body).slice(0, 300)}`);
  return body.data;
}

const documents = await op("agreement.list");
const waiver = documents.items.find((one) => one.kind === "waiver");
if (!waiver?.current) {
  const { id } =
    waiver ?? (await op("agreement.create", { title: "Kestrel Lane waiver", kind: "waiver" }));
  const text = "Training has risks. I will tell a coach about any injury.";
  await op("agreement.draft.save", {
    id,
    body: { blocks: [{ type: "paragraph", content: [{ type: "text", text }] }] },
    tickLabel: "I have read this and I agree",
  });
  const { draftHash, draftRev, number } = await op("agreement.publishPreview", { id });
  const version = { draftHash, draftRev, number, change: "small" };
  await op("agreement.publish", { documentId: id, ...version });
}

// Three at a time: the screens are heavy to open, and one machine draws them all.
const queue = [...pages];
async function draw() {
  const page = await context.newPage();
  for (let next = queue.shift(); next; next = queue.shift()) {
    await page.goto(next.screen);
    await page.getByRole("main").getByRole("heading", { level: 1 }).waitFor();
    // Finished: nothing is a skeleton, and the words have stopped changing.
    let before = "";
    for (let tries = 0; tries < 20; tries++) {
      await page.waitForTimeout(700);
      const words = await page.getByRole("main").innerText();
      const waiting = await page.locator('main [data-slot="skeleton"]').count();
      if (!waiting && words === before && words.length > 60) break;
      before = words;
    }
    await page.screenshot({ path: join(OUT, `${next.id}.png`) });
    console.log(`${next.id}  ${next.screen}`);
  }
}
await Promise.all([draw(), draw(), draw()]);
await browser.close();
for (const { id } of pages) {
  if (!existsSync(join(OUT, `${id}.png`))) process.exitCode = 1;
}
