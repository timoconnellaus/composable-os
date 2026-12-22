// The gym product's setup (stage 91 Part B, ADR 1160): the set-up records every gym starts with,
// in a gym's words, made once by the host at its first install (step 2). Its demo
// (products/gym/demo) files its procedures, help pages and posts under these, by
// `{ $setup }`, and makes none of its own (step 6). What one gym has and another does not (its
// rooms, class types, plans and prices) is the business's, made in the app, and the demo's.
import type { SetupEntry } from "../src/setup.ts";

export const setup = [
  // Knowledge: the sections staff procedures are filed under.
  {
    key: "knowledge:section:safety",
    record: { object: "knowledge.section", values: { name: "Safety", order: 1 } },
  },
  {
    key: "knowledge:section:desk",
    record: { object: "knowledge.section", values: { name: "Front desk", order: 2 } },
  },
  // Knowledge: the topics members' help pages are under.
  {
    key: "knowledge:helptopic:bookings",
    record: {
      object: "knowledge.helptopic",
      values: { name: "Booking classes", order: 1, icon: "calendar" },
    },
  },
  {
    key: "knowledge:helptopic:memberships",
    record: {
      object: "knowledge.helptopic",
      values: { name: "Memberships and passes", order: 2, icon: "credit-card" },
    },
  },
  // Equipment 0.2.0: an item's Place became Location, a pick-or-add list (the owner, 2026-12-11).
  // A running gym's places are copied in once, each its own location, written one way; a new gym
  // has none and this makes nothing. Safe to run again: an item with a location is left alone.
  {
    key: "equipment:location-from-place",
    upgrade: true,
    call: {
      op: "fieldOptions.carry",
      input: { object: "equipment.item", from: "place", to: "location" },
    },
  },
  // Content: the category the website's posts start in.
  {
    key: "content:category:news",
    record: { object: "content.category", values: { name: "News" } },
  },
] as const satisfies readonly SetupEntry[];
