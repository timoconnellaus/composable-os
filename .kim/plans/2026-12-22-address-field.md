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

## Where an address is typed today

Being listed (a survey of main and the branches `tradies-build`, `gym-setup-build`,
`form-fields`). Known on main:

| Place | File | Stored as |
| --- | --- | --- |
| Organisation details card | `apps/app/src/components/organisations/organisation-details-card.tsx` | `organisation.update` `addresses[]` |
| Job site | `packs/jobs/index.ts` (object `site`: `line1`, `line2`, suburb, region, postcode, country) | `x_` record fields |
| Shop checkout, post delivery | `packs/shop/blocks/shop-checkout/checkout.tsx` | `order.place` `delivery.address` |
| Invoice settings | `packages/core/src/invoices/settings.ts` `business.addressLines` | settings JSON, up to 6 lines |

## Pick-up note

Nothing is built yet at the time of this note. Order of work: the lookup (core operations, the
Google provider and its fake, limits), the web field, the phone field, the replacements above, the
lint check, the ADR, tests, a security review by a separate agent, then one PR. It merges after
PR 962 (`form-fields`), whose `<Field need=…>` rule the field must follow.
