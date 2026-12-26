# ADR 2700: One side menu, behind a switch

Status: accepted, 2026-12-26 (the owner's agreement of the same day to a clickable mock-up of the
whole menu: "Yes, build it"). Issue #1369. What it replaces in
[`ui-rules.md`](../ui-rules.md), [ADR 1000](1000-places-and-presets-how-a-business-sees-the-admin.md) and
[ADR 1080](1080-slices-object-roles-and-words-in-files.md) is replaced with the frame that draws it, not here.

## Context

The staff app has slices across the top, the open slice's places as a sidebar, tabs over a place
and Settings beside them. The sidebar changes with the slice, so where a page is depends on where
you are. The owner agreed one side menu that stays put. A gym starts using the app within days, so
its staff must see no change until the business chooses it.

## Decision

1. **A product may have a side menu**, `menu.sideMenu`, written beside its places
   (`products/src/side-menu.ts`). It has areas, each with pages; a page holds one or more of the
   things the places hold, shown as tabs when there are several. Two levels, never a third. A role
   has at most twelve areas with Settings, an area six pages, and the foot of a phone five entries.
   Each role lists the areas it sees and what is along the foot.
2. **It takes nothing from the menu it rearranges.** `menu.places`, `menu.slices` and `menu.menus`
   stay as they are. They are the whole menu while the switch is off, and they still decide what a
   pack role may open. The product check refuses a side menu that leaves out something a place
   holds, holds it twice, or uses one name for two things a role sees. It refuses
   one the host could not read, by the host's own rule (`products/src/side-shape.ts`).
3. **It opens nothing.** `places.mine` answers as it always did and adds `side`
   (`packages/core/src/side-menu.ts`). A pack role's side menu holds only what its places hold.
   For the rest of the staff it holds only what passes its gate. A page, an area or a settings link
   with nothing the person may open is left out. Addresses do not change.
4. **What a product did not foresee is not lost.** A list from an added pack becomes a page of the
   area its place's other pages went to. For a role without that area, it is an area of its own
   after the product's.
5. **Settings is one entry with a menu of its own.** Its groups are the product's; settings no line
   names (Settings → Your business) are listed in one of them. It opens on today's Settings page,
   which lists every setting, the Platform pages and People and access pages no line names too.
6. **`COS_SIDE_MENU` is the switch, for one business at a time.** It is the operator's client
   setting, as `COS_AI` is ([ADR 1800](1800-a-switch-that-turns-ai-off.md)): `on` turns it on, and
   anything else, or nothing, is off. A client with none does not take its deployment's. No operation
   changes it. A product with no side menu has none whatever the switch says.

   ```sh
   cos client setting set <id> COS_SIDE_MENU on --env live
   cos client setting unset <id> COS_SIDE_MENU --env live
   ```

   The host uses the new value within 10 seconds, and a page already open within five minutes or
   when it is loaded again. Nothing is stored, so turning it off leaves nothing behind.

## Consequences

- With the switch off the answer has no `side` and is otherwise the same, which a test holds for
  every role of the fixture and the gym (`packages/core/test/side-menu.test.ts`).
- Until a business is moved, a product with a side menu keeps two menus. A new screen goes in a
  place and on a page; the product check says when one is missing.
- A manager (ADR 2461) is a member with more granted, so `menu.menus` has no role of theirs. The side
  menu may give them a list of their own, `roles.manager`; without one they see the member's.
- A page that will be made of several of today's pages shows them as its tabs until it is built.
