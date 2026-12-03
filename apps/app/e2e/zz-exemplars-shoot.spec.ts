// THROWAWAY: exemplar pictures. Delete after use.
import { test } from "@playwright/test";

const OUT = process.env.EX_OUT ?? "/tmp/ex";
const TARGETS: [string, string][] = JSON.parse(process.env.EX_TARGETS ?? "[]");
const WIDTHS = (process.env.EX_WIDTHS ?? "1280").split(",").map(Number);

test("shoot", async ({ page }) => {
  test.setTimeout(3_000_000);
  const op = async (name: string, data: unknown) => {
    const r = await page.request.post(`/api/v1/op/${name}`, {
      data,
      headers: { "idempotency-key": crypto.randomUUID() },
      timeout: 120_000,
    });
    return ((await r.json()) as { data: any }).data;
  };
  await page.goto("/");
  const vars: Record<string, string> = {};
  try {
    const people = await op("person.list", { limit: 50 });
    const rows = people?.items ?? people?.people ?? people?.rows ?? [];
    console.log("people keys", Object.keys(people ?? {}), rows.length);
    vars.person = rows[7]?.id ?? rows[0]?.id ?? "";
  } catch (e) {
    console.log("person.list failed", String(e));
  }
  for (const object of (process.env.EX_OBJECTS ?? "").split(",").filter(Boolean)) {
    try {
      const list = await op("record.list", { object, limit: 5 });
      const rows = list?.items ?? list?.records ?? list?.rows ?? [];
      console.log(object, Object.keys(list ?? {}), rows.length);
      vars[object] = rows[0]?.id ?? "";
    } catch (e) {
      console.log(object, "failed", String(e));
    }
  }
  for (const [name, raw] of TARGETS) {
    const path = raw.replace(/\{([^}]+)\}/g, (_, k) => vars[k] ?? "");
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      try {
        await page.goto(path, { timeout: 120_000 });
        await page.locator("html[data-hydrated]").waitFor({ state: "attached", timeout: 60_000 });
        await page.waitForTimeout(1500);
        await page
          .waitForFunction(
            () =>
              !document.querySelector('[data-slot="skeleton"], [aria-busy="true"], .animate-pulse'),
            null,
            { timeout: 60_000 },
          )
          .catch(() => console.log("still loading:", name, width));
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${OUT}/${name}-${width}.png`, fullPage: true });
        console.log("shot", name, width, page.url());
      } catch (e) {
        console.log("FAILED", name, width, String(e).slice(0, 200));
      }
    }
  }
});
