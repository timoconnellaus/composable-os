// Membership plans for the specs that sell one (stage 151): a plan with one price a month, and a
// member opening its page on the pack's own web block, where they join.
import { type APIRequestContext, expect, type Page } from "@playwright/test";
import { byName } from "./names.ts";

async function create(request: APIRequestContext, object: string, values: unknown) {
  const response = await request.post("/api/v1/op/record.create", {
    data: { object, values },
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  expect(response.status(), `${object}: ${(await response.text()).slice(0, 300)}`).toBe(200);
  return ((await response.json()) as { data: { id: string } }).data.id;
}

/** A plan with one price a month, `price` in the major unit; its id. */
export async function monthlyPlan(
  request: APIRequestContext,
  { price, ...values }: Record<string, unknown> & { price: number },
): Promise<string> {
  const plan = await create(request, "memberships.plan", values);
  await create(request, "memberships.price", { plan, amount: price, unit: "month", count: 1 });
  return plan;
}

/** The page of `title`'s plan, opened from the list of plans as a signed-in member. */
export async function openPlan(memberPage: Page, origin: string, title: string) {
  const props = JSON.stringify({ returnUrl: `${origin}/blocks`, signedIn: true });
  await memberPage.goto(
    `/blocks?block=memberships-plans&component=Plans&props=${encodeURIComponent(props)}`,
  );
  await memberPage
    .getByRole("region", { name: "Memberships" })
    .getByRole("button", { name: title })
    .click();
  const plan = byName(memberPage, "part:memberships.plan.page");
  await expect(plan.getByRole("heading", { name: title })).toBeVisible();
  return plan;
}
