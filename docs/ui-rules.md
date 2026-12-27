# UI rules

Every staff, customer and public screen follows these rules, in the product's admin, on a client's
website and in its app. They were agreed with the owner on 2026-11-30.

- A finding about a screen cites the rule it breaks ("breaks U13").
- A PR that adds or changes a screen names the rules it applies.
- What a mockup is compared with before the owner sees it, and every correction the owner has given
  on one, is in [`.kim/design-rules`](../.kim/design-rules/rules.md).
- What a finished screen must have, by kind of screen, is in [screen-standards.md](screen-standards.md).
- A finding no rule covers adds a rule: a PR to this file, with the owner's agreement. A
  retired rule's number is never reused.

Each rule has the rule in one line, why it holds, how to check a screen against it, an example, and
its source. Most sources are Nielsen's 10 usability heuristics; the rest are named on the rule.

## Reviewing screens

Work through the screens as a role's day goes, not screen by screen in the order of the code:

1. **The owner:** setting up the business, then a normal day of checking what happened, approving
   what waits and changing what needs it.
2. **The front desk:** opening up, checking people in, booking and taking walk-ins, answering
   questions, closing.
3. **A coach:** seeing today's classes, ticking who came, giving and recording training, on a phone,
   during a class.

Then the customer's screens (signing up, booking, paying, their own account) and the public ones. At
each screen, grade it against every rule and write down each break with its rule's number.

## The rules

### U1. Menus follow jobs, not tables

**Rule:** menus follow jobs, not tables, and each item is named by the thing a person goes to find,
in the business's words (Today, Classes, Programs, Members), never one entry per record type.

**Why:** people arrive with a job to do; a menu of tables makes them translate that job into the
data model first, and a category made up for the menu makes them guess what is inside it.

**Check:** every menu entry serves a job; no entry exists only because a table does; each is named
by what a person goes to find, in the business's words, not a category invented for the menu.

**Example:** a "Class types" entry beside "Classes" and "Bookings" breaks it; class types are set up
in Settings and reached from Classes. "Memberships", not a made-up category like "Sell". A place may
hold several lists when a person can guess what is inside: "Team" holding the roster, time off, pay
and what staff must read passes; equipment under "Team", or a made-up "Operations", breaks it (ADR
1000).

**Source:** task-based information architecture; Nielsen, match between system and the real world.

### U2. One way in

**Rule:** each thing has one place in the menu. Raw record pages stay reachable by link and search,
not as a second menu entry.

**Why:** two entries for one thing make a person wonder whether they are different, and which one
is right.

**Check:** no two menu entries lead to the same records; every record list in the menu appears
once.

**Example:** a sidebar "Exercises" entry as well as Programs → Exercise bank breaks it.

**Source:** task-based information architecture; Nielsen, consistency and standards.

### U3. Each role sees its own menu

**Rule:** the owner, the front desk and a coach each get the menu for their work, not everyone's.

**Why:** entries a person can't or won't use bury the ones they need and invite them into screens
that refuse them.

**Check:** signed in as each role, every menu entry is one that role uses; nothing in it answers
"you don't have permission".

**Example:** a coach's menu is Today, Classes and Programs, not Settings, Payments and Reports.

**Source:** role-based navigation.

### U4. Edit where you use it

