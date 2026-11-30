---
title: "Presets"
description: "How a preset gives a kind of business its menu, record tabs and Settings, how one is written, and how a client picks it."
sidebar:
  order: 7
editUrl: false
---

A **preset** is the admin as one kind of business sees it, written in code
([ADR 1000](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/1000-places-and-presets-how-a-business-sees-the-admin.md); `packages/presets`).
It says:
- which **places** the menu has, in order;
- which tabs each place holds;
- which role sees which places;
- where each pack's set-up sits in Settings → Your business;
- the order and labels of a record page's tabs.

Packs offer screens and lists and **suggest** a place for each. The preset arranges them in the
business's words. Two ship: `gym` (an owner's 14 places, a coach's 6) and `crm`.

## What the host does with it

`places.mine` builds each person's menu from:
- the client's preset;
- the packs installed;
- the person's role and what they may open.

The sidebar, a place's tab strip, the command palette, Settings → Your business and a fixed-role
account's small shell all render that one answer. Some things drop out:
- a tab whose pack is not installed, or that the person may not open, is dropped;
- a place left with no tab is dropped;
- a pack role is given no record list.

Anything offered that the preset does not mention (an uncovered pack's screen, an organisation's
own extension's list) goes where it suggests: the preset's place of that key, the place it
`absorbs` the key into, or a place of that key added after the preset's.

With no preset the menu is one place per suggested key, core's pages included:
- Today, Inbox, People and Organisations first;
- then the packs' places;
- Payments, Reports and Settings last.

## Writing one

A preset is a file in `packages/presets/src`, made with `definePreset` and listed in `PRESETS`
(`index.ts`). It is named for a kind of business, never for a client.

```ts
export const studio = definePreset({
  id: "studio",
  label: "Studio",
  places: [
    { key: "today", label: "Today", icon: "sun", holds: [{ core: "today" }, { core: "tasks" }] },
    {
      key: "classes",
      label: "Classes",
      icon: "calendar-days",
      holds: [
        { screen: "bookings/classList" },
        { screen: "bookings/desk", label: "Book someone in" },
        { list: "bookings.class", label: "Timetable" },
      ],
    },
    { key: "settings", label: "Settings", icon: "settings", holds: [{ core: "settings" }] },
  ],
  menus: { admin: ["today", "classes", "settings"], coach: ["today", "classes"] },
  absorbs: { bookings: "classes" },
  settings: { classes: { packs: ["bookings"], lists: ["bookings.classtype"] } },
  covers: ["bookings"],
  leaves: [],
  recordTabs: { person: [{ key: "overview", label: "Overview" }, { key: "bookings", label: "Classes" }] },
});
```

- **A tab** holds one of these:
  - a pack screen (`{ screen: "<pack>/<key>" }`);
  - a list (`{ list: "<pack>.<object>" }`, with `view` to open one of the pack's saved views);
  - a core page (`{ core: "people" }`, from `CORE_PAGES`).

  `label` replaces its own name. A tab of several `parts` shows them one under another on its first
  part's page (the gym's Today holds today's checklists under Today).
- **`menus`** gives each role's places by role key:
  - `admin`, `member` and `viewer`;
  - a pack role's key (`coach`).

  A pack role with no menu gets every place holding something it may open.
- **`settings`** files each pack's typed settings (`packs`) and set-up lists (`lists`) under a place
  of Settings → Your business.
- **`covers`** names the packs the preset answers for. **`leaves`** names what they offer that is
  reached only by links and search.
- **`recordTabs`** orders and labels the tab keys core and packs name on a record page (U26).

**The check** (`checkPreset`, run by the package's tests over every pack the release carries)
fails when:
- something named does not exist;
- something is held twice (U2);
- a role is unknown;
- a record page's tabs share a label;
- a covered pack's screen, list with a place, set-up list or settings are neither held nor left.

So a pack that adds a screen fails CI until each preset covering it says where it goes. Never
loosen the check to get a build through: place the screen.

## Choosing one for a client

The setting `COS_PRESET` names a preset by its id; an id the release does not have is refused.
- **A client on a host of many clients:**
  - `cos client add <client> --setting COS_PRESET=gym` when it is added;
  - `cos client setting set <client> COS_PRESET gym` later.

  Each client's menu follows its own setting, never another client's.
- **A single-client deployment:** its `COS_PRESET` var, else its product's `preset` in
  `product.ts` (`crm` for the CRM).
- **None set:** the menu is built from the packs' suggestions alone.

Nothing of a preset is stored per client, its words included: changing a menu or its words is a
change to the preset and a release. A business whose words differ needs a preset of its own kind.


This guide is [docs/guides/presets.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/guides/presets.md), written by hand beside the code.
