# One shared address field, completed by Google

Status: **in build** on branch `timoconnellaus/address-field` (worktree `address-field`). Asked for
by the owner on a call, 2026-12-22, 8:18 and 8:20 PM: "everywhere we enter an address in the app,
that should be using Google's API. For address [completing]. I want it to be all clean and tidy
everywhere." and "do it in a reusable way. We shouldn't be doing too many components... it's the
same thing everywhere."

## The decisions

1. **One field.** `AddressField` in `packages/ui` (web) and its twin in `blocks/native-base`
   (phone). One search box that suggests addresses as they are typed; picking one fills the parts.
   "Enter it by hand" opens the parts (line 1, line 2, suburb or city, state, postcode, country),
   which are the existing `RegionInput`, `PostcodeInput` and `CountryPicker`. With no key, with
   Google down, or for an address Google does not know, the parts are simply what is shown.
2. **One stored shape.** What the organisation card already stores:
   `{ line1, line2, city, region, postalCode, country }`, with the country and region as the
   host's codes (ADR 0023). Nothing is migrated: saved addresses read as before. The Google place
   id may be kept beside it (Google allows that with no time limit); coordinates are not kept
   (Google allows 30 days only).
3. **One server-side lookup.** Two operations, `address.suggest` and `address.pick`, that call
   Google Places (New): Autocomplete, then Place Details with a field mask of
   `addressComponents` only (the Essentials price), under one session token per address. The key
   is a host secret (env only), sent in a header from the server, never to the browser.
4. **Limits.** Per caller and per business per day, and a public caller is counted by its stamped
   address at the flood level; over the limit the field falls back to typing by hand, with no
   error shown.
5. **A fake provider** for tests and local use, chosen the way the other outside services' fakes
   are.
6. **A lint check** refuses a hand-made address box (an input with `autoComplete="address-line1"`
   or `street-address` outside the shared field).

## Google's rules read on 2026-12-22 (links go in the ADR)

- Autocomplete (New): `POST https://places.googleapis.com/v1/places:autocomplete`, key in
  `X-Goog-Api-Key`, `sessionToken`, `includedRegionCodes`.
- Place Details (New): `GET https://places.googleapis.com/v1/places/<id>`, field mask required;
  `addressComponents` bills as Essentials.
- A session is the autocomplete calls ended by one Place Details call; a token is used once.
- Prices (first tier): Autocomplete Requests US$2.83 per 1,000 after 10,000 free a month;
  Autocomplete Session Usage free; Place Details Essentials US$5 per 1,000 after 10,000 free.
- Storing: a place id may be kept; coordinates 30 days; the address a person picked for their own
  entry is theirs, the list of suggestions is not kept.
- Attribution: the words "Google Maps" (not translated, not wrapped) in the same box as the
  suggestions.

## Where an address is typed (surveyed 2026-12-22: main, and the branches `tradies-build`, `gym-setup-build`, `form-fields`)

| Place | File | Stored as | Now |
| --- | --- | --- | --- |
| Organisation details card | `apps/app/src/components/organisations/organisation-details-card.tsx` | `organisation.update` `addresses[]` (`core_organisation_addresses`) | the address field |
| Job site (new-record form and the record's field card) | `packs/jobs/index.ts`, object `site` | record fields `line1`, `line2`, `suburb`, `region`, `postcode`, `country` | the address field, by `format: "address"` |
| Ticketing event's tax address | `packs/ticketing/index.ts`, object `event` | record fields `taxAddress`, `taxCity`, `taxRegion`, `taxPostcode`, `taxCountry` | the address field, by `format: "address"` |
| Shop checkout, post delivery (public) | `packs/shop/blocks/shop-checkout/checkout.tsx` | `order.start` `delivery.address` (`core_order_delivery`) | the address field; the app passes the lookup as `addresses` |
| Invoice settings | `packages/core/src/invoices/settings.ts`, `business.addressLines` | settings JSON, up to 6 lines | no screen yet; the business details page uses the field when built |
| Location | `packages/core/src/fields/location.ts`, `address` | one line of text | no screen yet |
| Jobs `enquire` tool (`siteInput`) | `packs/jobs/tools.ts` | makes a site record | an assistant's input, not a screen |

Not found anywhere: an address typed on a phone screen, in the forms pack (it has no address
question kind), bookings, gym details or the crew and customer screens. The three branches add no
address entry: `tradies-build` only reads a site's address, `gym-setup-build` touches
`create-record-dialog.tsx` (a merge will meet the address group there), `form-fields` (PR 962)
is merged into this branch.

Free-text "where" fields that are not street addresses and were left alone: a person's location
("Sydney, Australia"), a meeting's location, a ticketing event's venue.

## What is built (see ADR 1690)

- `packages/core/src/addresses/lookup.ts`, `operations/address.ts`, migration 1960, the app's
  adapter `apps/app/src/server/addresses.ts`.
- `packages/ui/src/components/address-field.tsx`, in the blocks' base layer as `ui-address-field`
  (with `ui-place-inputs` and `ui-places`).
- The four screens above, the `address` format in the SDK, the lint rule in
  `scripts/check-shared-parts.mjs`, `docs/address-lookup-runbook.md`.

## Pick-up note

Written 8:48 PM, 22 Dec. Everything is committed and pushed on `timoconnellaus/address-field`;
no PR is open yet. Run heavy commands through `/Users/tim/.cos/heavy`, on Node 24.

Done: the lookup, the two operations, the field, the four screens, the format, the lint rule, the
ADR, the runbook, the pictures and docs, the targeted tests, the wording check, and the security
review by a separate agent (nothing critical or high).

Left, in order:
1. The review's fixes:
   - M1: lower `DEFAULT_ADDRESS_DAILY_LIMIT` to 300 (under the runbook's 322 a day at Google) and
     say in the runbook and ADR that a host with many clients sets `ADDRESS_LOOKUP_DAILY_LIMIT`
     to the quota divided by its clients.
   - M2: the limit counts calls, not addresses: `REST_MS` to about 350, `MIN_TYPED` to 4.
   - L1: tell admins once when the outside share runs out (`tellAdminsOnce` in
     `operations/address.ts`).
   - L3: `apps/app/src/server/addresses.ts`: a real key wins over `ADDRESS_LOOKUP_FAKE`.
   - L5: `pick()` in `address-field.tsx`: when the country is not allowed fill only line 1;
     leave `without` parts blank; drop the answer if line 1 changed during the wait.
   - `partsFromGoogle`: `Object.create(null)` for `long` and `short`.
   - Note in the ADR: a pick needs no earlier suggest (L2), unknown client apps share one
     30-a-minute bucket (L4), the day rolls at UTC midnight, and `GOOGLE_MAPS_API_KEY` is classed
     SHARED (safer as HOST: open a `later` issue).
2. `pnpm lint` green: add `blocks/ui-places/places.ts` to `ALLOW` in `scripts/check-display.mjs`
   (same reason as `packages/ui/src/lib/places.ts`), then see the rest of the chain through.
3. After the field changes: `node blocks/web-base.mjs`, `blocks/test/address-field.dom.test.tsx`,
   `packages/core/test/address-lookup.test.ts`, reshoot `ui-address-field` and `shop-checkout`,
   `pnpm --filter @composable-os/docs generate`.
4. Open the PR, wait for PR 962 to merge, merge `main` in, CI green, squash-merge. No release,
   deploy or live key.
5. Not run locally: Playwright (`apps/app/e2e/organisations.spec.ts` was changed to the new
   labels). The nightly run is its first real run.
