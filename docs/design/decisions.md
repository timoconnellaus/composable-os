# The owner's design decisions

One line per decision the owner makes on a design (a mock-up, or a FigCraft frame
between 2026-12-08 and 2026-12-23) or a walkthrough: the screen, what they chose or
changed, and their reason in their own words. A reason that comes up twice becomes a line in
`rubric.md`, or a check, if it can be one.

- 2026-12-07, the approval card (Today's Waiting for you, Approvals' Awaiting review; COS-13):
  mockup A, a plain card whose outcome shows in place (`.kim/mockups/a-plain-card-decided-card-shows-its-outcome.html`),
  over B (a risk phrase on every risky change, the card leaving with a toast). "The title already
  says what will happen, so a risk label repeats it; keeping the decided card in place keeps
  failures readable and says the outcome once." A risk phrase only where the title can't say it
  (sending outside, changing set-up); the count is of changes, each approved or rejected on its own.
- 2026-12-07, a record page's side column (member and organisation, COS-16): **B, filled panels
  plus one Add row**. Empty panels take no space; linking a parent or child stays one click from
  the page ("it matters for kids' classes"), where A hid it in the ⋯ menu and C needed a new product
  setting. Automations move to History, Similar records shows only on a match, and an admin sees
  "No app account" in place of an empty Customer account panel.
- 2026-12-07, the member's History, Progress and training session on a phone (COS-20): **days
  as "27 Feb 2026" and logged sets written like targets**. A day goes through `formatDay`, the
  same way the session screen writes it, "so the member's screens agree"; "Last time" is grouped
  like the target line ("3 × 8 reps @ 57.5 kg", "2 × 45 s, then 40 s") because it "reads the same
  as the target just above it and stays short on a phone"; the Progress row's detail uses the same
  writing, since it had the same fault.
- 2026-12-07, the app's date and time picker and its empty lists (COS-60): **A, wheels in a
  sheet**, over B (tap grids): "wheels are what people expect on a phone for a day and a month,
  and the same part extends to hours and minutes; grids don't fit times." The birthday is the
  first user (day and month, Remove and Save). An empty list offers its next step only where it
  has one (icon, title, line, one action: "You have no subscription", to the website); "Nothing
  needs your attention." stays a line.
- 2026-12-08, the door scanner's result card (COS-17): **B, the amount owing in its own panel**. The
  amount is what the person at the door must act on, so it reads as its own block after the
  verdict, without a new colour.
