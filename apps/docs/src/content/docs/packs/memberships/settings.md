---
title: "Memberships: settings"
sidebar:
  label: "Settings"
  order: 6
editUrl: false
---

Settings are typed, edited in Settings → Extensions. They are about the place `people` of the menu. A setting that is a person's to change waits for a person when anyone else changes it.

| Setting | Type | Label | Default | Limits | Description |
| --- | --- | --- | --- | --- | --- |
| `plansUrl` | `text` | Where your plans are |   | a person's to change | The page on your site with your plans (https), linked from the email sent before an intro pass ends, when it is on your site (Settings → Routine email). Empty: no link. |
| `bookUrl` | `text` | Where people book |   | a person's to change | The page on your site where people book (https), linked from the email sent before a pass runs out, when it is on your site (Settings → Routine email). Empty: no link. |
| `payDay` | `select` | Payment day | `"joined"` | one of joined, shared | When members who join from now on are charged. A plan can have its own. |
| `payWeekday` | `select` | Payment weekday |   | one of 1, 2, 3, 4, 5, 6, 7 | For prices paid by the week, when everybody pays on the same day. |
| `payDate` | `number` | Payment date |   | min 1; max 28 | For prices paid by the month or year, when everybody pays on the same day. |
| `payFirst` | `select` | The first payment is | `"days"` | one of days, full | What someone pays when they join before the shared payment day. |
| `showAs` | `select` | Show prices as | `"weeks"` | one of weeks, always, never | What members see on a new plan. Each plan can change it. |
| `coolingOffDays` | `number` | Cooling-off period (days) | `0` | min 0; max 30; a person's to change | A new member may end their membership within this many days of joining, counted to the end of the last day, for a full refund of what they paid; each refund is approved by a person who may refund. Not for passes, or for members moving over with a continuation offer; once per member. 0: none. Say it in your membership terms; whether a law asks for one, and how long, is for your lawyer. Shortening it never shortens the period of someone who joined before. |
