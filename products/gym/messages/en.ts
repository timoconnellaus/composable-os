// The gym product's message file, English (stage 86 Part H, ADR 1080 decision 5): built from one
// part per slice (`en/<slice>.ts`) and a common part, so sessions rebuilding slices in parallel
// never edit one file. A key is dotted and says where its words are: `slice.<key>` is a slice's
// name across the top. The product's terms (member, class, coach) are its glossary
// (`product.ts`), never spelled out here.
import { defineMessages } from "@composable-os/sdk/messages";
import common from "./en/common.ts";
import events from "./en/events.ts";
import gym from "./en/gym.ts";
import memberships from "./en/memberships.ts";
import online from "./en/online.ts";
import shop from "./en/shop.ts";
import team from "./en/team.ts";
import website from "./en/website.ts";

export default defineMessages({
  ...common,
  ...gym,
  ...events,
  ...shop,
  ...online,
  ...memberships,
  ...team,
  ...website,
} as const);
