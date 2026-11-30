# Ghetto staff app: the mental model

## Where we are

The staff app on staging gives an admin a sidebar of **67 entries**. The UI rules agreed on 2026-11-30 (`docs/ui-rules.md`: menus follow jobs, one way in, each role sees its own menu, never show the machinery) already say what is wrong with it. What is missing is the concrete model those rules point at, and a way for a pack to fit into it.

## The proposed model

1. **The menu lists places.** A place is what a person at this gym goes to find, in the gym's words: Today, Classes, Members, Programs.
2. **Lists live inside a place.** A record type (Series, Pass types, Logged sets) is a tab or a link inside its place, never a menu entry.
3. **Set-up lives in Settings**, grouped by the same places. The menu is for the day's work.
4. **The machinery is an admin corner** at the bottom of Settings: extensions, automations, system status.
5. **Each role has its own menu**, a subset of the same places.

## Why the sidebar is 67 entries today

- Every record type a pack declares becomes a menu entry unless the pack opts it out (30 entries under "Extensions").
- Every pack screen gets a heading the pack names itself (20 entries under 6 headings).
- The 15 core entries are the CRM's (Organisations, Suggested contacts, Duplicates), not a gym's.
- Nothing decides the menu as a whole.

## Decisions

- **The model is agreed** (2026-11-30): places in the menu, lists inside a place, set-up in Settings, machinery in an admin corner.
- **An owner's menu has 14 places:** Today, Classes, Members, Programs, Courses, Events, Shop, Inbox, Payments, Team, Equipment, Website, Reports, Settings.
- **The menu stays flat for now** (owner, 2026-11-30). Grouping the places under areas of the business (Sales, Marketing, Team) was mocked up for a grown menu of 22 entries and left out, to refine later. The 14 are ordered by how often they are used. The preset's format allows groups with headings, so adding areas later needs no new platform work.
- **Team holds the people things** (roster, time off, pay, procedures to read). Equipment and its faults are their own place, for the owner. Rule U1's example ("Roster", not "Team") is amended: the test is whether a person can guess what is inside.
- **The first screen is Today:** what is on and what needs you. Numbers move to Reports.
- **Two menus at Ghetto: owner and coach.** Ghetto has no staffed front desk, so there is no front-desk menu; the coach taking a class books people in and ticks who came, from Classes. Rostered staff and door staff keep their small shell.
- **A record page follows the same model.** A member's page goes from 18 tabs to about six (Overview, Bookings, Training, Payments, Messages, Paperwork); a pack puts its table into a named tab instead of adding its own.
- **Structure in code, words in data.** The places, what goes in each and who sees them are a preset per kind of business ("gym" first): a typed file in the repo, checked against the packs' screens at build, shipped in the worker. A client picks its preset. Only its words are stored per client, in its database (ADR 0980). A pack still suggests a default place. Rejected: one platform-wide list of places (general packs sit differently in different kinds of business), and the whole menu in the database (it drifts when a pack renames a screen, and has no build check or review).
- **Settings has three sections:** Your business (grouped like the menu, holding each pack's set-up lists and rules), People and access, and Platform (admins only). A person's own preferences (notifications, the assistant's memory and voice, routines, theme) move to the account menu under their name, as most apps do. A coach has no Settings entry.
- **"Extensions" becomes "Installed features"**, in the Platform corner only.
- **Organisations are Suppliers, a tab in Shop,** in the gym preset. Members has no Organisations tab; other organisations are found by search and from a person's page.
- **The rest of the CRM-shaped entries go inside the place they belong to, never in the menu.** Suggested contacts and Duplicates: one "To review" tab in Members. Activity: a "Recent activity" tab in Members. Approvals: "Waiting for you" on Today, its count shown in the menu. Tasks: a tab on Today. Dashboards: Reports. Orders and Subscriptions: tabs in Payments. Assistant: the "Ask AI" button, not a menu entry. Trash and Automations: Settings, Platform. Search finds each by its old name.
- **Ghetto's menu says Members.** The platform keeps People as its default and a business sets its own word.

## Open questions

None. The model is agreed, with three examples.

## Examples worked through

1. The menu (the mockup beside this plan).
2. A member's page: 18 tabs today, about six proposed.
3. Settings: 28 cards and 13 set-up lists today, three sections proposed.

## Next

1. Write the model into `docs/ui-rules.md` and an ADR (places, presets in code, words per client, tabs on record pages, the Settings sections).
2. Audit every staff screen against it, as the owner's day and then a coach's.
3. Group the changes into a stage spec: the platform work (presets, a pack placing its screens and tables) first, then the gym preset, then each screen.
