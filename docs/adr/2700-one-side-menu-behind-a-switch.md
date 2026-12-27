# ADR 2700: One side menu, behind a switch

Status: accepted, 2026-12-26 (the owner's agreement of the same day to a clickable mock-up of the
whole menu: "Yes, build it"). Issue #1369. Replaces decision 8 of
[ADR 1000](1000-places-and-presets-how-a-business-sees-the-admin.md), decisions 2 and 6 of
[ADR 1080](1080-slices-object-roles-and-words-in-files.md) and part C of stage 86, and rewrites U25 and U29 of
[`ui-rules.md`](../ui-rules.md), for a business whose switch is on.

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
7. **The frame draws the host's answer and decides nothing**
   (`apps/app/src/components/frame/side-frame.tsx`, over the shared parts in
   `packages/ui/src/components/side-shell.tsx`). The area you are in is always open. The others open
   by their arrow and stay open until it is pressed again or the page is loaded again. On a phone the open area's
   pages are a row under the bar, and Menu holds everything. The full shell and a fixed role's shell
   use the same frame. A fixed role's asks the host for nothing the role is refused, so its search
   finds pages and no records.
8. **The way back names where you came from.** A page reached from another has a link to it, by its
   name. A move by the menu or by search starts again. This and what was opened lately are kept on
   the open page and forgotten when it is loaded again (`apps/app/src/lib/back-trail.ts`).
9. **Add is what a role adds every day.** The product lists it for each role. The host leaves out
   what the person may not make. An entry opens a dialog of the host's or today's page for it.
10. **Search finds a page by its name, its area, the lists on it and its old names,** and a setting
   by its own name although the menu has one line for several (`under` in the answer).

**Amended 2026-12-27** (#1383, #1378), with the switch on only:

11. **A page is called what the menu calls it.** The frame gives the open page its name
    (`PageFrameContext`, `name`), and `PageHeader` shows it where the title is one of the page's
    earlier names: a tab's, a list's, its place's or one of the page's `words`. The page's first
    tab has the page's name, any other its own. A list the menu opens on one view ("Orders to
    send") has that name on that view only. A board chosen from several keeps the choice as its
    title. A title that says the days shown (`dated`) goes beside the name. The server reads the
    menu before it draws, so a title doesn't change once the page is up. A way back says the menu's
    name too, or the page's own title where the menu has none.
12. **No tab says its page's name again.** On a phone the tabs are a row under the area's pages. A
    product names a page's first tab for what it shows ("Calendar", "All", "By day"). The product
    check refuses a tab given its page's own name, on a page of several tabs in an area of several
    pages.
13. **Search lists an address once**, by its name in the menu, and its other names find it too.
14. **Things that are ways of seeing one thing are one page with views** (`views` on the page), not
    a page with tabs. The page keeps its name on every view, with a button for each view under it
    (`apps/app/src/components/frame/page-views.tsx`). A view opens today's page for what it shows,
    at the address it has, or a list on one of its saved views. A view may show only while it has
    any lines (`shown: "any"`), or have no button and be opened by search (`"search"`). It may say
    how many lines it has (`count`).
15. **A page's first view may be one list of several lists** (`all`), at `/page/<page>`. The product
    says the columns, and for each list what a line is called and which field fills each column. The
    app reads each list as the person signed in and joins them
    (`apps/app/src/components/places/mixed-list.tsx`), so a list they may not read adds no line. A
    pack's role is given none: its menu holds only what its places hold. With the switch off the
    address says the page isn't there.
    Two of the app's own pages may be in such a list, for what no list of records holds: who owes
    money, and the Inbox's conversations with its texts (`SIDE_ROW_PAGES`,
    `products/src/side-menu.ts`). Their columns are the kind, what a line is about, the amount and
    the date (`#kind`, `#about`, `#amount`, `#when`), read through the same operations as today's
    pages. Lines are newest first, or oldest first for a page of things that wait (`oldest`), by
    the date each list says (`at`). A column that no list the person may read fills isn't drawn.

**Amended 2026-12-27: there is no switch.** The owner: "Push the side menu not as a switch. I don't
know why it was a feature toggle to begin with."

16. **Every business whose product has a side menu has it.** `COS_SIDE_MENU` is ignored, whatever it
    holds; the setting is still accepted, so a client with it stored upgrades as before. This
    replaces point 6 and what the points above and below say of the switch being off. The frame it
    replaces is still drawn for a product with no side menu.

## Consequences

- With the switch off the answer has no `side` and is otherwise the same, which a test holds for
  every role of the fixture and the gym (`packages/core/test/side-menu.test.ts`).
- Until a business is moved, a product with a side menu keeps two menus. A new screen goes in a
  place and on a page; the product check says when one is missing.
- A manager (ADR 2461) is a member with more granted, so `menu.menus` has no role of theirs. The side
  menu may give them a list of their own, `roles.manager`; without one they see the member's.
- With the switch off, the lists a page with views joins stay the separate pages they are today.
