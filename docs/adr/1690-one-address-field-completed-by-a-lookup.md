# ADR 1690: One address field, completed by a lookup on the host

Status: built, 2026-12-22. Asked for by the owner on a call that day: "everywhere we enter an
address in the app, that should be using Google's API ... I want it to be all clean and tidy
everywhere", and "do it in a reusable way ... it's the same thing everywhere".
Builds on [ADR 0023](0023-extension-contract.md) (countries, states and postcodes are picked and
checked), [ADR 0940](0940-a-rate-limit-per-client-address-for-public-operations.md) (limits on calls open to the
public), [ADR 0424](0424-blocks-as-built.md) (the shared parts are the blocks' base layer) and
[ADR 1317](1317-one-rule-for-a-forms-fields.md) (one rule for a form's fields).

## Context

A street address was typed in five places, each built its own way: the organisation card (six
boxes a row), a job site and a ticketing event's tax address (separate fields of a form drawn from
the object), the shop checkout (seven boxes, the country typed as two letters), and two with no
screen yet (invoice settings' address lines and a location's address). None suggested anything.
No phone screen asks for an address.

## Decision

1. **One field.** `AddressField` in `packages/ui` (and `ui-address-field` in the blocks' base
   layer) is the only place a person types a street address. Its first line suggests addresses as
   it is typed; choosing one fills the second line, suburb or city, state, postcode and country.
   Every part stays on the page and can be typed or corrected. The country, state and postcode are
   the existing place inputs, so they are picked and checked as ADR 0023 says.
2. **Typing by hand is the field, not a fallback.** With no lookup on the host, the lookup down,
   a limit reached or an address the lookup does not know, the list is simply not shown. No error
   is shown for any of them, and nothing about saving depends on the lookup.
3. **One shape.** The field's value is `{ line1, line2, city, region, postalCode, country }`, the
   shape the organisation's addresses already had, with the country and region as the host's
   codes. Nothing stored is migrated: an organisation's addresses, a site's fields and an order's
   delivery address keep their columns, and each screen maps its own names to the shape (a site's
   `suburb` is `city`, an order's `postcode` is `postalCode`). A saved address reads as before.
4. **A record's address is declared, not drawn.** A pack's text field takes `format: "address"`
   and `addressFields`, naming the fields of the same object that hold the other parts. The staff
   app's forms draw the one field for all of them. The Jobs site and the Ticketing event's tax
   address declare it.
5. **One lookup, on the host.** Two operations, `address.suggest` and `address.pick`, open to
   staff, customers and the public. They ask a provider the adapter builds from the environment
   (`ctx.addresses`, given only to these two operations). The key is `GOOGLE_MAPS_API_KEY`, an
   env-only secret: it goes to Google in a header from the host and never reaches a browser, an
   operation's input or output, the database, the audit log or this repository.
6. **The provider is Google Places (New).** Autocomplete (New) for suggestions, narrowed to
   street addresses (`includedPrimaryTypes`: `street_address`, `premise`, `subpremise`, `route`)
   and to the country the field is in. Place Details (New) for the one picked, with a field mask
   of `addressComponents` alone: the Essentials price, and no coordinates. One session token per
   address, made by the field, used for every suggest call and the pick that ends them, then
   thrown away.
7. **What Google is sent:** the text typed, the session token, the countries to look in and a
   language. Never who is typing, their address on the network, or the business.
8. **What is kept.** The parts of the address the person chose, as their own entry, which
   Google's policy allows ("the end user's selected address is then not subject to the Google
   Maps Content restrictions"). Not the list of suggestions, not a place id, not coordinates
   (which may be kept 30 days only). What is typed is not written to the audit log or a log line.
9. **Attribution.** The words "Google Maps" sit in the same box as the suggestions, not
   translated and not wrapped, as Google asks where no map is shown. The host sends the words
   with the suggestions, so the fake provider shows none.
10. **Limits, because each lookup can cost money and one door is public.** In front of the
    provider, tightest first:
    - 30 a minute per caller (`ADDRESS_LOOKUP_RATE_LIMIT`): a staff account, a customer account,
      or a visitor's client address as the keyed hash the pipeline already makes. With Google as
      the provider a missing or failing limiter turns the lookup off. This is the opposite of
      ADR 0091's fail-open, on purpose: a flood limit protects the host, this one protects a bill.
    - Half the day's limit for callers from outside the org, so a public page cannot use up what
      staff need. The admins are told once on the day that half is reached.
    - `ADDRESS_LOOKUP_DAILY_LIMIT` a day per business (300 unless set; 0 turns it off), counted in
      the business's own database (`core_address_lookup_day`, migration 1960), so it holds across
      restarts and processes. The admins are told once on the day it is reached. The default sits
      under the 322 a day the runbook sets at Google, so one business cannot use the host's whole
      quota. The count is per business, not per host: a host of many clients sets it to its
      Google quota divided by its clients, or raises the quota.
    - The limits count calls, not addresses. The field asks only after four characters and a rest
      of 350 ms, which is about six calls and a pick for an address.
    - The day is the UTC day, for the count and for the notice.
    - ADR 0940's flood count per client address still stands in front.
    The hard stop is Google's own: a per-day quota on each method, set in the Cloud console
    (`docs/address-lookup-runbook.md`). The host's limits keep one business or one visitor from
    using it all.

    Known and accepted: `address.pick` does not ask for an earlier `address.suggest` (an id is
    Google's and public; a pick is counted and limited like any lookup). Visitors of a client app
    that names no visitor share one 30-a-minute count, so a busy app without visitor addresses
    gets fewer suggestions, never more.
11. **A fake provider** (`ADDRESS_LOOKUP_FAKE=true`) for tests and local development, as Stream
    and the models have: a few made-up addresses, no call to anyone. `pnpm dev` sets it. A host
    with a key never answers from the fake.
12. **A check.** `scripts/check-shared-parts.mjs` (in `pnpm lint`) refuses an "address box": a
    control with the browser's name for a street address, or one named as a street address,
    outside the shared parts.

## Consequences

- A host with no key works as before, with the new field and no suggestions.
- On a host of many clients the key is the host's (`SHARED` in `ENV_NAMES`): one Google project
  and one bill. Each client's day count is in its own database and its rate count is keyed apart.
  `SHARED` puts the key in each client's environment object on the host, where only host code
  reads it; classing it `HOST` would be tighter and is a follow-up.
- A picked address in a country the form does not take fills only the first line, and a part a
  form does not show is never filled. An answer that arrives after the person typed on is dropped.
- A client app passes the lookup to a block that asks for an address
  (`addressLookupOf(api)` from the `ui-address-field` block); the shop checkout takes it as
  `addresses`. A client app does not hold the host's lists of states, so a state is typed there
  and the host checks it.
- An assistant does not call the lookup (`actors: ["human"]`, not on MCP): it writes the parts it
  was told.

## Not done here

- No phone part: no phone screen asks for an address. The first one that does adds the twin to
  `blocks/native-base`, on the same two operations.
- Invoice settings' `business.addressLines` and a location's `address` have no screen. The
  settings page planned for the business's details
  (`.kim/plans/2026-12-22-settings-account-and-gym-details.md`) uses this field when it is built.
- The Jobs pack's tool input (`siteInput`) still takes the parts from an assistant, as text.

## What was read (2026-12-22)

- Autocomplete (New): <https://developers.google.com/maps/documentation/places/web-service/place-autocomplete>
- Place Details (New): <https://developers.google.com/maps/documentation/places/web-service/place-details>
- Session tokens: <https://developers.google.com/maps/documentation/places/web-service/place-session-tokens>
- Place types (Table B, for `includedPrimaryTypes`): <https://developers.google.com/maps/documentation/places/web-service/place-types>
- The Place resource (`addressComponents`): <https://developers.google.com/maps/documentation/places/web-service/reference/rest/v1/places>
- Usage and billing: <https://developers.google.com/maps/documentation/places/web-service/usage-and-billing>
- Prices: <https://developers.google.com/maps/billing-and-pricing/pricing>
- Policies (what may be kept, attribution): <https://developers.google.com/maps/documentation/places/web-service/policies>
- Service terms: <https://cloud.google.com/maps-platform/terms/maps-service-terms>
- Key security: <https://developers.google.com/maps/api-security-best-practices>

Two things the pages did not state and the build assumes: Place Details takes the session token
as the query parameter `sessionToken`, and a session has no stated time limit. If the first is
wrong, a pick is billed as a plain Place Details call and suggestions per request; nothing breaks.

Prices on that day, per 1,000 after the free monthly amount: Autocomplete Requests US$2.83 (10,000
free), Autocomplete Session Usage free, Place Details Essentials US$5.00 (10,000 free). The price
page did not say in one sentence which of the two autocomplete prices a finished session is
billed at, so the runbook's estimate uses the dearer reading.
