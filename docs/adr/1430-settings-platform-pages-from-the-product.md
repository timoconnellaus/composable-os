# ADR 1430: Settings → Platform pages come from the product

Status: proposed, 2026-12-22. Built on the branch `cloud/platform-settings-config`; the owner has
not yet agreed it.

Amends [ADR 1000](1000-places-and-presets-how-a-business-sees-the-admin.md) (decision 7, the three
sections of Settings) and [ADR 1002](1002-products.md) (what a product holds).

## Context

Settings has three sections. The first, Your business, is drawn from the host's answer
(`places.mine`): the product's menu says what sits under each place. The third, Platform, was a
list of 13 cards written in the page itself (`apps/app/src/routes/_app/settings/index.tsx`), with
their titles, descriptions, icons and addresses. Every product showed all 13, in one order, and
the only way to change that was to edit the screen. Search kept a second list of the same pages.

A gym owner and a sales team do not need the same machinery in front of them, and a product is
where that kind of difference is written (ADR 1002).

## Decision

1. **The pages are written once**, in `PLATFORM_PAGES` (`products/src/platform-pages.ts`), beside
   `CORE_PAGES`: for each of the 13, an id, its title, its one-sentence description, its address
   and a lucide icon name. The words are the ones the cards had.
2. **A product's menu names the ones it shows**: `menu.platform`, a list of ids, in the order its
   admins see them. Left out, a product shows every page in the catalogue's order, so a page added
   later appears without each product being edited. An empty list means no Platform section.
3. **The host answers, the app draws.** `places.mine` gives an admin `platform` (each page with
   its words, icon and address) and gives everyone else an empty list (U14). The settings page
   draws that answer and holds no list of its own; it keeps only the map from icon name to icon.
4. **Search follows.** `places.mine` also gives `leftOut`, the addresses of the pages the
   product leaves out, and the command palette does not offer them.
5. **Leaving a page out hides it; it takes no right away.** The page still opens by its address
   for an admin, and every operation behind it keeps its own permission. A product that must stop
   people doing something does it with permissions and policy, never with this list.
6. **The check holds it.** `checkProduct` and `checkBespokeProduct` refuse an id that is not a
   page and a page named twice, and a bespoke product read from storage is refused the same way.
7. **No shipped product changes.** `gym`, `crm` and the fixture name no `platform`, so each still
   shows the 13 cards in the order they had. Which pages a gym or a tradie should see is the
   owner's decision, made later in each product's `product.ts`.

## Consequences

- Adding a Platform page is one entry in `PLATFORM_PAGES`, an icon in the settings page's map if
  it is a new one, and the route.
- `places.mine` gains two fields (`platform`, `leftOut`); the API contract
  (`packages/core/api/v1/staff.json`) records them.
- The card for Installed features is found in tests by `settings-platform-installedFeatures`
  (it was `settings-installed-features`).
- The section's own description still names storage and updates whatever a product shows. If a
  product drops those pages the sentence wants a look.
- A single business cannot change the list for itself. That would be a setting an admin edits, and
  ADR 1002 keeps a product's menu out of per-client storage; it is left for the owner to ask for.

## Note, 2026-12-22 (ADR 1440)

`platformLeftOut` is `leftOut`: one list of the addresses search does not offer, holding the
Platform pages a product does not show and the pages its kind of business does not have
([ADR 1440](1440-a-product-leaves-out-a-host-page.md)). `pagesLeftOut` in core builds it.
