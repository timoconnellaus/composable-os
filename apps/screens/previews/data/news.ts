// Dummy data: a gym's news, as its members' app reads it (the Content pack's News category).
import type { ContentOperations, PublicPost, RichText } from "@composable-os/pack-content/client";
import { at } from "../../src/fake.ts";

type Out<K extends keyof ContentOperations> = ContentOperations[K]["output"];

const line = (text: string): RichText => ({
  blocks: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

const post = (id: string, title: string, excerpt: string, body: string): PublicPost => ({
  object: "content.post",
  id,
  values: { title, slug: id, excerpt, body: line(body), publishedAt: at("08:00") },
});

export const newsPosts: PublicPost[] = [
  post(
    "easter-hours",
    "Hours over the long weekend",
    "Closed Friday, mornings only on Monday",
    "We are closed on Friday. On Monday the gym is open from 7 am to noon, with one class at 8 am.",
  ),
  post(
    "new-bikes",
    "Eight new bikes in the bike room",
    "Ready for Evening Spin tonight",
    "The new bikes are in. Come ten minutes early the first time and a coach will set yours up.",
  ),
  post(
    "open-day",
    "Bring a friend on Saturday",
    "Every class is open to a guest",
    "Any member can bring one friend to any class this Saturday. Tell the desk their name first.",
  ),
];

export const newsAnswers = {
  "x.content.categories": {
    categories: [{ id: "cat_news", name: "News", slug: "news" }],
  } as Out<"x.content.categories">,
  "content.get": (input: { slug: string }) =>
    ({
      kind: "record",
      ...(newsPosts.find((p) => p.values.slug === input.slug) as PublicPost),
    }) as Out<"content.get">,
  "content.list": { items: newsPosts, nextCursor: null } as Out<"content.list">,
};
