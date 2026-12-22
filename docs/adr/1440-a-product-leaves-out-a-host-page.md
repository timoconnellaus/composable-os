# ADR 1440: A product leaves out one of the host's own pages

Status: proposed, 2026-12-22. Waiting for the owner's yes.

Amends [ADR 1000](1000-places-and-presets-how-a-business-sees-the-admin.md) (places and presets)
and [ADR 1002](1002-products-built-once-added-to-or-bespoke.md) (products). Follows the owner's
request of 2026-12-22: a gym drops the business-to-business extras and keeps the CRM.

## Context

A product chooses its packs, so a gym has never had Deals, Leads or Lifecycle. It could not choose
among the host's own pages. A core page the menu did not hold was put back where it suggests
(`buildPlaces`), and the command palette offered every core page to every business. The only way
to keep one out of sight was to hold it somewhere.

One of those pages is made for a business that sells to companies. Suggested contacts lists the
outside addresses a business has exchanged mail with, grouped by their company's email domain,
and suggests job changes. It fills from a connected mailbox. A gym's people are its members, and
no mailbox connection ships since [ADR 1310](1310-one-target-aws.md) decision 29, so in a gym the
page was always empty. It sat under People, in a tab called "To review", and its demo had to
explain why it was empty.

The outside data services a sales team uses (ZoomInfo, web search) went earlier, in stage 73
step 9, for every product. This record is about what was left.

## Decision

1. **A product's menu may name the host's own pages its kind of business does not have:**
   `menu.without`, a list of core page ids. It is part of the product's definition, so a business
   that needs the page back is bespoke and takes it off the list (`cos product copy gym`), as it
   would change any other part of the menu.
2. **A page left out is offered nowhere.** The menu puts it in no place, by suggestion either, and
   the command palette does not list it. `places.mine` returns the addresses left out (`leftOut`,
   one list with the Platform pages of
   [ADR 1430](1430-settings-platform-pages-from-the-product.md) a product does not show) so
   the app need not know the product.
3. **Nothing else changes.** The page's route, its operations, their permissions and the data stay
   the host's. Leaving a page out is about what a business is shown, never about what it may do: a
   permission is still the only thing that refuses. A business that moves to a product with the
   page finds its data there.
4. **The check holds it.** `checkProduct` and `checkBespokeProduct` refuse an id that is not a
   core page, one a place also holds, and one named twice.
5. **The gym leaves out Suggested contacts.** Its People place holds Duplicates and Recent
   activity. The CRM product and the fixture keep the page.
6. **The CRM stays.** People, organisations (a gym's suppliers), the inbox, notes, tasks,
   duplicates and recent activity are untouched, and so is the CRM's code.

## Not decided here

These are also shaped for a business that sells to companies, and a gym still shows them. Each
changes core's own screens or the CRM's code, which this change was asked to leave alone, so they
wait for the owner:

- Settings → Assignment rules, whose card speaks of "leads and deals".
- A person's job title and the organisation they work at.
- An organisation's industry, domains and parent organisation, on a supplier's page.
- Calendar connections that put meetings on timelines.

## Consequences

- A gym's People place loses the "To review" tab; Duplicates is a tab under its own name.
- The gym's demo no longer explains an empty Suggested contacts.
- `places.mine` adds these addresses to `leftOut`, the list ADR 1430 brought. The API contract and
  the docs page are regenerated.
- A product that leaves nothing out behaves as before.
