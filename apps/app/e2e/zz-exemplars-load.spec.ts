// THROWAWAY: loads the demo gym for exemplar pictures. Delete after use.
import { expect, test } from "@playwright/test";
import { open } from "./helpers.ts";

test("load the demo gym", async ({ page }) => {
  test.setTimeout(3_000_000);
  await open(page, "/");
  const op = async (name: string, data: unknown) => {
    const r = await page.request.post(`/api/v1/op/${name}`, {
      data,
      headers: { "idempotency-key": crypto.randomUUID() },
      timeout: 300_000,
    });
    const text = await r.text();
    if (r.status() !== 200) throw new Error(`${name}: ${r.status()} ${text.slice(0, 500)}`);
    return (JSON.parse(text) as { data: any }).data;
  };
  for (const id of ["dailychecks", "equipment", "rostering"]) {
    await op("extension.install", { id, shipped: true });
    console.log("installed", id);
  }
  console.log(JSON.stringify(await op("demo.status", {})));
  for (;;) {
    const job = await op("demo.step", { dataset: "gym", confirm: true });
    console.log(`demo ${job.done}/${job.total} ${job.state} ${job.error ?? ""}`);
    if (job.error) throw new Error(job.error);
    if (job.state === "loaded") break;
    if (job.waiting) await page.waitForTimeout(2000);
  }
  expect(true).toBe(true);
});
