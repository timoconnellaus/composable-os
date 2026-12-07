// Issue #695: Today's approval card names its records the way their pages do, never by id (U14).
// An agent (an MCP client) asks for three changes to the Shop's records that wait for a person:
// a variant's new price, the variant moved under another item, and another variant moved to
// Trash. The admin reads them on Today under "Waiting for you" and on the Approvals page, then approves them.
import { type APIRequestContext, expect, type Locator, type Page, test } from "@playwright/test";
import { scene } from "./factory-scene.ts";
import { open, unique } from "./helpers.ts";
import { machineryText } from "./machinery-text.ts";
import { call, connectApp, seedChangeSet } from "./mcp.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown, ok = true) {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

/** The card's words as a person reads them, and its accessible names. */
async function wordsOf(card: Locator): Promise<string> {
  // biome-ignore lint/performance/useDomNodeTextContent: the words as shown, not hidden text
  const text = await card.innerText();
  const labels = await card
    .locator("[aria-label]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? "").join("\n"));
  return `${text}\n${labels}`;
}

/** No id on the card: not the records' own, not shortened (`rec_01JB…`), not any other. */
async function expectNoId(card: Locator, ids: readonly string[]) {
  await expect(card).toBeVisible();
  const words = await wordsOf(card);
  for (const id of ids) {
    expect(words, `the card shows the id ${id}`).not.toContain(id);
    const [prefix, rest = ""] = id.split(/_(.*)/s);
    expect(words, `the card shows ${id} shortened`).not.toContain(`${prefix}_${rest.slice(0, 4)}`);
  }
  expect(words, "the card shows a shortened id").not.toMatch(/\b[a-z]{2,8}_[0-9A-Za-z]{2,}…/);
  const found = machineryText(words).filter((f) => f.rule === "an id");
  expect(found, `ids on the card: ${found.map((f) => f.text).join(", ")}`).toEqual([]);
}

function waitingOnToday(page: Page) {
  return page.getByTestId("today").getByRole("region", { name: "Waiting for you", exact: true });
}

const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("an approval card names its records the way their pages do, never by id", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(240_000);
  await open(page, "/");

  // Staff: the Shop on, two hoodies, the first with two sizes.
  await op(page.request, "extension.install", { id: "shop", shipped: true }, false);
  const itemName = unique("Hoodie ");
  const slug = itemName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const item = await op<{ id: string }>(page.request, "record.create", {
    object: "shop.item",
    values: { name: itemName, slug, whereSold: "both", category: "Clothing", option1Name: "Size" },
  });
  const otherName = unique("Club hoodie ");
  const other = await op<{ id: string }>(page.request, "record.create", {
    object: "shop.item",
    values: {
      name: otherName,
      slug: otherName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      whereSold: "both",
      category: "Clothing",
      option1Name: "Size",
    },
  });
  const variant = async (size: string) => {
    const name = `${itemName}, ${size}`;
    const made = await op<{ id: string }>(page.request, "record.create", {
      object: "shop.variant",
      values: { item: item.id, name, option1: size, price: 70 },
    });
    return { id: made.id, name };
  };
  const medium = await variant("M");
  const large = await variant("L");
  const ids = [item.id, other.id, medium.id, large.id];

  // The agent: in one titled change set, a new price for M and M moved under the other hoodie
  // (an AI's change of either waits for a person), and L moved to Trash (destructive, waits).
  const app = await connectApp(page, baseURL ?? "");
  const title = `Hoodie range ${unique()}`;
  await call(app.client, "changeset_begin", { title });
  const priced = await call(app.client, "call_operation", {
    name: "record.update",
    input: { object: "shop.variant", id: medium.id, values: { price: 80 } },
    reason: "The supplier put the price up",
  });
  expect(priced.status).toBe("pending_approval");
  const moved = await call(app.client, "call_operation", {
    name: "record.update",
    input: { object: "shop.variant", id: medium.id, values: { item: other.id } },
    reason: "The M is sold as the club hoodie now",
  });
  expect(moved.status).toBe("pending_approval");
  const trashed = await call(app.client, "call_operation", {
    name: "record.delete",
    input: { object: "shop.variant", id: large.id },
    reason: "We no longer sell L",
  });
  expect(trashed.status).toBe("pending_approval");
  await call(app.client, "changeset_commit", {});

  const shopCard = () =>
    waitingOnToday(page).getByRole("region", { name: new RegExp(literal(title)) });

  await scene(
    page,
    "Given an agent asked to change a variant's price, when the admin opens Today, then its card under Waiting for you names the variant, not its id",
    async () => {
      await open(page, "/");
      const card = shopCard();
      await card.scrollIntoViewIfNeeded();
      await expect(card).toContainText(medium.name);
      await expectNoId(card, ids);
    },
  );

  await scene(
    page,
    "Given an agent asked to move the variant under another item, when the admin reads the card, then the change names the item it leaves and the item it joins, not their ids",
    async () => {
      const card = shopCard();
      // The Item field's old and new values are records: named as their pages name them.
      await expect(card).toContainText(otherName);
      const words = await wordsOf(card);
      expect(words.replaceAll(medium.name, "").replaceAll(large.name, "")).toContain(itemName);
      await expectNoId(card, ids);
    },
  );

  await scene(
    page,
    "Given an agent asked to move a variant to Trash, when the admin reads the card, then it names that variant and the item it belongs to, not their ids",
    async () => {
      const card = shopCard();
      await expect(card).toContainText(large.name);
      // The variant's Item is a record: named as its page names it.
      const words = await wordsOf(card);
      expect(words.replaceAll(medium.name, "").replaceAll(large.name, "")).toContain(itemName);
      await expectNoId(card, ids);
    },
  );

  await scene(
    page,
    "Given the card names the variant, when the admin opens the variant's own page, then its heading is the same name",
    async () => {
      await open(page, `/x/shop.variant/${medium.id}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(medium.name);
      await open(page, "/");
      await expect(shopCard()).toContainText(medium.name);
    },
  );

  await scene(
    page,
    "Given the admin comes back to Today a second time, when the page loads fresh, then the card still names every record and shows no id",
    async () => {
      await page.reload();
      await expect(page.locator("html[data-hydrated]")).toBeAttached({ timeout: 30_000 });
      const card = shopCard();
      await card.scrollIntoViewIfNeeded();
      await expect(card).toContainText(medium.name);
      await expect(card).toContainText(large.name);
      await expectNoId(card, ids);
    },
  );

  await scene(
    page,
    "Given the same changes, when the admin opens Approvals, Awaiting review, then the card names the records the same way, with no id",
    async () => {
      await open(page, "/approvals");
      const card = page
        .getByTestId("awaiting-review")
        .getByRole("region", { name: new RegExp(literal(title)) });
      await expect(card).toContainText(medium.name);
      await expect(card).toContainText(large.name);
      await expectNoId(card, ids);
    },
  );

  const people = await seedChangeSet(page, baseURL ?? "");
  await scene(
    page,
    "Given an agent asked to tag two people and delete one, when the admin opens Today, then the card names the people, as it did before, with no id",
    async () => {
      await open(page, "/");
      const card = waitingOnToday(page).getByRole("region", {
        name: new RegExp(literal(people.title)),
      });
      await card.scrollIntoViewIfNeeded();
      await expect(card).toContainText(people.people[0]?.name ?? "");
      await card.getByRole("button", { name: "show list" }).first().click();
      await expect(card.getByTestId("record-list").first()).toContainText(
        people.people[1]?.name ?? "",
      );
      await expectNoId(
        card,
        people.people.map((p) => p.id),
      );
    },
  );

  await scene(
    page,
    "Given the admin approves the Shop changes on Today, when the outcome shows, then the card still names its records, with no id, and the changes applied",
    async () => {
      const card = shopCard();
      await card.scrollIntoViewIfNeeded();
      await card.getByRole("button", { name: "Approve 3 changes" }).click();
      // Moving to Trash is high risk, so the button takes two presses (ADR 0345).
      await card.getByRole("button", { name: "Confirm: approve 3 changes" }).click();
      await expect(card.getByTestId("decision-result")).toHaveText("Applied 3 changes.");
      await card.getByRole("button", { name: "Show changes" }).click();
      await expect(card).toContainText(medium.name);
      await expectNoId(card, ids);
      const got = await op<{ values: Record<string, unknown> }>(page.request, "record.get", {
        object: "shop.variant",
        id: medium.id,
      });
      expect(got.values.item).toBe(other.id);
    },
  );
});