- 2026-12-07, how an untitled record shows in the record picker, the board's columns, the
  automation test's picker and the merge dialog (COS-63): **A, the usual name, a date only when
  names repeat**. A record is named as record pages name it (its title, else the record it is
  about, else the kind of record), never by its id; "Added 3 Dec, 9:14 am" shows only when two
  choices share a name, over B (a detail line on every choice, which "doubled every list for
  little gain") and C (name only, which left duplicates looking identical): "lists stay short and
  calm, and the date appears only where two names collide." The merge dialog's line under each
  record is its subtitle, else "Added 3 Dec · last changed today", because merging is choosing
  between near-duplicates and "last changed" hints which one people use.
- 2026-12-07, a date and time on the generic record form and record page (COS-59): **A, a quiet
  "Bangkok time" line** under the input, and the same words beside the time on the record page,
  only when the record's zone is not the business's (`.kim/mockups/cos-59-mockup-a.html`), over B
  (nothing added): "here the zone is the point", ADR 0460 already names it this way for events,
  and shown only when it differs most forms are unchanged.
- 2026-12-08, one work order's progress steps (the Tradies staff app, `design/apps/trade/staff/work-order`):
  the first step read "Taken". "What does 'taken' mean here - it's ambiguous." He asked for the
  cause and a rule rather than a fix: U38, a label is understood by itself.
- 2026-12-08, the Tradies landing page's reasons to switch: "No contract, and a price you can see"
  was rejected. "This is common AI phrasing. It feels weird. I would have said: no lock-in contract
  and clear pricing." The rule from it is U39, name a thing by the name people already use. The
  three reasons as agreed: no lock-in contract and clear pricing; route planning for the whole
  team, included; built for real estate agency work.
- 2026-12-08, the Tradies landing page: "A mobile app for crews is part of the first version" was
  rejected. "Don't mention versions, architecture, etc." The rule from it is U40, say what it does,
  not how or when it was built.
- 2026-12-08, the Tradies landing page: "Every part, with a column for each place" was rejected
  ("that stupid AI wording"), and he asked for the rules of conorbronsdon/avoid-ai-writing to be
  part of the project's rules. The rule from it is U41, words read as a person wrote them.
- 2026-12-08, the Tradies landing page: "Every office screen works on a phone" was rejected. "This
  is expected - it doesn't need to be said." The rule from it is U42, leave out what the reader
  already expects. The line "In development with our first customer" is not shown anywhere on the
  page either.
- 2026-12-08, the Tradies landing page's look: "The website has no character either", beside a
  hi-vis workwear advert, and "The screenshots on the website look terrible... It's not how landing
  pages present these things." The rules from it are U43, a site looks like the trade it serves,
  and U44, composed shots instead of screenshots. Stock photographs of tradies in hi-vis stand in
  until the first customer's own are taken.
- 2026-12-08, the Tradies theme: hi-vis yellow on a charcoal frame.
- 2026-12-08, the Tradies designs, five flaws given rules before any fix: a toast over a row or a
  button (U45), tabs that do not fit (U46), a pane with no empty look (U47), a long address pushing
  the name off a row (U48), one fact in several reds (U49).
- 2026-12-08, the work orders list (`design/apps/trade/staff/work-orders`): a work order whose
  tenant has agreed a time, with the visit not yet booked, gets its own group, "Ready to book".
- 2026-12-08, the Tradies designs: the owner picked an option for each of the 20 flows, each the
  recommended one (`design/apps/trade/OPTIONS.md`).
- 2026-12-08, the storeperson's tab and screen: "Stocktake", the trade's word, over "Counts" and
  "Stock takes" (U39).
- 2026-12-11, touch fields: on a phone, the library draws the text of a touch `Input` and
  `Textarea` at 16 px, the size the code shows there. The code keeps `text-base md:text-sm`,
  since iOS zooms into a field whose text is under 16 px. A touch `SelectTrigger` stays at 14 px,
  as its code does: it opens a list and takes no typing.
- 2026-12-11, a part drawn at both widths (SettingSentence's touch Select and Switch on a phone,
  PR #876): it keeps two copies of the control, one for each width, the other hidden by a class
  (`phone:hidden`, `desk:hidden`; a Select, which draws no element, inside a `contents` wrapper).
  Checked in Chromium at 390 and 1280 px, and with a `data-breakpoint` pin: the hidden copy is
  `display: none`, so the accessibility tree holds one combobox and one switch and Tab reaches
  only the shown ones. Rejected: a part that draws one control from its `breakpoint` prop. The
  prop is unset where the window decides (the jobs settings screen), so the part would have to
  read the width in script, which draws nothing until the page has loaded and misses a screen's
  `data-breakpoint` pin on a wrapper; and the touch Switch is a different element (a 44 px button
  around the track), which no class on one control can give. What follows from two copies: a
  control drawn at both widths takes no `name` (a form sends a hidden control's value too; the
  generator refuses one); tests find it by role, as a test by text matches the hidden copy's words
  too; and when a screen wires it, the caller gives its value and change, so both copies show the
  same. The phone's Switch is the touch Switch (`size="touch"`): the Switch's code link maps the
  library's size, as the Checkbox's does.
- 2026-12-11, an empty state's description on a screen: the words a part shows only when a switch
  is on (`{has description ? " description=…" : ""}`) are the design's words, as its title is, not
  a prop left to the caller (`emptyStateDescription`). Keyed words with values (the Gym's "The gym
  is closed from {from} to {to}.") give their data as props; words with no key stay the caller's.
  With `--optional`, each value is optional and the description is given when every one is; the
  empty state is drawn either way.
- 2026-12-11, Team settings (`design/apps/trade/scheduling`, Rostering's settings and its Duties):
  a set-up page made of sentences, as Jobs settings and Stock settings are, with the duties as a
  group of rows and an Add button under them. It sits last in the Team slice's menu. The other
  Tradies settings areas (General, People and access, Payments) are core pages shared by every
  product and stay generic, not drawn for Tradies.
- 2026-12-11, `SettingSentence` (library 153): its select and switch take the caller's value,
  change and options, so a set-up page drawn from it saves what is chosen.
- 2026-12-11, the gym's slices in the staff app (stage 86 step 1, ADR 1080; the gym shell in
  `design/apps/gym.figcraft`): the design draws Today, Classes, Programs, Members and Team; ADR
  1080 names Gym, Events, Shop, Online, Memberships, Team and Website. Built as one list, the
  design's first: **Today, Classes, Programs, Members, Events, Shop, Online, Team, Website**, with
  People, Payments, Reports and Settings across. Classes holds the timetable, bookings,
  appointments, weekly classes and the equipment (the owner's answer that equipment is the gym's
  floor); Members holds the members, memberships and the inbox (the design's Memberships screens
  show Members as the open slice, so there is no Memberships link); Website holds the website and
  the screens on the wall; Team holds the coach's My shifts and To read. The design's Home and Door
  entries in the Classes menu are not built: no slice home or door screen exists yet (stage 86's
  later steps). GUESSES.md item 6 still asks the owner to confirm the links.
- 2026-12-11, the top bar when the links do not fit: nine links do not fit beside the business's
  name, search, Build, Ask AI, notices and the account menu at 1280 px. The links that do not fit
  go under a last link, "More" (a menu, with the dot when one of them waits), rather than shrinking
  the search field further or wrapping the bar. On a phone the links are the row under the bar the
  design draws, which scrolls sideways, the open one brought into view.
- 2026-12-11, the phone's bar: the design draws only the menu button, the business's name and
  notices. Search, Build, Ask AI and the account menu go in the drawer, under the menu; the
  keyboard shortcuts still open search and the assistant.
