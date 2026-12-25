import { expect } from "vitest";
import { create, get, type Journey } from "./journey.ts";

/** A post is written, filed under a category and published. */
export const content: Journey = async ({ admin }) => {
  const category = await create(admin, "content.category", { name: "Journey news" });
  const post = await create(admin, "content.post", {
    title: "Open over the long weekend",
    category: category.id,
  });
  await admin.call("record.publish", { object: "content.post", id: post.id });
  expect((await get(admin, "content.post", post.id)).title).toBe("Open over the long weekend");
  const categories = await admin.call("x.content.categories");
  expect(JSON.stringify(categories)).toContain("Journey news");
};
