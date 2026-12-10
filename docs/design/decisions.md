# The owner's design decisions

One line per decision the owner makes on a mockup or a walkthrough: the screen, what they chose or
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
