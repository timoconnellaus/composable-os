# How screens are designed: slices and rules

## Why
The gym admin has 14 places and 47 tabs. 23 tabs are the default list a pack gets for free, and only 14 are designed screens (8 of them in Team). Events, the shop and memberships make the money and have no designed staff screen. The cause is that declaring an object gives it a table, a record page and a form without anyone deciding what the screen is for.

## Settled 2 December 2026

## What this interview settled
- What a "slice" is, and which slices the gym has
- The rules every pack and screen must follow, and which ones a check enforces
- Which slice is rebuilt first, as the worked example

## Decisions
- **What a slice is.** An area with its own work, its own home, a short menu and its own settings. It doesn't have to be a line of business that sells.
- **The gym's slices.** Gym (the day-to-day), Events, Shop, Online, Memberships, Team and Website. People, Payments, Reports and Settings sit across all of them.
- **Moving between slices.** Links across the top, with a dot on a slice where something is waiting. The open slice's own menu sits in the sidebar. On a phone the links become a scrolling row.
- **Every object says what it is.** The roles are sold, work, library, set-up and log, and the role decides the object's screens. `cos ext check` fails a pack that leaves it out.
- **Anything sold is made in an editor with a live preview.** The preview shows what the customer will see, and draft and on sale are separate states.
- **A tab exists only where someone goes to do something.** Rows reached from elsewhere (bookings, tickets, enrolments) show on their class, event or person. A log has no create form: a ticket is made by selling one, and staff use Add a guest on the event.
- **Set-up lists move into each slice's own settings.** A plain table is fine there.
- **Shop is rebuilt first.** It's the worked example the rules are tested on.
- **Every word a person reads lives in message files.** There is one per pack and per product, keyed, in English first. A check fails on text written inline. Existing screens move over as each slice is rebuilt. The files cover staff screens, customer screens and website blocks, emails, texts and notifications, and errors. The descriptions written for the AI stay in English beside the code.
- **Each product has a glossary of its terms.** Messages refer to it, so a product changes a term once and it changes everywhere.
- **One Today across every slice.** It lists what needs doing in each slice, with a way into the slice.
- **Act where you are.** An item is handled at up to four depths: in place on its row, a sheet, an expanded sheet, then its own page. Each object's design chooses which depths it gets and what each shows. Going straight to the page is allowed, but rare.
- **One person page for the whole business.** It shows what the person holds from every slice.
- **Money.** Each slice's home shows its own sales. Refunds, failed payments and payouts are one Payments place across the business.
- **Memberships is a slice.** It covers making plans and passes, who holds what, and payments due.
- **No switcher with one choice.** A coach who works only in Gym sees no switcher. A business with one line of business sees none either: the slice is simply the app.
- **One search across the top.** It finds anything in any slice and opens it in its own slice.
- **The product decides the slices.** It lists them, and each pack says which slice its screens belong to. An addition can add to a slice or add a new one.

## Next steps
1. Write the agreed rules into `docs/ui-rules.md` and `docs/screen-standards.md`, plus an ADR for object roles and slices
2. Make `cos ext check` enforce what can be checked
3. Rebuild the first slice against the rules, with a "what good looks like" agreed first
4. Recheck the screen steps of stages 82–85 against the rules before building them
