// Stock's screens (stage 105 step 3), one test for the journey: the office records a part's
// opening stock in a van on the Stock screen and corrects it, then starts a
// stocktake of a van from the admin's navigation, counts its two parts (one short), finds a part
// the van held none of, sees the differences, finishes, and the van's stock is what was counted;
// then undoes the finish and the van is back to what was recorded. Every name here is invented.
//
// It installs Stock and writes parts and stock, so it runs only against the database its own dev
// server made: never a server it reuses (E2E_REUSE_SERVER=1) unless E2E_STOCK_REUSED=1 says that
// database may be changed.
import { type APIRequestContext, expect, test } from "@playwright/test";
import { expectNoHorizontalScroll, openScreen, unique } from "./helpers.ts";

test.skip(
  process.env.E2E_REUSE_SERVER === "1" && process.env.E2E_STOCK_REUSED !== "1",
  "installs Stock and writes stock: not run against a database it did not make " +
    "(set E2E_STOCK_REUSED=1 to allow it)",
);

async function op<T>(
  request: APIRequestContext,
  name: string,
  input: unknown,
  ok = true,
): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: { code?: string } };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return (ok ? body.data : { status: response.status(), ...body.error }) as T;
}

const PART = "stockkeeping.part";

test("the office records stock in a van, counts it, finishes the stocktake and undoes it", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const installed = await op<{ status?: number; code?: string }>(
    page.request,
    "extension.install",
    { id: "stockkeeping", shipped: true },
    false,
  );
  if (installed?.status && installed.status !== 200 && installed.code !== "conflict") {
    throw new Error(`installing Stock: ${JSON.stringify(installed)}`);
  }
  const create = async (object: string, values: Record<string, unknown>) =>
    (await op<{ id: string }>(page.request, "record.create", { object, values })).id;
  const van = unique("Van ");
  const placeId = await create("stockkeeping.place", { name: van, kind: "vehicle" });
  const [hose, tape, trap] = [unique("Flexi hose "), unique("PTFE tape "), unique("PVC trap ")];
  const hoseId = await create(PART, { name: hose });
  const tapeId = await create(PART, { name: tape, unit: "Rolls" });
  const trapId = await create(PART, { name: trap });
  await op(page.request, "stock.opening", {
    object: PART,
    id: tapeId,
    place: placeId,
    quantity: 2,
  });
  const held = async (id: string) =>
    (
      await op<{ places?: { place: string; onHand: number }[] }>(page.request, "stock.get", {
        object: PART,
        id,
      })
    ).places?.find((p) => p.place === placeId)?.onHand ?? 0;

  // The hose's opening stock in the van, recorded on the Stock screen; then corrected, with why.
  await openScreen(page, "stock", "Stock");
  const sheet = page.locator('[data-slot="item-sheet"]');
  const screen = page.locator("[data-screen]");
  await page.getByRole("textbox", { name: "Find a part" }).fill(hose);
  await page.getByRole("button", { name: `Open ${hose}` }).click();
  await sheet.getByRole("button", { name: `Change ${van}` }).click();
  await sheet.getByRole("textbox", { name: `How many are in ${van}` }).fill("7");
  await sheet.getByRole("button", { name: `Save 7 in ${van}` }).click();
  await expect(screen.getByText(`${van}: 7`).filter({ visible: true })).toBeVisible();
  expect(await held(hoseId)).toBe(7);
  await sheet.getByRole("button", { name: `Change ${van}` }).click();
  await sheet.getByRole("textbox", { name: `How many are in ${van}` }).fill("6");
  await sheet.getByRole("button", { name: `Save 6 in ${van}` }).click();
  await expect(sheet.getByText("Say why the number changed")).toBeVisible();
  await sheet.getByRole("textbox", { name: "Why it changed" }).fill("Counted wrong the first time");
  await sheet.getByRole("button", { name: `Save 6 in ${van}` }).click();
  await expect(screen.getByText(`${van}: 6`).filter({ visible: true })).toBeVisible();
  expect(await held(hoseId)).toBe(6);
  await page.keyboard.press("Escape");

  await openScreen(page, "stock", "Stocktakes");
  await page.getByRole("button", { name: "New stocktake" }).first().click();
  await sheet.getByText(van, { exact: true }).click();
  await sheet.getByRole("button", { name: `Start counting ${van}` }).click();

  // The van's two parts are left to count; nothing says what was recorded.
  await expect(sheet.getByText("0 of 2 parts counted.")).toBeVisible();
  const enter = async (name: string, counted: string) => {
    await sheet.getByRole("button", { name: `Count ${name}` }).click();
    await sheet.getByRole("textbox").fill(counted);
    await sheet.getByRole("button", { name: `Save ${counted} counted` }).click();
  };
  await enter(hose, "5");
  await expect(sheet.getByText("1 of 2 parts counted.")).toBeVisible();
  await enter(tape, "2");
  await expect(sheet.getByText("2 of 2 parts counted.")).toBeVisible();

  // A part the van held none of, found by its name.
  await sheet.getByRole("button", { name: "Count another part" }).click();
  await sheet.getByRole("textbox").fill(trap.slice(0, 12));
  await enter(trap, "1");
  await expect(sheet.getByText("3 of 3 parts counted.")).toBeVisible();
  // Counting moved nothing.
  expect(await held(hoseId)).toBe(6);

  await sheet.getByRole("button", { name: "See the differences" }).click();
  await expect(sheet.getByText("Parts short")).toBeVisible();
  await expect(sheet.getByText("Recorded 6, counted 5")).toBeVisible();
  // (A row draws its fact for the desk and for the phone: one of the two is shown.)
  await expect(sheet.getByText("1 short").filter({ visible: true })).toBeVisible();
  await expect(sheet.getByText("Parts over")).toBeVisible();
  await expect(sheet.getByText("Recorded 0, counted 1")).toBeVisible();
  await expect(sheet.getByText("The other part is as recorded.")).toBeVisible();
  await sheet.getByRole("button", { name: "Finish stocktake" }).click();

  await expect(sheet.getByText(`${van}'s stocktake finished`)).toBeVisible();
  expect([await held(hoseId), await held(tapeId), await held(trapId)]).toEqual([5, 2, 1]);
  await expectNoHorizontalScroll(page);

  // Undo: the van is back to what was recorded, and the counts carry on.
  await sheet.getByRole("button", { name: "Undo" }).click();
  await expect(sheet.getByText("3 of 3 parts counted.")).toBeVisible();
  expect([await held(hoseId), await held(trapId)]).toEqual([6, 0]);
  await page.keyboard.press("Escape");
  const open = page.locator("[data-screen]").getByText("Stocktakes not finished");
  await expect(open).toBeVisible();
});
