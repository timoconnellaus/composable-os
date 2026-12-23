# Settings: an Account section and one Gym details page

Status: **proposed, not agreed.** Drawn in a cloud thread on 2026-12-22 without the owner in the
room, so there were no rounds. Every decision below is a proposal with its reason. Nothing is
built, no ADR is written and no rule is changed until the owner agrees the design
(`skills/design-screens`, "When the design is locked").

Branch: `cloud/settings-account-gym-details`. Numbers held for it: ADRs 1450 to 1459, stage 125.

## What is drawn

Hand-drawn on the shared styles (`.kim/mockups/shared/css`), in each product's theme and shell, at
1280 and 390 wide. They are not FigCraft frames and no code draws them.

| Mock-up | File (`.kim/mockups/`) |
| --- | --- |
| Settings, recommended | `gym/settings/settings.html`, `settings-phone.html` |
| Settings, option B: Account first | `gym/settings/settings-option-b-account-first.html`, `…-phone.html` |
| Gym details | `gym/settings/gym-details.html`, `gym-details-phone.html` |
| Gym details, a change waiting | `gym/settings/gym-details-a-change-waiting.html`, `…-phone.html` |
| The same two pages for Tradies | `trade/settings/settings.html`, `business-details.html`, and `-phone` |

## The problem

- A gym's own details are in three places with three ways of saving. Settings → General shows the
  name, time zone and logo but cannot change them (only the set-up wizard can), saves the currency
  from a bar at the bottom and the country from its own button. The legal name, address and tax
  number are in the invoice settings (`invoices` settings, `business`).
- General is not on the Settings page at all; it is reached only by its address.
- Piece 4 of the same day's work moves the 13 Platform cards into config. That leaves the owner
  with nowhere to see what they pay for, and Support access sits under People and access although
  it is about our staff, not theirs.

## Proposed decisions

1. **One details page holds everything about the business itself.** Its title is the product's
   word: "Gym details" for Gym, "Business details" for Tradies. The word comes from the product's
   words (ADR 0980 decision 5, piece 1), so a business can change it. Kind: a set-up page. Width:
   narrow.
2. **Four groups, in this order:** Name and logo; Contact details; Country and currency; Invoices
   and receipts. Names are typed. Country, time zone and currency are sentences with a picked
   value (U36, U27).
3. **One Save for the whole page,** in the save bar, in place of today's three ways. A change to
   the currency says what will happen before it is saved (S3, U11), in the words General uses
   today: amounts are relabelled, never converted.
4. **Nothing is kept twice.** The page edits what the host already holds: `settings` (name, logo,
   time zone, country, currency) and the invoice settings' `business` (legal name, address lines,
   tax number and its label). The one address on the page is the invoice address. "ABN" is the
   tax number's label, which follows the country.
5. **Settings gets an Account section,** for admins only, last on the page, where Platform was. It
   holds "Your subscription" (today's Plan page) and Support access, which moves from People and
   access. Reason: U15 puts the business's set-up first, and the model agreed on 2026-11-30 drew
   "About the business" under Your business.
6. **The details page is the first card of Your business.** A coach still has no Settings entry.
   An owner who is not an admin sees the details but cannot change them, as on General today.
7. **"Plan" is renamed "Your subscription".** U13 already names "Plan" as a word with three
   meanings, and in a gym a plan is a membership plan.
8. **General goes.** Its address forwards to the details page.

## Working defaults, 2026-12-22

The owner has not answered. So that the other pieces can go on, the project's coordinator chose
these as working defaults. They are not the owner's agreement, and he can change any of them.

- Account sits last, and the details page is the first card of Your business (open item 1, the
  recommended placement).
- Phone, email and website stay on the page as new fields (open item 2).
- "Plan" is called "Your subscription" (open item 3).
- Plan is assumed to stay a screen an owner can open (open item 4).

## Open, for the owner

1. **Where Account sits.** Recommended: last, with the details page under Your business
   (`settings.html`). Option B puts Account first and the details page in it
   (`settings-option-b-account-first.html`). B reads well if "Account" is meant to be where an
   owner starts; it breaks U15 as written, so U15 would be amended.
2. **Phone, email and website are new.** I found no setting that holds them. They are drawn
   because a details page without them looks unfinished, and the website, emails and invoices
   would read them. Leaving them out keeps the page to what exists today.
3. **"Your subscription" or another word** ("Billing"). Recurring payments from members are
   already called subscriptions in some places, which is the risk with this one.
4. **Whether Plan stays a screen.** This design assumes piece 4 leaves the owner a way to see
   their plan and usage. If Plan becomes config only, Account holds Support access alone and is
   better folded into People and access.
5. **Three things on General have no home here,** and I left them alone: the assistant's name,
   "Run set-up again" and the sample data (gym set-up is not to be touched today).

## Not checked or not drawn

- Dark theme, a person who may not change the page, and the errors (a logo too large, a name left
  empty).
- The place cards under Your business keep today's words (a list of what each holds). Piece 7 is
  moving class types, rooms, coaches, plans and passes out of Settings, so those cards will change
  there, not here.
- The Tradies place cards are examples: Tradies has no packs agreed.
- The address, phone numbers, legal names and tax number in the mock-ups are made up.

## Wording

Every word in the mock-ups was run through `avoid-ai-writing` in detect mode on 2026-12-22: no
findings. Each card's line is a sentence with a verb (U41). No screen carries text that explains
the screen.

## If agreed, what follows

1. ADR 1450 for decisions 1 to 8; U15 amended (its check names three sections); `CONTEXT.md` for
   "details page" and "Account".
2. Stage 125's spec with acceptance criteria: one operation to read and one to save the page's
   fields across both stores, the product's word for the title, the forward from General.
3. The frames in FigCraft from these mock-ups (`design/apps/gym.figcraft`, `trade.figcraft`),
   agreed before any build. (2026-12-24: FigCraft is gone, ADR 1830, so there are no frames to draw. The build follows the
   agreed mock-ups, ADR 1770.)