**Rule:** a list you pick from (equipment, a lead's source) is added to from the picker itself, by
those allowed. Settings is not the only way.

**Why:** a missing option found mid-task otherwise means leaving the task, finding the list in
Settings and starting again.

**Check:** every picker over a list the business keeps has an "Add …" in it for those who may add
to the list.

**Example:** adding "Sandbag" to the equipment list while writing an exercise. U17 is the general
case.

**Source:** Nielsen, flexibility and efficiency of use.

### U5. Pickers scale

**Rule:** up to about 7 options, show them all; beyond that, a search box with chips. Never a wall
of checkboxes or a dropdown of 100.

**Why:** a person recognises a short list at a glance, and finds an item in a long one by typing
it, not by scanning.

**Check:** a picker of up to about 7 options shows them all; a picker of more is a search box, with
the chosen items as chips; none is a wall of checkboxes or a long dropdown.

**Example:** an exercise's equipment is a search box with chips, not 40 checkboxes.

**Source:** Nielsen, recognition rather than recall.

### U6. The words are the business's

**Rule:** no developer words (record, object, extension, pack, field, operation, schema) in front of
staff or customers. General packs use no gym-only words; a business's product names its own.

**Why:** a screen in the platform's words makes people learn the platform before they can do their
work.

**Check:** read every label, heading, button, message and empty state on the screen; none uses a
developer word, and a general pack's screen uses no gym-only word.

**Example:** "No records in this object" breaks it; "No classes yet" follows it.

**Source:** Nielsen, match between system and the real world.

### U7. An empty screen says what to do next

**Rule:** an empty screen says what will be there and gives the one action that fills it.

**Why:** an empty table looks broken, and a new business sees many of them on its first day.

**Check:** empty each list, board and dashboard on the screen; each says what goes there and offers
one action to add it (or says who can).

**Example:** "No class types yet. Class types set how a class is booked. Add a class type."

**Source:** empty-state design.

### U8. Nothing half-set-up shows

**Rule:** a switched-off or unconfigured part stays out of sight, rather than showing a warning
wall.

**Why:** warnings about what the business doesn't use read as faults, and hide the ones that
matter.

**Check:** on a host with a feature off or not set up, no screen shows that feature's errors or
controls outside the place where it is switched on.

**Example:** the automation editor showing the AI step's red binding error on a host where AI is
off breaks it; the AI step should not be offered there.

**Source:** Nielsen, aesthetic and minimalist design; progressive disclosure.

### U9. Screens speak for where they run

**Rule:** a client on a shared host never sees instructions meant for a self-hosted install (your
Cloudflare account, docs/deploying.md, command-line flags).

**Why:** a client on a host of many clients can't act on them, and they suggest the client must run
infrastructure.

**Check:** signed in to a client on a shared host, no screen, message or email tells the client to
do something in a Cloudflare account, read the repository's docs, or run a command or set a flag.

**Example:** "Set the secret with wrangler secret put" on a shared-host client's settings breaks it;
"Ask your provider to connect email" follows it.

**Source:** ours, specific to a host of many clients.

### U10. Phone first for the floor

**Rule:** anything a coach or the desk does during a class works one-handed at phone width.

**Why:** on the floor staff stand with a phone in one hand and people in front of them, not at a
desk.

**Check:** at 375px wide, every action of a coach's or the desk's in-class work is reachable with
a thumb, with targets at least 44px, no sideways scroll and no hover. The 44px is ours, from Apple's
Human Interface Guidelines; WCAG 2.2 AA asks only 24px.

**Example:** ticking who came to a class is a list of names with a tap target each, not a table
with a checkbox column at the far right.

**Source:** mobile-first for frontline staff.

### U11. Dangerous and lasting actions say what will happen

**Rule:** dangerous and lasting actions say what will happen before they happen, in plain words
(can't be undone, who is told, what is charged).

**Why:** people stop a mistake when they see its effects, not when they see "Are you sure?".

**Check:** for each dangerous or lasting action (one that can't be undone, tells people, charges
money or changes who may do what, such as a role change), the confirmation names its effects.

**Example:** "Cancel this class? The 12 people booked are emailed. Those who booked with a
membership or pass get the class back; anyone who paid on the website is refunded once a member of
staff approves it. This can't be undone."

**Source:** Nielsen, error prevention.

### U12. A screen shows a person's work, not the data model

**Rule:** a form asks for what the person knows, in the order they know it; computed and system
fields stay out of the form.

**Why:** a form laid out like a table asks people for things they don't know and things the system
works out.

**Check:** every field on the form is one the person fills from what they know; no field is computed,
an id or a timestamp the system sets; the order follows the task.

**Example:** a new booking asks who and which class, then shows the rest; it doesn't ask for
"status" or "created by".

**Source:** Nielsen, match between system and the real world.

### U13. One word, one meaning

**Rule:** a word names one thing across the whole app.

**Why:** when one word means several things, people can't tell which one a screen or a message is
about.

**Check:** each noun in the menu and in the screen's headings, buttons and messages names the same
thing everywhere it is used.

**Example:** "Bookings" as a list, a menu heading, a person's tab, a class's tab and a dashboard
breaks it; so do "Desk" and "Plan" each meaning three things.

**Source:** Nielsen, consistency and standards; match between system and the real world.

### U14. Never show the machinery

**Rule:** no formulas, JSON, internal keys or raw minute counts on any screen, and none of the
platform's own words for how it is built (extension, pack, object, operation, host) outside
Settings → Platform.

**Why:** the machinery means nothing to the person and makes the screen look unfinished.

**Check:** no value on the screen is JSON, a key, a formula, a placeholder for a missing name or a
number that needs converting.

**Example:** a program's layout shown as JSON, or a time shown as "Local minute 758" instead of
12:38 pm. A menu section headed "Extensions" breaks it; the list of what is installed is "Installed
features", in Settings → Platform (ADR 1000).

**Source:** Nielsen, match between system and the real world; aesthetic and minimalist design.

### U15. The business's set-up comes first

**Rule:** Settings opens with what the business runs on (class types, rooms, coaches, booking
rules), in plain screens; platform plumbing (AI, MCP, storage, updates, system status) sits in an
admin-only corner below. A person's own preferences are not in Settings: they are in the account
menu under the person's name.

**Why:** the owner goes to Settings to set up the business, and the plumbing is rarely touched and
only by an admin.

**Check:** Settings has three sections in this order: Your business, People and access, Platform;
the plumbing is in Platform and shown only to admins; notifications, the assistant's memory and
voice, routines and theme are in the account menu; a role with nothing to change in Settings has no
Settings entry.

**Example:** Settings opens on Your business, grouped like the menu (Classes, Memberships,
Programs…), with "Platform" (AI, connections, updates) at the bottom for admins. A pack's rules (a
booking window, a drop-in price) edited only on a page that lists installed features break it; they
belong in Your business under the place they are about (ADR 1000).

**Source:** progressive disclosure.

### U16. Search reaches everything

**Rule:** ⌘K finds every page and every record a person may open, not just the base records.

**Why:** people remember a name, not where its page sits in the menu.

**Check:** from ⌘K, type the name of any screen, any setting and any record of any pack the person
may open; each comes up and says where it lives. A page that was renamed or moved is found by its
old name too.

**Example:** typing an exercise's name finds it in the exercise bank, and typing "roster" finds the
roster.

**Source:** Nielsen, recognition rather than recall.

### U17. Never make me leave a screen to fix something it needs

**Rule:** if a screen needs a missing option, record, setting or permission, it offers to fix it
right there, or says exactly who can.

**Why:** a person who leaves to fix something loses their place and often their work.

**Check:** for every way the screen can be blocked, it offers the fix in place, or names the person
or role who can fix it.

**Example:** a class can't be booked because no room exists: "Add a room" on the spot, not a hunt
through Settings. U4 is one case of this.

**Source:** ours, the owner's.

### U18. Always say what happened

**Rule:** after every action the screen shows the result in plain words: saved, sent, waiting for
approval, failed. Nothing happens silently.

**Why:** without it people repeat the action or leave unsure it took.

**Check:** do each action on the screen; each shows its result, including when it waits for
approval.

**Example:** "Sent for approval. You'll see it here once someone approves it."

**Source:** Nielsen, visibility of system status.

### U19. Errors say how to fix them

**Rule:** an error names what went wrong in the person's terms and the next step, never a code.

**Why:** a person can act on what went wrong and what to do; they can't act on a code.

**Check:** cause each error the screen can show; each says what happened and what to do next, with
no code, stack or internal name.

**Example:** "This class is full. Add them to the waitlist?" instead of "409 CONFLICT".

**Source:** Nielsen, help users recognise, diagnose and recover from errors.

### U20. Undo beats "Are you sure?"

**Rule:** everyday actions can be undone for a short while; a confirmation is kept for what truly
can't be undone (U11).

**Why:** confirmations on every action are clicked through without reading; undo catches the slip
afterwards.

**Check:** each everyday action (archive, remove, move) offers undo; a confirmation is allowed only for
what U11 covers.

**Example:** "Booking removed. Undo" instead of a dialog before removing it.

**Source:** Nielsen, user control and freedom.

### U21. The same action looks and sits the same everywhere

**Rule:** save, add, filter, back and the record's main action are in the same place with the same
words on every screen; the button that makes a record reads its object's words.

**Why:** people learn where things are once and then stop looking.

**Check:** against two other screens of the same kind (list, record, form), the screen's common
actions are in the same places with the same words.

**Example:** the button that makes a record is top right on every list, and reads the object's
own words (its `byHand.label`, ADR 1050): "Give a ticket", "New class type".

**Amended 2026-12-02 (the owner):** the example said "Add" on every list, never "New" or "Create".
The place stays; the words are the object's, since the job differs from list to list.

**Source:** Nielsen, consistency and standards.

### U22. Good defaults

**Rule:** a new record starts filled with the likely answer (today, this coach, the usual room); a
person changes, not types.

**Why:** most new records take the usual answer, and typing it each time is slow and invites
mistakes.

**Check:** open each "add" form; every field with a likely answer starts with it.

**Example:** adding a class from the timetable starts with that day, its usual coach and its usual
room.

**Source:** Nielsen, flexibility and efficiency of use; error prevention.

### U23. Usable by everyone

**Rule:** readable contrast, every action reachable by keyboard, labels screen readers can read,
nothing told by colour alone.

**Why:** staff and customers include people who can't see colour, use a keyboard or use a screen
reader.

**Check:** the screen meets WCAG 2.2 AA in full. Its main points: contrast of at least 4.5:1 for
text, every control reached and used by keyboard with visible focus, every control and image
labelled, every state told in words or a shape as well as colour.

**Example:** a late cancel shown as a red dot breaks it; a red dot with "Late cancel" follows it.

**Source:** WCAG 2.2 AA.

### U24. Fast for repeat work

**Rule:** the desk's and a coach's frequent actions take one or two taps or a shortcut, with no page
loads in between.

**Why:** they do these actions dozens of times a day, often with a queue in front of them.

**Check:** count the taps and page loads for each frequent desk and coach action; none takes more
than two taps or loads a new page.

**Example:** checking someone in is one tap on their name on today's class list.

**Source:** Nielsen, flexibility and efficiency of use.

### U25. One Settings, apart from the day's work

**Rule:** what the business offers and how it runs is set up in Settings and nowhere else in the
menu. Settings is one entry at the foot of the menu, with a menu of its own grouped like the main
one and a way back over it. The menu is for the day's work, and each area's pages link to that
area's settings.

**Why:** set-up is done once and changed now and then, by a few people; the day's work is done all
day, by everyone. Mixed together, set-up forms crowd the screens people use most, and people who
may not change them still see them.

**Check:** each menu item other than Settings opens on the day's work; no set-up form sits in the
menu; an area's line in Settings has the area's name; each day-to-day screen that has set-up links to
it at the top right, and, signed in as each role, the link shows only to those allowed to change
that set-up. In a product with no side menu (ADR 2700), a slice has a settings link of its
own beside its places, and Settings lists the same pages.

**Example:** set-up is membership and pass types, class types, areas, booking rules, products and
ticket types; the day's work is who holds what, today's classes, orders and this week's roster. A
schedule is changed where it stands: the timetable is changed on the timetable, by those allowed
(ADR 1330, amended 2026-12-16), and the booking rules stay in Settings. Memberships opens on who holds which membership; membership types
are in Settings → Your business → Memberships, and the Memberships screen links there for those who
may change membership types. A membership types form as the Memberships landing page breaks it.
U25 says where U15's business set-up lives, and the set-up link is U3 within a screen. Adding an
option or a missing record from where you are (U4, U17) is still allowed: a new pass type made
while selling one doesn't break it.

**Source:** progressive disclosure; role-based navigation; the owner, 2026-12-26 (ADR 2700).

### U26. A record page's tabs are questions, not tables

**Rule:** a record page has a few tabs, each a question a person asks about that record (what do
they hold, what are they booked into, what have they paid), with the lists that answer it inside;
never one tab per kind of record that mentions it.

**Why:** a tab per table makes a person translate their question into the data model, the same
fault U1 names in the menu, and every installed feature makes the page longer.

**Check:** no two tabs have the same label; no tab exists only because a table points at this
record; the first tab answers what a person most often opens the page to find out; installing a
feature adds to an existing tab unless it brings a new question.

**Example:** a member's page with Overview, Bookings, Training, Payments, Messages and Paperwork;
its Overview shows what they hold, what is coming up and what needs sorting. Eighteen tabs, two of
them "Memberships", breaks it (ADR 1000).

**Source:** task-based information architecture; Nielsen, recognition rather than recall.

### U27. A value with a known set is picked, not typed

**Rule:** a value that has a known set (a time zone, a country, a state, a currency, a weekday) is
picked from that set, by its name; one with a strict format (a postcode, an email) is typed with the
format checked as you type, in words, and checked again by the host.

**Why:** typing a code ("AU", "Asia/Bangkok") asks a person to know the machine's spelling, and every
typo becomes bad data the system then cannot use (a ticket that can't be taxed, a reminder a day
early).

**Check:** no field on the screen is a free text box for a value with a known set; each strict
format shows what is wrong before saving, and the host refuses the same.

**Example:** an event's "Country (for tax)" as a text box saying "Two letters, e.g. AU" breaks it; a
search that finds "Thailand" follows it. So does a time zone found by typing "thailand" and shown as
"Bangkok · Thailand · GMT+7", a state picked from Australia's list as "New South Wales", and a
currency picked as "AUD · Australian Dollar" rather than three letters typed (ADR 0023, note of
2026-12-01). Agreed with the owner on 2026-12-01.

**Source:** Nielsen, error prevention; recognition rather than recall.

### U28. Every object says what it is, and that decides its screens

**Rule:** every object a pack declares has a role: sold, scheduled, work, library, set-up or log
(scheduled added 2026-12-02: a class, an appointment, a shift or an event on its day, which gets a
week calendar and a roll). A thing a person holds (a membership, a pass) lives on the person, with
a queue for the ones in trouble. The role
decides the screens the object gets, and it never falls back to the generic table, record page and
form unless it is a set-up item.

**Why:** a generic default needs no decision, so nobody makes one. In December 2026, 23 of the first
gym's 47 admin tabs were generic lists, and the parts that earn money had no designed staff screen
at all (ADR 1080).

**Check:** the object has a `role`, and `cos ext check` fails it without one. A sold object has an
editor with a live preview. A work object has a queue. A library has search and filters. A log has
no tab and no create form.

**Example:** an event is `sold`, so it is made in the sell editor with its page previewed beside it.
A "New event" form of every field breaks it.

**Source:** ADR 1080.

### U29. One menu, two levels, that stays put

**Rule:** the staff app has one menu down the side, the same on every page. It has areas, and an
area has pages: two levels, never a third. Pressing an area opens its first page and shows its
pages in place; the arrow at its end shows them and goes nowhere. An area with one page has no
arrow. Tabs over a page are only views of the same thing. Where several lists are one thing to the
person using them, they are one page with a button for each view under its name, and its first view
may be all of them in one list. A role sees only what it uses, and an
area with nothing for it is left out.

**Why:** when the menu changes with where you are, finding a page means knowing where it is first.
A menu that stays put is learned once.

**Check:** no role has more than twelve areas, Settings among them, or an area more than six pages.
No area has the name of a page. A page's title is its name in the menu, and none of its tabs says
that name again. An added pack puts pages in the areas there are. A number beside an
area is the number of rows found there. On a phone up to five places are along the foot (U46), the
open area's pages are a row under the bar, and Menu, last along the foot, holds everything. A page
reached from another has a link back that names it.

**Example:** Members with Everyone, Enquiries, Levels, Plans and passes and Community, open under it
while you are on any of them. A menu that shows other areas once Shop is opened breaks it, and so
does a third level under Stock.

**A product with no side menu** ([ADR 2700](adr/2700-one-side-menu-behind-a-switch.md)) may have its
menu in slices, links across the top each with a sidebar of its own: what one person sees of a
slice's menu is five items or fewer, a product with one slice shows no links, and a pack's screen
names its slice (ADR 1080). A new screen has a place in both.

**Source:** the owner, 2026-12-26 (ADR 2700); before that, ADR 1080.

### U30. Act on an item where you are

**Rule:** an item in a list or on Today is handled at the depth its design chooses: in place on its
row, on a sheet, on an expanded sheet, or on its own page. Linking straight to the page is the rare
case.

**Why:** leaving Today to mark an order sent, then finding the way back, turns a two-second job into
a minute.

**Check:** each object's design names its depths. The common action on a work item is in place. A
sheet holds what that action needs and nothing more.

**Example:** an order to send with "Mark sent" on its row and a sheet for the courier and tracking
number. A row that only opens the order's page breaks it.

**Source:** ADR 1080; Material and Apple bottom sheets.

**Amended 2026-12-08 (the owner):** a row acts in place only when the row shows everything the
action will do. Otherwise the row has no button: pressing it opens the item, and the action is
there with what it depends on. On the Tradies work orders list a row carried "Text again" and
"Pass back", and the owner could not tell what had been texted or what would be sent: "I would
open their record - then it might show the message chain with a quick follow up prepared that I
can send in one press." "Send invoice" on a row that shows the invoice's number, amount and who it
goes to passes. "Text again" on a row that shows neither the last text nor the next one breaks it.

### U31. A tab exists because someone goes there to do something

**Rule:** a place's tab is a job someone comes to do. Records reached from somewhere else show on
their parent and on the person, never as a tab of their own.

**Why:** tabs such as Bookings, Tickets and Passes existed only because the table did. Nobody goes to
"all tickets"; they ask who is coming to an event, or what Jess has bought.

**Check:** no tab lists a log object. Each tab names something a person does there.

**Example:** an event's page with Who's coming, check-in and "Add a guest". A Tickets tab listing
every ticket for every event, with a New ticket form, breaks it.

**Source:** ADR 1080; U26 (the same rule for a record page's tabs).

### U32. Words live in files, and a product's terms are set once

**Rule:** every word a person reads comes from a message file, never from text written in a screen.
Each product has a glossary of its terms, and messages refer to it.

**Why:** with text spread through the code, nobody can see or change how the product speaks, and a
term the product changes ("member" or "client") has to be found in every screen. Translation needs
it too.

**Check:** no inline text in a screen, block, email or error (a lint fails it). A term the glossary
holds is never written out in a message.

**Example:** "Book {class}" in the bookings pack's messages, with "class" from the gym's glossary.
A button labelled "Book class" in a component breaks it.

**Source:** ADR 1080.

### U33. A screen is designed as a mockup before it is built

**Rule:** every pattern (U35) is built as real components with one worked screen using it, on
the demo gym, and the owner agrees it in a `kim review` of the running screen before other
screens use it (amended twice on 2026-12-02: first mockups per pattern, then the owner chose to
skip mockups and review built components). A screen that applies an agreed pattern goes straight
to build and his `kim review`. The build matches the mockup. The mockup chooses the patterns, and a generic screen
appears only where it chose one.

**Why:** the first gym's admin reached staging with screens whose design was whatever the generic
parts produced. Nobody chose them, and many "suck" (the owner, 2026-12-02). A mockup makes the
design a decision that is seen before code exists.

**Check:** the PR links the agreed mockup (an interview's, under `.kim/mockups/`). The built
screen matches it, or the PR says where it differs and the owner agreed. The owner passes the
built screen in a `kim review`.

**Amended 2026-12-03 (ADR 1120):** a mockup is for a hand-written block. A pattern is agreed
running, once. A binding to an agreed pattern (U37) is approved by the owner in the component
workbench, drawn from sample rows at its four widths, many in one sitting.

**Amended 2026-12-23 (owner, ADRs 1770 and 1830):** the design a screen is built from is the
mock-up the owner agreed, drawn from the shared parts, for a hand-written block and for a binding
alike; the component workbench is dropped. The view is written by hand from the shared parts, and
the PR links the agreed mock-up and shows the built screen beside it. A pattern is still agreed
running, once, and the owner still passes every built screen in a `kim review`. (From 2026-12-08
to 2026-12-23 the design was a FigCraft frame; FigCraft is retired.)

**Example:** "orders to send" drawn as a queue with each order's picture, buyer, what to pack and
"Mark sent", agreed, then built. A list that appears because the shipment object exists breaks it.

**Source:** ADR 1081.

### U34. A screen is cut for its job

**Rule:** every screen passes nine tests:
1. It shows things as people know them: pictures, names, prices, and dates and states in words,
   never ids or raw field values.
2. It answers the job's question (what's waiting, what's on, what sold) before any list. The
   answer is the page's own counts: the count beside the title and beside each group. It is not a
   sentence under the title that repeats them. (Changed 2026-12-09, the owner: the sentence is
   removed everywhere.)
3. It has one obvious main action, placed where the work is.
4. It shows only the fields this job needs, never one shown because the object happens to have it.
5. Its density suits the job: roomy for a front-desk tablet, compact for a back-office list.
6. Its empty state is written for this screen and offers the first step.
7. It reads well on a phone wherever staff use it on one.
8. One thing on the screen is clearly first, and colour marks only what needs attention: normal
   states are plain text. (Added 2026-12-02.)
9. Nothing on the screen is about how the system works: no time zones, ids, versions,
   "Extension", "Automations", "(edited)", or a setting that wants a URL. (Added 2026-12-02.)

**Why:** generic components used by default make the product look like enterprise software. The
aim is a well-tailored suit. The bar is Linear for the look and restraint, Stripe and Shopify for
the business screens, and Things for the day's work. The look of the booking systems gyms use today is the one to avoid.

**Check:** a review names each test a screen fails ("fails U34.4: shows Created and Updated").
A binding (U37) is held to the same nine: `cos ext check` enforces tests 1, 2, 3, 4, 6, 8 and 9 and
prints the table for the PR (added 2026-12-03).

**Example:** the shop's "orders to send": a count and the oldest wait, then each order as a
picture, the buyer, what to pack and "Mark sent". The same work as a table of ID, Order, Status,
Carrier, Tracking, Created and Updated breaks tests 1, 2, 3 and 4.

**Source:** ADR 1081; the owner's interview of 2026-12-02.

### U35. A screen is built from a named pattern

**Rule:** a screen is one of a short list of named patterns, or a new pattern the owner agreed:
- **queue:** work waiting, oldest or most urgent first, a count, the action on the row, a sheet
  for detail;
- **catalogue:** things sold, as pictures with price and state;
- **library:** things kept and picked from, searchable, grouped, with a line each;
- **calendar with its roll:** scheduled things by week, and who is coming with check-in;
- **sell editor:** making a sold thing, with a live preview of what the customer sees;
- **record page:** one thing, with a header of who or what and its state;
- **set-up page:** a slice's settings, written as sentences (U36);
- **board:** work that moves through stages, as columns of cards, moved by dragging (added
  2026-12-03).

Each pattern is one shared component. Its slots are listed in
[screen-patterns.md](screen-patterns.md) (added 2026-12-03).

**Why:** "patterns are chosen" needs something to choose from. The second review counted five
different list rows already; restraint comes from a few patterns used everywhere.

**Check:** the PR names the pattern. A screen that uses none says so, and the owner agreed it.
A pattern, slot or option that is not in `screen-patterns.md` fails `pnpm lint`.

**Source:** ADR 1081, amended 2026-12-02; ADR 1120.

### U36. A setting reads as a sentence with its unit

**Rule:** a set-up page states each setting as a sentence with its value and unit ("Members can
cancel free up to [1 hour] before"), grouped by what it governs, with rare ones under "More".
Dates and countries are picked, never typed (U27).

**Why:** settings pages showed seven stacked boxes in minutes, a two-letter country code and a date
typed as YYYY-MM-DD, under good help text.

**Check:** no setting shows a bare number of minutes or a typed code; each sits in a sentence.

**Example:** "Booking opens [7 days] before a class." A box labelled "Booking opens (minutes
before)" holding 10080 breaks it.

**Source:** ADR 1081, amended 2026-12-02.

### U37. A screen from a pattern is a binding, and a binding decides everything it shows

**Rule:** a screen that fits a named pattern (U35) is declared by its pack as a binding: for each
slot of the pattern, what fills it. Every slot is filled by name. Nothing is taken from the
object's list of fields, and a binding cannot set a layout, a column, a colour or a formula. A
screen that fits no pattern is a hand-written block, never a pattern with one more option.

**Why:** a hand-written block for every screen of every domain costs several hundred lines and a
full design review each, so most objects got the generic screen instead. A binding costs a
declaration. It stays tailored only while each slot is a decision somebody made: a default from
the fields is the generic screen again.

**Check:** the object's binding fills every required slot and passes `cos ext check`, which prints
its table of the nine tests (U34). The owner agreed its mock-up (U33, amended
2026-12-23). A slot or option is added to a pattern
only by a dated line in `screen-patterns.md` the owner agreed.

**Example:** faults to fix as a queue binding: the item's name and photo, what is wrong, how bad,
where and who reported it, around its "I'm on it" in place and the sheet that asks what fixed it. A binding
that lists ten of the fault's fields as columns cannot be written; a pattern given a `columns`
option to allow it breaks this rule.

**Source:** ADR 1120; Shopify Polaris's resource index and detail patterns.

### U38. A label is understood by itself

**Rule:** a label read alone says what it names. A step or a state names its thing ("Access") or
says what happened to what ("Order received"). It is never a bare verb form that leaves out who
did it or what it was done to, and labels that sit together are the same kind of word.

**Why:** a work order's progress read "Taken, Access, First visit, Approval, Work, Report,
Invoice". "Taken" could mean the office received the order, a technician picked the job up, or
something was taken away, and it was the one verb in a row of things (the owner, 2026-12-08). The
person who wrote it knew which was meant, so nobody checked that a reader would.

**Check:** read each label with the rest of the screen covered. If "by whom?", "of what?" or
"which one?" can be asked of it and it does not answer, it breaks this rule. In a row of steps,
tabs or states, every label is the same kind of word: all things, or all things done. A label that
is not one of the product's terms (U6, U32) is plain words for what it means. Labels are checked
where they live, in the message files (U32): each carries a note of where it shows and what sits
beside it, a lint and a reviewer read it with only that note, and a design's text is named by its
message key so it is checked before the screen is built (agreed 2026-12-08).

**Example:** "Order received" as the first step of a work order. "Taken", "Done", "Sent" or "Open"
alone on a step breaks it when nothing beside it says what was taken, done, sent or is open.

**Source:** the owner's review of the work order's design, 2026-12-08; Nielsen, match between
system and the real world.

### U39. Name a thing by the name people already use

**Rule:** where the business or its trade has a usual term ("clear pricing", "lock-in contract",
"work order"), use it. Don't re-describe it as a phrase about the reader, and don't cut the word
that carries the meaning to make a line shorter. This holds for every word a person reads: a
screen, a message, a website.

**Why:** a reason to switch was written as "No contract, and a price you can see". The owner
(2026-12-08): "This is common AI phrasing. It feels weird. I would have said: no lock-in contract
and clear pricing." The line swapped two terms the trade already has for a phrase the reader must
translate back, and dropped "lock-in", the word the claim was about. Both came from writing for
rhythm instead of naming the thing.

**Check:** would the reader say this phrase out loud to a colleague? If they would use a plainer,
standard term, use that. Read each claim without its rhythm: every word in it is needed for it to
be true, and no word it needs is missing.

**Example:** "No lock-in contract and clear pricing" passes. "No contract, and a price you can
see" breaks it twice; so does "software that works the way you do".

**Source:** the owner's review of the Tradies landing page's reasons, 2026-12-08; U6.

### U40. Say what it does, not how or when it was built

**Rule:** words a customer reads say what the product does for them. They do not mention
versions, phases or a roadmap ("the first version", "phase two", "coming soon"), the architecture
or what it is built on, or how the work was done. This holds on a site, in a screen and in a
message.

**Why:** the Tradies landing page said "A mobile app for crews is part of the first version". The
owner (2026-12-08): "don't mention versions, architecture, etc." A version is the maker's way of
seeing the product. The reader only wants to know whether there is a mobile app for crews.

**Check:** search the words for version, phase, release, roadmap, first, soon, built on, powered
by, under the hood, and the names of the platform's own parts. Each either goes, or is rewritten
as what the reader gets. Whether something can be used today is a fact the reader needs: say it
once, plainly, where they decide ("Join the waitlist"), not as a label on each feature.

**Example:** "A mobile app for crews" passes. "A mobile app for crews is part of the first
version", "Also in the first version" and "Built on Composable OS" break it.

**Source:** the owner's review of the Tradies landing page, 2026-12-08; U14.

### U41. Words read as a person wrote them

**Rule:** every word a person reads (a screen, a message, an email, a site, a document for a
customer) passes the `avoid-ai-writing` skill
([`.claude/skills/avoid-ai-writing`](../.claude/skills/avoid-ai-writing/SKILL.md)): its word
lists, its pattern catalogue and its severity tiers. Its P0 and P1 findings are fixed before the
words are shown to the owner; P2 before they ship. A heading, caption or description is also a
sentence a person would say, with a verb: not a clipped phrase joined by a comma, and not a
description of how the screen is laid out.

**Why:** the owner found the same fault three times in one day (2026-12-08): "No contract, and a
price you can see" (U39), "A mobile app for crews is part of the first version" (U40), and "Every
part, with a column for each place" ("that stupid AI wording"). Each was plausible to the agent
that wrote it. A catalogue of the patterns, with a detector, catches what a single rule misses.

**Check:** run the skill in detect mode over the words (for a file,
`node .claude/skills/avoid-ai-writing/scripts/detect.js --file <file> --context <general|technical|marketing|personal>
--source-mode <plain|rendered-markdown>`), read each hit against its pass conditions, and fix the
real ones. Then say each heading and caption aloud: a phrase shaped "X, with Y", "X, by Y" or
"X, Y first" fails. The skill's own limits hold: its hits are things to check, not proof, and a
quotation, a name or a term of the trade is left alone. Labels are checked where they live, in the
message files (U38).

**Example:** "See how many of each part are in the warehouse and in each van" passes. "Every part,
with a column for each place" breaks it, as does a list of three adjectives where one fact would
do.

**Source:** the owner, 2026-12-08; conorbronsdon/avoid-ai-writing (MIT), vendored (UPSTREAMS.md).

### U42. Leave out what the reader already expects

**Rule:** a page or a screen does not state what every product of its kind does. It says what is
different, what the reader has to decide and what they cannot work out for themselves.

**Why:** the owner read "Every office screen works on a phone" on the Tradies landing page
(2026-12-08): "This is expected - it doesn't need to be said." A line like that spends the reader's
attention and makes the product sound unsure of itself.

**Check:** for each heading, line and caption, ask whether a competitor's page could carry it
unchanged and whether a reader would be surprised to learn the opposite. If both are yes, it goes.

**Example:** "Route planning for the whole team is included" passes, since competitors charge extra
for it. "Works on a phone", "Easy to use" and "Your data is saved" break it.

**Source:** the owner, 2026-12-08.

### U43. A site looks like the trade it serves

**Rule:** a product's site takes its photography, type and colour from the world of the people it
sells to. For Tradies that is hi-vis workwear, vans and tools, heavy condensed capitals, and the
product's yellow on black.

**Why:** the owner saw a black page with product pictures in boxes and said "The website has no
character either" (2026-12-08), beside a workwear advert a tradie would recognise as theirs. A page
that could belong to any software company tells the visitor it was not made for them.

**Check:** cover the logo and the words. If the page could be selling payroll or a developer tool,
it fails. Photographs show the trade's people at work, and a stand-in photograph is marked in the
source to be replaced with the customer's own.

**Example:** a plumber in a hi-vis shirt beside a van, with the heading in heavy capitals, passes.
A dark gradient with a glowing grid behind a screenshot breaks it.

**Source:** the owner, 2026-12-08.

### U44. A site shows the product as composed shots, not screenshots

**Rule:** a picture of the product on a site is one part of a real screen, enlarged until it reads
at a glance, set in a device or on a photograph. A whole screen pasted into a box is not used.

**Why:** the owner on the Tradies landing page (2026-12-08): "The screenshots on the website look
terrible. It looks like a default shadcn app... It's not how landing pages present these things."
A whole screen shrunk to fit a column cannot be read, so it shows only that the product is a web
app.

**Check:** each product picture makes one point, and its text is readable at the size it is shown
on a phone. A phone screen sits in a phone. What the picture shows is a real screen of the product.

**Example:** the crew's map with the van on its route, inside a phone, passes. So does one stock
row with the van that is below its minimum. The whole Stock screen at a third of its size breaks
it.

**Source:** the owner, 2026-12-08.

### U45. A toast never covers a button or the row it reports on

**Rule:** a toast sits clear of the bottom bar, the screen's main button and the row it is about.

**Why:** in the Tradies phone designs a toast confirming a change covered the last row of the list
and, on a tall screen, the main button (2026-12-08). The person could not see the result or press
the next thing until it went away.

**Check:** each screen that shows a toast is drawn on the shortest and the tallest phone. Nothing a
person can press is under the toast, and the row it names is visible.

**Example:** "Transfer sent" above the tab bar, with the transfer's row in view, passes. The same
toast over the "Receive" button breaks it.

**Source:** the owner, 2026-12-08.

### U46. A tab bar is drawn at the narrowest phone, with every label in full

**Rule:** a phone's tab bar has at most five tabs, each label is one or two short words, and no
label is cut off at the narrowest phone the product supports.

**Why:** the storeperson's four tabs in the Tradies app did not fit the tab bar (2026-12-08). A tab
whose label is cut off is a tab nobody can name.

**Check:** the tab bar is drawn at 320 wide with the longest set of tabs any role has, in each
language the product ships in.

**Example:** "Today", "Jobs", "Stock", "Me" passes. "Deliveries to receive" as a tab label breaks
it.

**Source:** the owner, 2026-12-08; Apple and Material tab bar guidance.

### U47. A pane that can be empty is drawn empty

**Rule:** a layout with a pane that depends on a list or a selection is designed for an empty list
and for nothing selected.

**Why:** the list beside the open item in the Tradies designs had no look for nothing open
(2026-12-08), so the first thing a person would see on that screen was never designed.

**Check:** the mock-ups of each such layout show both, and the empty pane says what goes
there only where the person would not know (U10).

**Example:** the visits to arrange list with no visit open, showing the list at full width, passes.
A flow whose every frame has an item open breaks it.

**Source:** the owner, 2026-12-08.

### U48. A row is drawn with its longest real value

**Rule:** a row's design says which field shortens first when the row runs out of room. The field
that names the row never shortens.

**Why:** a long address pushed the tenant's name off a work order row in the Tradies designs
(2026-12-08). Sample data with short values hides this until real data arrives.

**Check:** each row is drawn once with the longest value each field really takes (a full street
address, a double-barrelled name, a seven-figure amount) at the narrowest width. The naming field
shows in full.

**Example:** "Grace Papadopoulos-Henderson" in full with the address ending in "…" passes. The
address in full with "Grace Pap…" breaks it.

**Source:** the owner, 2026-12-08.

### U49. One fact gets one mark on a screen

**Rule:** a fact that needs attention is marked once on a screen: in one place, in one colour.

**Why:** in the Tradies designs a late visit and a part below its minimum each showed in two or
three reds on the same screen (2026-12-08): a red number, a red badge and a red line. Three marks
read as three problems.

**Check:** for each warning on a frame, count its marks. More than one fails, and so do two shades
of the same warning colour.

**Example:** a stock count below its minimum shown as a red number passes. The red number beside a
red "Low" badge in a row with a red edge breaks it.

**Source:** the owner, 2026-12-08.

### U50. Cards in a row are one height, and their parts line up across the row

**Rule:** every card in a row takes the tallest card's height. The label, the number and the note
each start at the same height in every card.

**Why:** the six count cards above the Tradies work orders list were three different heights, and
their numbers sat at two heights, because some labels wrapped to two lines (2026-12-09). Each card
took its own content's height, and the row did not stretch them. The eye reads a ragged row as a
fault before it reads a number.

**Check:** in each row of cards, measure every card's height and where each part starts. Any
difference fails. A label fits on one line at the narrowest desktop width, or every label in the
row keeps room for the same number of lines.

The cells of a grid (a week of shifts, one row per person) follow the same rule whatever each
cell holds: a shift, a day away and a day with nothing are one part in three states, all one
height. The roster drew "At TAFE" as a one-line part beside two-line shifts (2026-12-09). Compare the
cells of a grid row by height whatever part each is.

A chart's legend is not a grid: its keys (`LegendKey`) each hold the mark of their own series, a
bar's swatch beside a dashed line, and the marks are not cards. A row of legend keys is left
out, and nothing else (2026-12-09).

**Example:** "Awaiting tenant" and "Order received" on one line each, their counts on one line
across the row, passes. "Waiting on the tenant" on two lines beside "Order received" on one, with
the count below each, breaks it.

**Source:** the owner, 2026-12-09.

### U51. A count is the number of rows under it

**Rule:** a count beside a heading, a tab or a group is the number of rows that heading holds, on
every screen and at every width. A screen drawn after an action shows the count after it.

**Why:** a badge that says 2 above three rows makes the reader count the rows and then doubt both.

**Check:** count the rows under each heading with a count. A list that runs past the picture is the
one exception.

**Example:** "Waiting on the tenant 3" above three work orders passes. The same heading still
saying 2 after a third tenant is texted breaks it.

**Source:** the review by eye of 2026-12-09.


### U52. A page has one title

**Rule:** a page shows its title once. A screen drawn from its design brings its own header (its
title and its actions, as the exercise bank's "Add exercise"), and the page around it then draws
none; a screen with no header of its own keeps the page's.

**Why:** two "Exercise bank" titles one under the other read as a fault, and push the list down a
phone's height.

**Check:** `apps/app/e2e/screen-pages.spec.ts` opens every pack screen a person may open, at a
desk's width and a phone's, and finds one visible `h1`. The build names the screens whose view
holds a `PageHeader` (`screens-plugin.ts`); the page also looks at what the screen shows.

**Example:** the exercise bank with its own header and no page title passes; so does a program open
in the builder, whose header (BuilderView's) names the program, with no "Program builder" above it.

**Source:** the owner's phone, the live gym app, 2026-12-11.

### U53. A screen drawn only for a desk still fits a phone

**Rule:** where a screen has no phone frame, on a phone its row of controls (a search and its
filters) wraps, each control filling the width, and nothing runs off the side. A row in a list is
one block of text on a phone (its name, then its other lines under it) and lines up in columns on a
desk: a part that a row is drawn from has its phone design beside it (`ProgramLine / phone`), and
the two are one part.

**Why:** the exercise bank's filters ran past the phone's edge, and each row's columns sat where the
name happened to end, so the level and the count of programs were off the screen.

**Check:** `apps/app/e2e/screen-pages.spec.ts`: at 390 px the bank's controls are inside the page,
the page does not scroll sideways, and each row's lines start at one place; at 1280 px each row's
second column starts at the same place.

**Example:** the bank at 390 px with the search and three filters stacked full width passes. The
same filters in one row, the last two past the edge, break it.

**Source:** the owner's phone, the live gym app, 2026-12-11. The cause of the rows on a desk was
the staff app's stylesheet: its `@source` for the packs' blocks named a folder by a glob, which
Tailwind reads as no file, so no class a block alone used was in the app.

### U54. A page opens finished, or as a skeleton in its own shape

**Rule:** a page opens with its data in it, or shows a skeleton with the shape of what is coming
(`PageSkeleton`, on the web and on a phone), in the same place and at the same width. It never shows
waiting words ("Loading…", "Please wait"), an empty area, or a body that moves when the data comes.
A button that fetches more keeps its own words while it does.
Words for what a person's own press is doing ("Saving…", "Opening the payment page…") stay.

**Why:** a word on an empty page says nothing about what is coming, and the page then jumps into
place around it. A skeleton shows what will be where.

**Check:** `pnpm lint` refuses waiting words, and any words in an element always marked `aria-busy`
or, on a phone, drawn as a progress bar, and "Checking…" and its like drawn while a read is pending
(`scripts/rules/waiting.mjs`). A website's block uses
`ui-page-skeleton`, a phone's `native-base/page-skeleton.tsx`; a button that fetches more is `LoadMore`. One of the app's own pages
names its shape and what it reads as it opens on its route (`skeleton`, `opensWith`;
`apps/app/src/lib/page-reads.ts`), and `pnpm lint` refuses one that doesn't (`scripts/rules/pages.mjs`).
A pack's screen names its shape (`screens.<key>.skeleton`): the extension check and the app's build
refuse one without it. `apps/app/e2e/pages-open.spec.ts` opens every page in the menu on a slowed
host: it fails on waiting words, an empty page, a body that jumps, or a page that still waits after
a hover has fetched it.

**Example:** Pipelines opening as columns of grey cards that fill in passes. A page with only
"Loading…" on it breaks this.

**Source:** the owner, using the staging gym, 2026-12-27.
[ADR 2900](adr/2900-a-page-opens-finished-or-as-its-skeleton.md).
