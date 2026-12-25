import { expect } from "vitest";
import { create, get, type Journey, list } from "./journey.ts";

/** The business posts to everyone and to one group, and nothing waits to be looked at. */
export const community: Journey = async ({ admin }) => {
  const group = await create(admin, "community.group", { name: "Regulars" });
  const news = await admin.call<{ id: string }>("x.community.gymPost", { words: "Open late" });
  const theirs = await admin.call<{ id: string }>("x.community.gymPost", {
    words: "Regulars only",
    group: group.id,
  });
  expect((await list(admin, "community.post")).map((post) => post.id)).toEqual(
    expect.arrayContaining([news.id, theirs.id]),
  );
  expect((await get(admin, "community.post", theirs.id)).values).toMatchObject({
    group: group.id,
    kind: "business",
    state: "shown",
  });
  // Customers' own posts are off until the business turns them on.
  const { items } = await admin.call<{ items: { extension: string; values: object }[] }>(
    "extensionSettings.list",
    { extension: "community" },
  );
  expect(items[0]?.values).toMatchObject({ on: false });
  expect(await admin.call("x.community.toCheck", {})).toEqual({ items: [], more: false });
};
