// The Website slice of the gym product (stage 86 Part J, ADR 1080): Posts, Help pages, Forms and
// their Answers, then Website settings. New answers are its home's queue and on Today.
import type { MenuPlace, MenuSlice } from "../../src/product.ts";

export const websitePlaces: MenuPlace[] = [
  { key: "posts", label: "Posts", icon: "newspaper", holds: [{ list: "content.post" }] },
  {
    key: "helpPages",
    label: "Help pages",
    icon: "life-buoy",
    holds: [{ list: "knowledge.helppage" }],
  },
  { key: "forms", label: "Forms", icon: "clipboard-list", holds: [{ list: "forms.form" }] },
  {
    key: "answers",
    label: "Answers",
    icon: "inbox",
    holds: [{ list: "forms.submission", label: "Answers" }],
  },
];

export const website: MenuSlice = {
  key: "website",
  label: "slice.website",
  icon: "globe",
  home: { queue: "forms.submission" },
  places: ["posts", "helpPages", "forms", "answers"],
  settings: { packs: ["forms"], lists: ["content.category", "knowledge.helptopic"] },
};
