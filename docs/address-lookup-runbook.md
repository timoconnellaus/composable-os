# Address suggestions: setting up Google

The address field suggests addresses as they are typed (ADR 1690). The suggestions come from
Google Places, asked by the host with one key. Until the key is set, every address field works
with no suggestions: nothing else changes.

This is done once per host, by a person with the Google account and its billing. Nothing here
goes in the repository.

## In Google Cloud

1. **A project.** Make one for this alone (say "Composable OS addresses"), so its bill and its
   limits are only this. A host of many clients uses the one project.
2. **Billing.** Link a billing account to the project. Google's APIs do not answer without one,
   even inside the free amounts.
3. **One API.** Turn on **Places API (New)**. Not "Places API", which is the old one, and nothing
   else: no Maps JavaScript, no Geocoding.
4. **A key.** Credentials, Create credentials, API key. Then on the key:
   - API restrictions: restrict it to **Places API (New)** only.
   - Application restrictions: **IP addresses**, the host's outbound address or addresses (on AWS,
     the box's Elastic IP). Not "HTTP referrers": the key is never used from a browser.
5. **Quotas, the hard stop.** APIs and services, Places API (New), Quotas. Set a limit **per
   day** on each of the two methods the host calls, Autocomplete and Place Details (the console
   lists them by method). Google suggests the free monthly amount divided by 31: 322 a day each
   keeps the month inside the 10,000 free of each. Past a quota Google refuses, the field stops
   suggesting until the next day, and addresses are typed.
6. **A budget alert.** Billing, Budgets and alerts: an alert at a small amount (say US$20 a
   month). An alert only sends an email; the quota is what stops the spend.

## On the host

Set the secret `GOOGLE_MAPS_API_KEY` to the key, in the host's environment, the way the host's
other secrets are set. Optional: `ADDRESS_LOOKUP_DAILY_LIMIT`, the lookups one business may make
in a day (300 when unset; 0 turns suggestions off). The host also limits each caller to 30 a
minute, and callers from outside the business to half the day's limit.

Keep the two numbers in step. The 300 is for one business and sits under the 322 at Google. On a
host of many clients, either set `ADDRESS_LOOKUP_DAILY_LIMIT` to the Google quota divided by the
number of clients, or raise the quota in step 5 (and expect a bill past the free amounts). A day
here is the UTC day, so the count starts again at 11 am in Sydney in summer.

To check it: open an organisation, Edit, Add address, and type a street. Suggestions appear with
"Google Maps" under them.

## What it costs

Google's prices on 2026-12-22, in US dollars, each with a free amount a month:

| What is billed | Free a month | Then, per 1,000 |
| --- | --- | --- |
| Autocomplete requests | 10,000 | $2.83 |
| Place Details Essentials (the address picked) | 10,000 | $5.00 |
| Autocomplete session usage | no limit | free |

An address takes about six suggestion calls and one pick. Counting every call at the dearer price:

| Addresses a month | Suggestion calls | Picks | About |
| --- | --- | --- | --- |
| 500 | 3,000 | 500 | $0 |
| 1,500 | 9,000 | 1,500 | $0 |
| 5,000 | 30,000 | 5,000 | $57 |

With the quotas in step 5 at 322 a day, the month cannot leave the free amounts. The prices and
free amounts are Google's to change: check
<https://developers.google.com/maps/billing-and-pricing/pricing> before raising a quota.

## Turning it off

Remove `GOOGLE_MAPS_API_KEY`, or set `ADDRESS_LOOKUP_DAILY_LIMIT=0`. Addresses are then typed.
