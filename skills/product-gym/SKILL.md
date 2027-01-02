---
name: product-gym
description: What the Gym product is - who it is for, its 19 packs, the gym's words, the side menu, the owner's slices and places and the coach's menu, the decisions behind them, the known gaps and where its files live. Read before any work that touches the Gym product (products/gym/, its packs, menu, words, setup, demo or scenarios), or a client that runs it.
---

# The Gym product

Describes extension contract version 1.

## Who it is for

An independent gym or studio that runs classes and one to ones, has coaches on a roster, sells
memberships, passes, programs, courses, event tickets and a small shop, and has a website. The
owner runs it from the admin, coaches from their own cut-down menu, and members book and train in
the member app. It is not for big chains or multi-site franchises.

The Gym is one definition, `products/gym/product.ts`, built once; every gym runs it (see
[Product](../../CONTEXT.md) in `CONTEXT.md`).

## Packs

The 19 packs in `product.ts`. Each is **general** (a business of another kind would install it
unchanged) or **domain** (serves one kind of business); see
[General pack and domain pack](../../CONTEXT.md).

| Pack | Tier | What it gives a gym |
| --- | --- | --- |
| `bookings` | general | The timetable of classes from weekly series, rooms, coaches, and members' bookings |
| `community` | general | What members and the gym post to each other: posts, comments, likes, groups and their chats, with what was reported to check (stages 149 and 159), and challenges (stage 184). Members' posts and chats are off until the gym turns them on |
| `content` | general | Blog posts and categories for the website |
| `courses` | general | Video courses sold singly or in bundles, watched lesson by lesson |
| `dailychecks` | general | Opening, closing and cleaning checklists, ticked off each day |
| `equipment` | general | A register of the gym's equipment, the faults reported on it, and its services and inspections on fixed dates (service plans and maintenance, 0.3.0) |
| `feedback` | general | Review comments on the running app, for building it: on local development and staging only, never used by a live gym (stage 105) |
| `forms` | general | Enquiry, sign-up and feedback forms and their answers |
| `knowledge` | general | Staff procedures read and confirmed, and help pages for members |
| `levels` | general | Belts, swim levels, beginner to advanced, or one skill such as an induction: what each takes, who is at which, who is ready to move up, and grading days with certificates (stages 147 and 175) |
| `memberships` | general | Membership plans, each with one or more prices (weekly to yearly, or once upfront), and class passes bought once |
| `offers` | general | Money off or something free, for new people, students, families or anyone, by itself or with a code |
| `pipelines` | general | Boards of enquiries and members to win back: a card per person, the sources people arrive from, and follow-ups on each step |
| `programs` | domain | The exercise bank, programs and logged training |
| `rostering` | general | Who works when: duties, shifts, offers, time off |
| `shop` | general | Things sold online, in the app or at the desk, how many are left, gear and lockers to hire, and shipments to send |
| `signage` | general | The screens on the gym's walls (its TV) |
| `stockkeeping` | general | Counts at each location, for a gym with more than one. Its own screens are a trades business's, so a gym's menu leaves them out (stage 185) |
| `ticketing` | general | Events, ticket types and tickets, booked by name, with check-in at the door |

## Words

The gym's word next to the platform's. Each row links to its `CONTEXT.md` entry, which is the
definition; nothing is redefined here.

| Gym says | Platform says | Entry |
| --- | --- | --- |
| member | a person with a membership or pass | [Membership](../../CONTEXT.md), [Pass](../../CONTEXT.md) |
| coach | the `staffmember` pack role | [Coach](../../CONTEXT.md), [Staff member](../../CONTEXT.md) |
| timetable | classes made by series | [Class](../../CONTEXT.md), [Series](../../CONTEXT.md) |
| weekly classes | series | [Series](../../CONTEXT.md) |
| pass | pass (of a pass type) | [Pass](../../CONTEXT.md) |
| gym credit | credit (`{Term:business} credit`) | [Credit](../../CONTEXT.md) |
| gift card | gift card | [Gift card](../../CONTEXT.md) |
| freeze | pause | [Pause](../../CONTEXT.md) |
| cancelled by the gym | a class cancelled by staff with a reason | [Cancelled by the gym](../../CONTEXT.md) |

The gym's `glossary` in `product.ts` gives its words for the platform's terms
([Term and glossary](../../CONTEXT.md), ADR 1400): `customer` is "member", `staffmember` is
"coach" and `business` is "gym". A pack label or message that refers to a term
(`{term:customers}`) reads in these words in every gym; `class`, `session` and `pass` keep the
platform's words. No shipped pack refers to a term yet (stage 78 step 10), so the packs still
spell the gym's words out. The menu labels are the gym's words too, written out (for example
"Timetable", "Weekly classes", "Everyone").

`words` in `product.ts` holds the gym's words for what a pack names neutrally, by
`<pack>.<key>`: for Pipelines, the offers question ("Want free trials and offers by text?"), the
line about terms and the hint for an ending's name. A pack's screen is given its own.

A no to offers on any of the gym's forms counts at once for the member it names, signed in or not;
a yes from somebody on file who did not sign in stays on the submission for staff to ask about
(ADR 1370, amended 2026-12-24).

## Screens

Every gym has the one side menu (ADR 2700) the owner agreed on 2026-12-26: `products/gym/side-menu.ts` has its areas and
pages for the owner, the front desk (the `member` role), a manager and a coach. It opens the same pages by the
same addresses. A screen or list added to a place goes on a page there too; the product check says
when it is missing. A coach's Clients is listed for when a coach may write a client; today it may
not, so it is not shown.

Its areas for the owner: Today, Inbox, Classes, Members, Programs, Shop, then Money, Team, Equipment,
Marketing and Reports, with Settings at the foot. Events is a page of Classes and Courses a page of
Programs. `add` in the same file is what each role's Add lists, `bar` the four or five along the
foot of a phone, and `words` the old names a page is found by. A page's title is its name here, not
its list's ("Suppliers" over the organisations), and its first tab is named for what it shows
("Calendar" on Timetable, "All" on Everyone). The gym's rules for it are U25 and U29.
Overdue, Inbox, Website, Everyone, Equipment, Exercises, Rooms and One to ones are pages with views
(ADR 2700, point 14): one name, and a button for each view under it. Website opens on its posts,
forms and help pages in one list. Inbox opens on messages, texts, form answers and reported posts
together, and Overdue on everyone who owes, with bookings not paid for, oldest first. Overdue also
holds the memberships to sort. A page's `holds` says what its views are. Community opens on Your
posts, where staff write to the member app's Home (stage 156), then Posts, Groups and Settings.

Its pages open what the product's places hold. The places are filed in slices (stage 86, ADR 1080),
which group Settings and which staff do not see as a menu. The owner's places (the `admin` menu;
`member` and `viewer` have the same, cut down by what they may open):

- **Today** (the landing place, with the count of what waits for review):
  today's page with its checklists, tasks, approvals ("Waiting for you") and the desk.
- **Classes**: Timetable (the Bookings pack's staff week, `bookings/timetable`; a class opens a
  small card with its coach and bookings, and "Open class" its class list in a panel beside the
  week; Book someone in; for staff, never a coach, a Calendar and Classes switch: Classes lists
  each stream with the classes in it, a class is added inside its stream in a panel beside the
  page, and a class in a stream has its colour on the week; a class's panel changes its times,
  location and capacity from a date and ends it; their week is on an hour scale, where a class is
  dragged to another day or time or made longer, this week or every week, the gym is closed for
  a day or more and opened again, one location is shown alone, and a phone has a strip of the
  week's days over one day's hours; a change that touches booked classes says how many bookings
  move or are cancelled first), One to ones (a coach's own day, `bookings/oneToOnes`: mark one done
  or a no-show, then book the same client's next or keep them the same time every week, and see who is due
  a review), Rooms (`bookings/roomDay`, stage 158: a day of the
  rooms side by side, book someone in, move, cancel, mark paid, keep a time for something else; the
  desk's, not a coach's), Bookings, Room bookings (with what is still to pay), One to ones (everyone's, with what is
  still to pay at the desk), Weekly
  classes ("New weekly class" takes a row for each time, each with its own days), Equipment (the
  register and faults); Class settings (Settings → Your business → Classes): the gym's usual rules as
  sentences in the order Booking, Cancelling, Waitlist, On the day, with what a member sees beside
  them. Booking opens a number of days before, at the class's time or a time of day; a plan, a pass
  type or people paying per class may have their own days; limits (at once, in a day, at the same
  time, in a row) are off until set. A new gym starts with two classes at the same time not allowed
  (`products/gym/setup.ts`); one running before stage 153 keeps them allowed. **Waitlist** (stage 165,
  ADRs 2250 to 2253): a free place goes to the next person (the start), is offered to the next person,
  or goes to the first to say yes; time to say yes (1 hour), quiet hours (9 pm to 7 am), when it stops
  (2 hours before), the most waiting (a new gym: 10) and extra time to cancel a late place for free (a new
  gym: 30 minutes). Staff offer a place or move someone to the front from a class's list. Say "2nd in
  line", "a place came free", "went to someone else"; a bell is "Tell me if a place opens". A class type's page
  shows only the rules that differ. Staff are told what a booking passes and may book anyway.
  A member may have a class every week and change a booking to another time (stage 166): both are
  switches in the Booking section, on to begin with, with the places weekly bookings may take. The
  desk sees and sets them under "Every week" on a class and on a person.
  **One to ones** (`bookings/oneToOneSetup`, stage 152) is a page of the same settings and sets each one up beside a
  member's phone: lengths and prices, who gives it, cancelling, what pays. A service is no longer a
  list there; its photo is on its own page, linked from the screen. A gym already running keeps its
  services for the desk until it opens one. Since stage 174 it also says, as sentences, up to three cancel
  steps, when moving stops being free, a free one when the gym cancels late, for two, weekly times, a
  regular review and by video.
  **Rooms** (`bookings/roomSetup`, stage 158, ADRs 2180 to 2183) is the next page there: each room opened
  for members to book, whole or by the place, its hours, lengths, prices (members, others, an extra
  person, chosen days and times), limits, when it is free to change, ages and the plans that include it,
  beside a member's phone. Off for every room until the gym opens it. A pass type can include rooms.
  A paid or included room booking opens the door for the person it is for, and nobody extra.
- **Programs**: Programs (the Programs pack's builder, `programs/builder`: the list, and a
  program opens in it to be edited where it stands; there is no generic list of programs), the
  Plan (`programs/plan`, stage 100: the classes' programs along the weeks, with "Next program" where
  a class's last one ends), the Library (`programs/library`, stage 100: blocks and sessions saved
  to add to any program from the builder's Add box; a block is made there), the
  exercise bank, Clients (`programs/clients`, stage 101: the people a coach writes programs for,
  each with training days, the program now and the next one; it replaces "who has what"), Online
  (`programs/online`, stage 101: the online programs, when each person starts and who is on which
  week, each one's sales page with "Sold on its own" and its price, and the members' reviews
  shown or hidden there), and Progressions (their list until the library screen is drawn;
  each person's levels and level changes are left out of the menu, and so are the gym's phases and
  saved warm-ups, kept in the class program builder). Program settings holds what members may record themselves (stage 143). **Weekly updates**
  (`programs/updates`, stage 176) is a coach's page: answers to read and reply to beside last time's, who has missed
  several, who is still to send one, and what each client is asked. It is off until the gym turns it on in Program
  settings, and Today shows who has missed several and how many there are to read. The builder is "the sheet" (the owner,
  2026-12-12): a block is a letter in the margin with a line down it, an exercise a flat row whose
  sets are a grid of cells typed into, a progression a ladder of levels each with its own sets, a
  week's sessions tabs (a class's by day, one person's numbered). One person's program shows where
  they stand on each exercise beside it. "New program" opens its own page, for a class or for one
  person. A ladder's rungs are **levels**, never steps. Decided and built 2026-12-13 (stage 93 steps 20
  and 21, ADRs 1290 and 1300, PR #912): a class program's sessions are numbered with no weekday
  and it starts on a Monday (the demo's sessions are Push and pull, Legs, Skills), and its
  builder is Hevy-like cards: the gym's phases as labels on a strip of weeks, looped
  repeats, block kinds, no weights, saving as you go with Publish. Mockups:
  `.kim/mockups/class-builder-*.html`.
- **Members**: Members (everyone, levels (`levels/people`: who is at each level of a set and who is ready; a
  class's own are the "Levels" tab beside its list, and a person's are on their page), pipelines, campaigns, memberships to sort, memberships, passes), Inbox and Community; Member
  settings. **Community** (stage 149, ADR 2090; mock-ups `.kim/mockups/gym/community/`) holds To
  check (what members reported, for admins and whoever they give `community:check` to, and photos
  someone in them wants down, for whoever holds `photos:check` too; it also shows on Today while
  something waits), Challenges, Posts, Groups, Chats and Settings. Members' posts ship off, and
  its settings say to have a lawyer look first: the age people join in from, and who answers for
  what members post. They also hold the host's switch for children sharing photos, off. The gym posts
  from **Your posts** (now or at a time, pinned until a day). The
  member app's Home is the pack's `community-native-feed` (stage 156, ADRs 2160 to 2162; mock-ups
  `.kim/mockups/gym/home-feed/`): the Content pack's News, the gym's posts and members' in one list,
  under the next booking. **What others see**, in Account, has a member's three switches, all off to
  start; a class shows **who's going**, only of those who turned on class lists, unless the gym hides
  it in Class settings. **Chats** (stage 159, ADRs 2190 to 2194; mock-ups
  `.kim/mockups/gym/chats/`): a group's chat, which the gym turns on group by group once "Chat in
  groups" is on (it ships off, for a lawyer to look at the age people chat from). A children's
  class's chat holds parents and coaches, and no child is ever in a group: staff who look for a child
  to add are offered the parents. Members open Chats from Home; there they also message the gym
  (staff answer in Inbox, under the person's conversations) and their coach, in private, while that
  coach looks after them. An admin opens a private chat only for a reason both people read. Message
  the gym and private chats have their switches in Settings, Inbox. **Challenges** (stage 184, ADRs 2440 to 2443; mock-ups
  `.kim/mockups/gym/challenges/`) are on whether or not members' posts are: "20 classes in 8 weeks",
  one card on Home, one press to join, a count nobody keeps by hand and a board of those who said yes.
  Never body weight or body fat, never anyone under 18 on a board, and no message that someone is
  behind. Staff press Give for a prize. The Inbox has three tabs: Conversations, **Texts** (everyone the gym has texts with;
  a person opens their whole text history as a chat, with the shared message writer under it) and
  **Saved messages** (the texts the gym keeps to use again). Texts are read and sent by admins
  and members; a coach may read the texts of the people they look after and sends none (the
  owner, 2026-12-22; no coach screen shows them yet) (stage 98, ADR 1320; mock-ups
  `.kim/mockups/messages/`).
- **Events**: events and their tickets; Event settings.
- **Shop**: Sell (the desk's basket), Gear and hire (what's out, what to hand out), what to send, items,
  Count, stock, suppliers. Hire and lockers are set up in Settings, Shop.
- **Online**: Courses (courses, bundles, students).
- **Team**: Team home, roster, time off, pay, procedures, patterns, qualifications, certificates, checklists,
  read status, check history.
- **Website**: Website (posts, help pages, forms and their answers) and Screens (the TVs on the
  wall).
- **Across the business**: People (duplicates, recent activity), Payments (orders, recurring
  payments and "Owes money"; "Credit and gift cards" on Orders says what the gym owes and lists the gift cards),
  Reports (dashboards), Settings.

A slice where something on Today needs attention (a `today.get` item of one of its packs) has a
dot. At laptop widths the links that do not fit go under "More"; on a phone they are a row under
the bar that scrolls sideways. Why the slices are these, and what the design draws that is not
built (a slice's Home, the Door), is in `docs/design/decisions.md` (2026-12-11).

The coach's menu (`staffmember`): Today, then **Classes** (Timetable, My page), **Programs**, **Members**
(Everyone, and Community's Chats: every group's, and their own private ones)
and **Team** (**My shifts**: their shifts, shifts on offer, time off, certificates, calendar; **To read**:
procedures they must read). My shifts and To read are in no owner's menu.

**Coaches, certificates and managers** (stage 186, ADRs 2460 to 2462). Each coach has a page members
open from a class, a one to one or the list of coaches; the coach writes the words on **My page** (Classes)
and they show straight away unless Class settings, Coach pages says they are checked first. **Team,
Certificates** lists who is missing one, whose runs out soon and which classes need a stand-in; "What you
ask for" holds the gym's list (it starts with First aid and CPR, needed by nobody), what a missing one does
(warn to start, or can't) and the reminders (60 and 14 days). A coach adds their own on **My
certificates** (Team), and it counts once somebody else has checked it. Members read a certificate's name and
never its dates, number or file. Users and roles says Owner, Manager, Front desk and Coach, each with a
line, and **Works at** once there are two locations: it limits what somebody changes, not what they see.

**Ages** (stage 144): a class type, a service, a plan and a pass type can be for some ages, and
Settings, People, **Ages and families** says how old someone must be to join and under what age a
parent or guardian signs first. A member's page shows their date of birth and age; lists show the
age only. The desk is warned in orange and has "Book anyway". A gym with no ages set is never asked
for anyone's date. The demo gym has Junior Movers (6 to 12), Barbell Basics (16 and over), a Kids
plan and two families (`demo/family.ts` and `demo/ages.ts`).

**An adult with a child** (stage 167, ADRs 2270 to 2272): under an age the gym picks, an adult must be
with a child who books. Ages and families holds the age (none to begin with), how many children one
adult brings (2) and whether the adult just stays or needs a place too; a class type and a room can
have their own. Whoever books is asked who is staying: Me, the other parent, or someone else by name.
Staff read "Leo, with Priya" on the class list and can book anyway. A class type's Details also hold
the gym's own words to tick before booking (Toilet trained) and what it says to people who want to
watch. Not under 13, an adult at 13 to 15 and a signature at 16 and 17 are three settings: the ages the
class is for, the adult's age and the signing age. In the demo gym Junior Movers wants an adult with
under 8s, and Priya stays with Ava.

**Parents and children** (stage 163, ADRs 2230 to 2234): a parent adds a child, buys plans and
passes for them, books, pauses and cancels, all from their own account. Every booking, plan and pass
screen asks "Who is it for?". On the same settings page the gym says whether parents can add children
(a new gym starts with yes), what happens when a child is too old for their plan, how long before the
family is told, and from what age a child has a sign-in of their own. **A parent signs before a child
joins** is off in every gym, a new one too, until the gym's lawyer has read it: never turn it on in
the setup or a scenario meant for a live gym. A child's page shows what the desk must check: a child
to link, a signature to record, a plan they are about to grow out of. At 18 the parent's access ends
unless the member keeps it; payments carry on. In the demo gym the Kids plan moves to Teens at 13.

A member's page has six tabs: **Overview**, **Bookings**, **Training**, **Payments**, **Messages**,
**Paperwork**. A supplier's page has its own five. Payments starts with their gym credit: the
balance, what went in and out, Give credit and Take back (stage 155). Credit starts as never
running out and gift cards as not sold; both are in Settings, Orders. Credit never pays for a
membership yet.

**Offers and who can have them** (stage 170, ADRs 2300 to 2303): Members has **Offers** (the list and the
editor, `offers/offers`) and **Cards to check** (a core page, for staff with `proof:check`). A plan, a
price, a pass type, a ticket type and an offer each say **Who can have it**: new people, coming back,
locals, people with proof, families, people on a plan. A price for students is a price on the plan, not
an offer. The kinds of proof are in Settings, **Proof for prices**; a member
sends a photo of their card from the app or shows it at the desk, and the photo goes with the answer. A pass type can name a plan to
suggest, emailed once three days before the pass ends. A gym starts with no offers and no kinds of proof. In the
demo: Student and Senior, a student price on Two a week, five offers, and three people who just joined
(`demo/offers.ts`). Say "offer", never discount or promotion, and never "free" without what follows it.

**Passes and make-up classes** (stage 182, ADRs 2420 to 2424): a pass type says when its days start (the day
it's bought or a first day the buyer picks, the first booking, the first visit, or the day we start it), how many
days in a row, what it covers (classes, one to ones, rooms) and how many each thing takes. It ends at midnight on
its last day. A pass that hasn't started says what starts it. Staff start one, move its days with a reason, and
give another to follow it, from the member's Payments tab. **Make-up classes** are off until a gym turns them on in
Class settings: which class types, how long before, the most one person has, and the last day to use one
(end of next month, end of term, or so many days). A make-up is that person's alone: never a brother's or
sister's. When a pass would outlast a make-up the class goes back on the pass instead. In the demo:
a 3-day pass, a 21-day starter, Foundations, two day passes (one for people on a plan) and a make-up for Leo
(`demo/passes.ts`). Say "make-up class", never credit or token; "last day", never expiry.

**On hold** (stage 146, ADRs 2060 to 2063): from a member's Bookings tab, staff with `people:hold`
put them on hold (a page that shows what it does first, with the email they get) or limit what they
can book. An orange line at the top of their page says until when. The desk, a move and the waitlist
warn staff and offer "Book anyway" with a reason, and class lists say "On hold" beside a name. Every
later rule that stops a member (health, suspension, the door) adds a reason to the
same answer, never its own refusal. Money owed stops bookings after the days set in Settings → Orders.
Say "on hold", never blocked or stopped; "suspended" only for a hold a warning made.

**Warnings, suspensions and set fees** (stage 180, ADRs 2400 to 2402; mock-ups
`.kim/mockups/gym/running/#warning-1`): from a member's Overview, staff with `people:hold` give a warning
(which house rule, what happened, a photo), and the gym's steps pick what follows: a warning, a warning,
then 2 weeks off. A suspension says first which bookings go, that the door won't open and that payments
stop; the message is written ready. The member reads it in Account, under Warnings, and answers there (a
child's goes to their parent); taking it back books again what still has a place. Set fees (a lost fob)
go on the next payment. Settings → Warnings and fees holds the steps, the months, who can suspend (an
owner to start) and the fees, which start empty: they, and charging someone who is suspended, wait for a
lawyer. In the demo two members were warned and one is suspended. A coach sees "On hold", never why.
Not built: one location only, texts and phone alerts for it. Say "fee", never fine or penalty.

**Health answers that hold** (stage 177, ADRs 2370 to 2374; off in every gym until a lawyer has looked,
issue #1155): Settings → Health and waivers says what a yes on each health question does: tells the
people who read answers (as before), holds until they have read it, holds until a doctor's letter, or
holds for a number of days; and what it holds, everything or only some kinds of class, one to ones and
rooms. The page opens with a warning to have a lawyer look, and stays that way. A member always
finishes joining; their first payment waits for the day they can train. They send the letter from
Account, Your health, in the phone app, and only they (or a child's parent) read why they can't book:
everyone else hears "On hold". The people the gym names read answers and letters, and every opening is
recorded. They press OK to train, OK with limits (a line coaches read under the name on a class list,
beside **Health note**) or Ask for more. What waits is on Today under Health forms to read, oldest first, and one that waits
more than a day goes to the owner. Staff start the same thing for somebody hurt at the gym from the
person's page. Nobody books past a health hold. The demo gym has a health form to look at, not published,
with holding off. Never put a health answer in a message, a report or an example.

**Joining fees and late payments** (stage 160, ADRs 2200 to 2203): a plan has joining fees
(`memberships.fee`, in the plan editor under Joining), taken with the first payment and never again on a
move without a break. Staff add an amount to someone's next payment from their Payments tab; a pack's rule
does it with `charge.add` and an occasion, never by asking the
payment provider itself. "Owes money" (`/owing`, a tab of Payments, for `subscriptions:manage`) lists who
owes, how long and how often the card was tried. A new gym starts with bookings on hold after 7 days and
staff told after 14 (`setup.ts`), no fee and children not held; all of it is in Settings → Orders. Not run
against a real Stripe account yet, and the fee for a failed payment waits for a lawyer.

**Late cancels and no-shows** (stage 164, ADRs 2240 to 2242): Settings → Classes, Cancelling, says until
when a cancel is free (a new gym starts at 4 hours; early classes can have a time the night before), what
happens after, the fees, the free ones a year and when too many stop somebody booking ahead. Fees and
stops start off, and **the fees wait for a lawyer: leave them off and keep the warning beside them**.
Members see the cost before they confirm, and "1 of 2 free late cancels used this year" in Account. Staff
with the front desk see every miss in **Missed and late** (under Timetable), on the class's list and on the member's Bookings
tab, and **Let off** gives the fee, the visit and the count back. Say "late cancel", "no-show", "free one"
and "let off", never strike, penalty or policy.

**On the day** (stage 173, ADRs 2330 to 2336): Settings → Classes, On the day. When check-in opens (1 hour
before) and closes (a new gym: 15 minutes after the start); giving away the place of somebody not checked
in by a set time (off; never in the first 5 minutes after check-in opens), and whether that is a no-show; a class with too few people, cancelled by itself or
asked about on Today (off); so many places for each coach (a class with no coach yet takes nobody), with a number of their own for
younger children;
places kept for staff (none); walk-ins (on); and who has stopped coming (a new gym: 10 days, on Today).
"Just turn up" is under "Who can book" on a class type. A coach's list shows first time, birthday (never a
child's), owes money and the health note, and works with no signal once opened. A second coach goes on from
the class's card, this one only or every week. Say "place", never "spot"; "give the place away", "call it
off", "walk-in", "Let in". A gym already running connects the "Place given away" message before it turns
that on.

**Telling members about a change** (stage 188, ADRs 2480 to 2483): "Tell members" (`/tell`, a tab of
Community, for `notices:send`) sends new hours, a rule, a class or a price to everyone, a plan, a location,
a class or picked people, by app, email and text, whatever they said to news and offers. It lists who
opened it and sends again to the rest. A price goes up for people who have joined only once an admin turns
that on in Settings → Telling people (off, and it waits for a lawyer): each is told their own first
payment at it, contracts wait until they end, and nobody is charged a price they weren't told. Until the day in their message
they cancel with no notice and no fee, whatever their plan says. Guests hear of a change to a class by
email, or whoever brings them does. A booking
rule can change on a day; earlier bookings keep the old one. A pack never sends such a message itself.
Members find it under "What's changed" in Account. Not run against a real Stripe account.

The members' phone app opens on **Home** and has five tabs along the foot, always these (ADR 2010),
on the platform's app shell (ADR 1790): **Home** (the next booking, pressed to open it, then the
three newest posts in the News category; "Nothing booked" with "Book a class" when there is none),
**Book** (the timetable, and a switch to **One to ones** once the gym offers one: pick it, how long,
who for, a coach or anyone free, a time, then what pays; a member's own and their children's coming
up are under the list; the switch to **Rooms**, stage 158, shows once the gym
opens one: how many people, how long, a day and a time with its price, check, book, Undo),
**Calendar** (the member's bookings), **Training** (today's session, then the session, History and
Progress over it) and **Account** (the shared account, with **Check-in code**, its PIN, and Sign
out). The tabs are the Bookings pack's `bookings-native-member-app`. Another pack adds a card or a
screen to a tab by the slots `home`, `book`, `calendar`, `training` and `trainingParts`, which the
app fills (stage 141 lists them); never edit the shell for one. `cos add bookings-native-member-app`
writes the app's `src/tabs.tsx` when Memberships, Programs, Content and Levels are in the product.
A member can also record a workout of their own there, with no program and no coach (stage 143,
ADR 2032): Start a workout, a day set for later, workouts kept to do again, exercises of their own and
a weekly goal. Only they and the coach they are with now can read one; an admin cannot. The gym turns
own workouts or own exercises off, and picks the goal members begin with, in Program settings.
Recording is in the phone app; the website shows them in History and Progress. The demo gym has none,
because staff cannot make one.
**Progress** is Lifts, Tests, Scans and Goals (stage 172, ADRs 2321 and 2322). The gym keeps a list of
tests (2 km row, 12 weeks until the next) and members or only coaches add results; a workout done for time or
rounds keeps its result, the weight and "As written" or "Changed". A set at 70% shows in kilos, rounded to the
gym's plates. Body scans are off until the gym turns them on in Program settings, and must stay off for a real gym
until a lawyer has looked (issue #1155); a scan or a goal is seen by the member and the coach they
are with now, nobody else. Never add a target weight, a good or bad colour, or a message about a body
number: the owner's rule. The demo gym has tests with results; it has no scans or goals, because only a
member and their coach can add one.
A coach's **weekly update** is on Training too (stage 176, ADR 2364): a card on the day it's due, one
question a screen, "Sent to Tess", and the replies. Say "Weekly update", never "check-in", which means
arriving. Nobody under 18 is asked. Only the member and the coach it was sent to read the answers, so never put one in a list, a
report, a message or anything an assistant reads, and never score or colour how someone feels. Under the
last question there is always the crisis line of the gym's country, and nobody is told it was pressed.
The demo gym asks three clients and has no answers.
A class or a session takes the whole phone, with its own button along the foot. Each gym
publishes its own branded app; the exercise video and the buzz after a rest or a timed set are
that app's to give. What a member must agree to before a class is asked for on the way from
"Book class", one document at a time, and the last button books; it is also in Account. A member
under 18 presses **Ask a parent**: the host emails each parent or guardian linked to them, the class's
page says who it waits for, and the member books it themselves once told. After two hours it can ask
again. With nobody linked it asks the gym to link one. The parent agrees in Account, Agreements, in
words that name the child ("Does Mia have an injury that is still healing?"), which the gym writes
beside each health question; only that parent and staff who read health forms see the answers (ADR
1900).

**One to one extras** (stage 174, ADRs 2340 to 2347): what a cancel costs is up to three steps on each one to
one (the session, a share, a set amount, or only moving). A coach keeps a client the same time every
week; it is booked as booking opens, and a week the coach is away is left out and told. **Cover a coach**
(a tab of Team, Time off, and on Today) hands a coach's one to ones to somebody free who gives them; the
client may say no for free. Classes keep Rostering's cover. A person's page says who their coach is; what
members ask about a coach is on Today for a manager, never for that coach. A coach's profile may say
clients pay them directly. A video link is in the booking from 15 minutes before and never in an email. In
the demo, personal training has a price for two and two cancel steps, and the assessment is a review
every 5 weeks for the Unlimited plan.

**Paying in the app** (stage 171, ADRs 2310 to 2312): a room, a one to one, a class, a pass and a plan are
paid for by card on the gym's own payment page, opened over the app, or with one press on the card the
member already has with the gym. The place is held for 10 minutes ("A place is kept for this long while
someone pays in the app", Settings → Classes). Plans and passes is in Account. Settings → Orders has
"People can pay in the app", on once card payments are connected. A gym may also let people pay for a room
or a one to one at the gym, each set on its own; a class has no such choice. A course, and a plan with one
in it, is bought on the website. Tried only with the pretend payment provider.

The member's **Calendar** (stage 142, ADR 2020) is everything booked for them and their children: classes,
one to ones, rooms and event tickets, in one month and one list, the children's dots and names in lavender. A row
opens the booking, to cancel it or add it to the phone's calendar. The website's account shows the same.
Account has "Keep my phone calendar up to date", the private link. In the demo, open it as Priya Nair
(priya.nair@example.com), with Leo and Ava.

`absorbs`: Bookings' suggested place is the Timetable.

`without`: a gym has no Suggested contacts (the companies a business emails with, grouped by
domain, read from a connected mailbox). It is in no place and search does not offer
it. The CRM stays: people, organisations (the shop's suppliers), the inbox, notes, tasks,
duplicates and recent activity.

Settings by slice: Classes (streams, labels, class types, rooms, coaches, closures, services), Members (pass
types), Online (courses), Events (ticket types), Shop (delivery), Team (duties, sections), Website
(categories, help topics). Plans are not among the Members settings: they are made on the **Plans and
passes** screen of Members (`memberships/plans`, stage 151). Rostering's own Team settings screen (the trades' page) is left out:
a gym sets Rostering on Settings, under Team. Rostering's Hours screen (usual hours, ADR 1389) is left
out too: a gym fills shifts on the Roster.

**Opening hours** (stage 145, ADRs 2050 to 2053) is Settings → Opening hours, a core page: when
members can be here, when someone is on, each room (same as the gym, only when staffed, its own
hours) and special days, with the state's public holidays listed on the usual hours. It starts
empty, and an empty one says and refuses nothing. A special day that cancels classes is the
timetable's closure, so each shows in the other. The member app's Account opens the same hours
(`memberTabs({ hours: createOpeningHoursHooks(react, api) })`), and a website reads
`openingHours.now` without signing in. The demo gym is open 24 hours, staffed twice a weekday.

**More than one location** (stage 168, ADRs 2280 to 2286) is Settings → Locations: "+ Location" copies
another one's rooms, week and rules, then asks which plans work there. What differs is under each
setting ("+ Different at a location"), never a second settings page. A plan or a pass says where it
works: every location, the member's home one, or chosen ones; a price may differ by location. In the
member app Book names the location and lets them pick another, each has a page, and Account has "Your
location". A gym with one location sees none of it, and no new screen may show the word there: use
`IfMoreThanOne` in the app and `LocationPick` or `DifferentAt` for staff.
**Getting in** (stage 169, ADRs 2290 to 2293). Every tab of the members' app has **Get in** at the top
once a gym has one door code or a check-in tablet. Pressed, it shows the door code with "Don't pass it
on", or the member's own code for the tablet, or "The door won't open yet" with why and what to do.
Settings → Getting in holds the code, the reminder to change it (8 weeks), who gets in when nobody is
on (18 and over to start), the after-hours number, where the defibrillator is, and when each plan gets
in (any time, staffed hours, off-peak hours, only for bookings). A pass starts at "only for their
bookings". A waiver for the door, or an extra one for training alone, is attached in Agreements.
**Waivers, photos and emergencies** (stage 178, ADRs 2380 to 2383). Settings → Waivers and photos holds, for
each waiver, how long it lasts, who signs and whether staff witness it, and for the gym the two photo
questions, the emergency contact (off, asked, needed) and the kind of note an accident is written as. A new
waiver starts at 12 months, for members, visitors and guests; a new gym asks about photos and a contact and has
the note kind "Accident or near miss". A running gym has none of it until it turns it on. Members answer in
Account, "Photos and emergencies", a parent for each child. The class list shows a crossed-out camera, what is
still to sign, and "In an emergency", which a coach's account opens on the day of the class only. Staff send a
guest a link to sign from the person's page. Off until a lawyer has looked: extra words by location, and a
parent signing for a child. The demo gym has answers and contacts (`demo/care.ts`) and no waiver, because the
words are the gym's to write.
**Who's in now**, under Today, checks someone in, with a reason when the door would stop them, and
lists the last three hours. A coach's account does not have it. A check-in tablet is a device enrolled
for Check-in in Settings → Devices; it says "Welcome" and a first name, or "Please see the desk".
Whatever counts how often a member comes reads visits, never class ticks. Members are never told how
busy it is. The demo gym has a code, an off-peak plan and members checked in (`demo/door.ts`).
**Guests** (stage 181, ADRs 2410 to 2413). Settings → Guests, off until a gym turns it on: how many at a time
(1), how often the same person can come (3 times in 12 months, whoever brings them, and a room or class type
can have its own, such as once ever), the youngest (16), whether the member has to be there (yes), free ones
for each plan (none), then a visit from chosen passes or a price. Members press "Bring someone" on a class, on
a room they booked, or in Account, "Bring a friend". The friend has a page of the gym's to fill in, sign and get the
door code from. Nobody is texted. Who's in now has Guests today and "Bring a guest"; the class list says
"Guest of Priya" and when to check an ID. A price is asked for two hours after the class, only if they came. The
demo gym has guests on. A place given away for being late goes for a guest too, and "Let in" puts the visit on
again. The friend's page asks whom to call in an emergency as the gym asks its members. Not built: a late fee
for a guest.
**Bring a friend, milestones and perks** (stage 189, ADRs 2490 to 2493). Settings → Rewards, all off until a gym
turns it on. *Bring a friend*: what the member and the friend get ($30.00 off the next payment each, or credit or free
weeks), once the friend has stayed 14 days (or made so many payments) and cooling off is over; for every
membership or the plans ticked; joined within 90 days of the link; as many a year as they like unless a most is
set. The first link used counts, and nobody who had a membership in the last two years is new. *A visit to
give*: a link for one pass of a friend's own, each month or once. *Milestones*: 50 and 100 visits with a shout-out, more
visits or years, and credit that runs out, a visit to give or a gift from the desk. Community posts
"100 visits. Well done, Aroha N!" within the hour, only for somebody 18 or over who said yes in What others see. *Perks*: local
offers, by plan, location and time as a member; the code shows on a press. Members find all of it in Account
(Bring a friend, Perks), staff on a person's page (Friends and rewards) and as "100th visit" on the class list. Not
built: points and tiers, prize draws, rewards a company pays. Moving a payment for free weeks hasn't been
tried in Stripe's test mode.
**Linked doors** (stage 190, ADRs 2500 to 2504) are the third way in on Getting in, once a lock company is
connected. Only a made-up company exists: no real lock has been tried. Settings → Getting in → Doors turns
each door on, after someone ticks that people can always get out, and says who it is for. Members press "Open
the door" near it, or use a card, a fob or a code of their own. A card is given and stopped under Getting in
on their page (the first free, the next $25). Staff open a door from Who's in now. More than one person for
one entry is on Today; it warns nobody. A new reason to stop a member goes in `mayComeIn`, and every door has
it within a minute: health holds, suspensions, pauses and waivers that ran out are in it. A young child's
card opens a door only once the adult with them is in. An AI can't open a door. The phone app needs `mobile.app.doors` in `product.ts`; the Gym
product doesn't set it yet, because a new store build and a real lock come first.

## Theme

The members' app is light or dark as the gym picks, in Settings, General: "The member app is [dark]"
(ADR 2011). A new gym starts dark; one already running keeps the look its app was built with. A change
shows the second time the app is opened.

The staff app wears the `Gym` brand, on the web and the phone: `theme: "Gym"` in `product.ts`
(the navy frame, the lime main action, round buttons, bold capital headings; light and dark, as
each person chooses). The colours are in `design/tokens/tokens.css` (`[data-brand="Gym"]`); change
them there, then run `node design/tools/native-brands.mjs` for the phone, never in the app. A gym's own brand
(`Ghetto Movement`) is its member app's and website's; the staff app never takes it, only its
logo and accent ([ADR 1041](../../docs/adr/1041-a-clients-brand-and-the-pages-it-hosts-for-buyers.md),
amended 2026-12-11).

## Decisions

The reasons are written elsewhere; read them, do not copy them here.

- [ADR 1000](../../docs/adr/1000-places-and-presets-how-a-business-sees-the-admin.md): places and presets.
- [ADR 1002](../../docs/adr/1002-products-built-once-added-to-or-bespoke.md): products built once, added to, or bespoke.
- [ADR 1160](../../docs/adr/1160-a-product-holds-its-whole-composition.md): a product holds its whole composition.
- [ADR 1400](../../docs/adr/1400-a-products-own-words.md): a product's own words, as a glossary of the platform's terms.
- [ADR 1420](../../docs/adr/1420-a-product-may-turn-build-off.md): the gym has no Build
  (`build: false` in `product.ts`): no Build link, page or builder, enforced by the host. Saved
  views and dashboards stay, made from a list's views, from Dashboards and by the Assistant.
- [ADR 1440](../../docs/adr/1440-a-product-leaves-out-a-host-page.md): a product leaves out one
  of the host's own pages; the gym leaves out Suggested contacts.
- [ADR 1260](../../docs/adr/1260-a-screen-as-a-records-page.md): a screen as the page of an
  object's records. A link to a program opens the builder on it.
- [ADR 1270](../../docs/adr/1270-training-types-and-body-areas.md): an exercise's training type
  (ten fixed keys) and body areas (five); the gym's old body areas are now "Joints and regions".
  Amended 2026-12-12: progressions, whose rungs the gym calls levels (never steps), and each
  person's level on one, which a coach sets and the member moves up one at a time.
- [ADR 1280](../../docs/adr/1280-online-programs-and-membership-access.md): online programs (the
  `course` kind, shown as Online), done from the day a person joins in numbered sessions, sold as
  a course; a membership plan ticked "Includes online courses" gives every online course; the
  program library and linked copies.
- [ADRs 2110 to 2113](../../docs/adr/2110-a-plans-prices-are-records.md) (stage 151): a plan has
  several prices, each paid every week, 2 weeks, 4 weeks, month, 3 months or year, or once upfront,
  with a contract or none; what a member agreed stays on their membership; one payment day for all;
  a hidden price reads "Contact us". The plan editor (mock-ups in `.kim/mockups/gym/plan-prices/`)
  is the only way to make a plan, and it owns the page: ages, joining fees, pausing and leaving are in it, and
  locations are a part to add. Saving a plan needs `memberships:plans`. Not run against a real Stripe account yet.
- [ADRs 2210 to 2215](../../docs/adr/2210-what-leaving-takes-is-kept-on-the-subscription.md) (stage 161):
  a plan's notice, contract and leaving fee, kept on the member's subscription as they were when they
  joined. Members cancel on the website and in the phone app, and read the last day, every payment and the
  fee first; staff answer the ones who ask ("To sort") and end one on a day they choose
  (Subscriptions). Notice and leaving fees are off (`leavingOn`) until a lawyer has read them:
  leave them off, and keep the warning on the setting. Not run against a real Stripe account yet.
- [ADRs 2220 to 2224](../../docs/adr/2220-what-pausing-takes-is-kept-on-the-subscription.md) (stage 162):
  members pause their own plan inside the gym's rules (length, a yearly limit, notice, a fee), on the website
  and in the phone app, and read the fee, the day back and the next payment first. A plan already on sale stays
  staff only until the gym changes it. Pregnancy, illness and the gym's other reasons (`memberships.pausereason`)
  are asked for and staff answer ("To sort"); the reason is about health, so only staff who manage
  subscriptions read it. Not run against a real Stripe account: charge for no pause until runbook part 12 is run.
- [ADR 1290](../../docs/adr/1290-class-programs-follow-the-timetable.md): a class program's
  sessions are numbered 1, 2, 3 (no weekday); each class in the timetable runs one of them, set on
  its series, and a class type runs a queue of programs from a start week. Amended 2026-12-22
  (issue #909): a member reads the weekly class of a class they booked and its session number,
  nothing else of it (ADR 0402 amended), so their class shows its own session, not the week's.
- [Stage 154](../../docs/stages/154-a-timetable-members-can-read.md) (ADRs 2140 to 2145): members pick
  a day or filter by class, coach, time and the gym's own labels; a cancelled class stays on the list
  with the reason written for members (the staff's own reason is never shown); a stand-in is "Sam
  for Mia"; a class can be joined online with a link only people booked are given, from 15 minutes
  before. The gym chooses how places left are shown, whether the timetable is for everyone or for
  members, and whether people booked are told of a change of coach. The demo gym has one of each.
- [Stage 179](../../docs/stages/179-house-rules-gear-and-good-to-know.md) (ADRs 2390 to 2392): the gym
  writes its house rules, its gear and what is good to know on one screen (House rules and gear, in
  Class settings); a class page asks "Got grip socks?" with I have some, Borrow or Buy; a must-have
  not said stops a member's booking and never staff's; what is owed is paid with a drop-in or at the
  desk; the class list says "3 to borrow, 1 to buy"; the reminder says only what is still needed. A
  number written `{free cancel time}` follows its setting, except in a signed paper, which staff are
  told needs a new version. The demo gym asks for grip socks and offers a towel in Mobility. Not
  built: gear on event tickets, putting desk money for gear through the till.
- [Stage 183](../../docs/stages/183-events-for-members.md) (ADRs 2430 to 2434): a ticket, a casual
  visit or a one to one has one member price field, for any plan or chosen plans, and it needs
  a live plan on the day of booking. An event is booked by name: a member, their children and up to
  so many guests, each guest with their own link to sign. A new event starts with one place a person,
  six a booking, five guests, money back until 7 days before, credit until 48 hours, then nothing;
  one made before keeps no limits and no steps until the gym sets them. "Who's coming" on an event's
  page ticks people in, sends one line to everyone and calls it off, and the refunds wait for a yes.
  "Tell me" keeps no place. A hold, a health answer, an emergency contact and an adult with a young
  child are asked of the buyer and each child, never of a guest. A group chat can be for an event, and
  the next event has a card on Home. The demo gym has a barbecue free for members. Not built: gear on
  tickets.
- [Stage 185](../../docs/stages/185-shop-hire-and-lockers.md) (ADRs 2450 to 2454): counting is on or off
  for each version of a product and starts off; "Tell me when it's back"; gear and lockers people hire, for
  a visit, some days, or a locker by the week or month on the plan's payment until it is given up. A late one is told
  once, and only a person charges for one not brought back. Borrow while booking keeps one for the class.
  Members buy in the app under Account and collect at the desk. The demo gym has towels, belts, gloves and
  24 lockers. Not built: giving money back for a return, bundles, pre-orders, food with extras.
- [ADR 1350](../../docs/adr/1350-streams-group-classes.md): a stream groups classes ("Strength",
  "Mobility") and gives them a colour and icon; a class type is in one at most; members see the
  stream's name with a class; a class is added inside its stream, a weekly class for each time;
  its times are changed from a date, a class is moved alone or every week, and the gym is closed,
  each asking first with the bookings it moves or cancels, and each a person's act.
- [ADR 2040](../../docs/adr/2040-a-date-of-birth-and-who-is-a-child.md) and
  [ADR 2041](../../docs/adr/2041-ages-checked-wherever-someone-books-or-buys.md): a date of birth is
  kept apart, seen by the person, their parent and staff in person, never by the assistant; ages are
  checked by the host wherever someone books or buys.
- [ADR 2270](../../docs/adr/2270-an-adult-with-a-child.md),
  [2271](../../docs/adr/2271-the-adults-place-is-made-with-the-childs.md) and
  [2272](../../docs/adr/2272-words-to-tick-and-people-who-watch.md): an adult with a child, the place
  made with the child's, and the gym's own words to tick.
- [ADR 1300](../../docs/adr/1300-the-class-program-builder.md): the class program builder: the
  gym's phases (Base, Build, Peak, Deload, Test), kinds of block, the set table, a coach's note no
  member sees, saved warm-ups.
- [ADR 1360](../../docs/adr/1360-one-program-builder-clients-and-online-programs.md): one builder
  for a class's, a client's and an online program; a client record with training days, whose own
  program has no Publish; the next program lined up; when an online program starts (first day, one
  date, or counted from a date of the person's), with people waiting for a date. Amended the same
  day: a program's sales page is its course's, written from the program, on one shared page for web
  and app (no price or Buy in the app); a review is its writer's and shows once a person at the gym
  publishes it; a member keeps their own date and people start and move on without staff; a block
  from the library says "Library" or "Changed for Nina".
- [ADR 2030](../../docs/adr/2030-records-only-their-customer-and-their-coach-read.md) and
  [ADR 2032](../../docs/adr/2032-a-members-own-workouts.md): a member's own workouts, read by them and
  their coach alone.
- [ADR 2321](../../docs/adr/2321-body-scans.md) and
  [ADR 2322](../../docs/adr/2322-tests-results-and-goals.md): body scans, tests, results and goals.
- [ADR 2364](../../docs/adr/2364-weekly-updates.md) and
  [ADR 2360](../../docs/adr/2360-a-private-record-sent-to-someone-who-may-answer.md): weekly updates, read by the
  client and the coach they were sent to.
- [ADR 2080](../../docs/adr/2080-alerts-to-the-businesss-own-app.md) and
  [2082](../../docs/adr/2082-the-ways-a-message-goes.md): alerts on members' phones from the gym's own
  app, with the gym's own keys. Settings, Messages ticks App, Email and Text for each kind and sets
  quiet hours (9 pm to 7 am to start with); a cancelled class and a place that came free go at once.
- [Stage 79's spec](../../docs/stages/79-places-and-presets.md).
- The mockups in [`.kim/mockups/`](../../.kim/mockups/).

## Levels and skills

Set up in Class settings, **Levels and skills** (stage 147, ADRs 2070 to 2073): start from Belts,
Swim levels, Beginner to advanced or One skill. The first set-up list that opens its pack's own
screen. A coach ticks skills and moves people up; "Ready" shows once the classes, the time and
every skill are done. A parent sees their child's unless the set says not. The member app's Training
tab shows it (`levelsPart` from `levels-native-mine`), and nothing for someone with no level. The
demo gym's Junior Movers (`products/gym/demo/levels.ts`) have a child who is ready. An exercise's levels
in the Programs pack are a different thing and stay as they are (ADR 1270). 

**Grading days** (stage 175, ADRs 2350 to 2352): a grading is an event with "Grading for" set on its Grading
tab, a set of levels and which of them. The tab lists who is ready, who nearly is and what they lack, and who
is invited; staff invite everybody ready with one press or anyone by name. Only the invited can book, unless
the gym opens it to everybody. On the day staff press Pass or Not yet, with a note the family reads only when
shared. A pass moves the level, tells them two minutes later and, where the set gives them, there is a
certificate to save. "Invite when ready" starts at "by staff" and "Certificate" starts off, both on the set.
In the demo gym (`demo/grading.ts`) the next grading is on a Saturday two to three weeks out, Leo is invited
and Noah has a certificate for Green belt.

**Needs** (stage 157, ADRs 2170 to 2173): a class type, a one to one, a plan, a pass type and a
location's Getting in can each need a level or higher, or a skill, first: all or any, for everyone or for
people under an age. A skill says where people get it, and the refusal has that button. **Ask first**, in a
class type's "Who can book", lets members ask for a place; staff say yes or no at the top of Today. A
refusal for a plan names the plans and passes that cover the class. A gym that sets none of these is as it
was, and nothing shows where Levels is left out. In the demo gym (`demo/needs.ts`) Heavy Barbell needs
Barbell Basics, Junior Sparring is for Yellow belt to Green belt, and two members have asked for a place in
Masters Weightlifting.

## Known gaps

My page and My certificates are on the web only: the staff app has neither. A coach's page
doesn't say which locations they work at. Nothing checks a certificate's number with a register.

A gym still shows some things made for a business that sells to companies, which ADR 1440 leaves
to the owner: Settings → Assignment rules (its card speaks of leads and deals), a person's job
title and employer, an organisation's industry and domains, and calendar connections that put
meetings on timelines.

`product.ts` names what the mockups drew that has nothing behind it yet, and leaves it to stage 80:
**Mine** and **Unassigned** in Inbox, and Reports' own pages.

Of the class set-up click-through (`.kim/mockups/gym/classes-changes`), stage 102 built streams, a
class added inside its stream, the panel beside the page with a class's times changed from a
date, the week on an hour scale with dragging and stretching, closing the gym, the location
filter, the phone's week strip, an empty half hour pressed to add a class there, Undo after a
class is moved (alone or every week) or its change saved, the stream on a member's bookings
and the Plan's classes under their streams. One day's time changed on a class that is on several
days keeps that day's bookings (`recurring.split`). Not built: on the plan, bars pulled and slid
and a week pressed to open the calendar; dragging on a phone; the filter by coach; locations
added in place; Undo after adding. Its list is in
[stage 102's spec](../../docs/stages/102-classes-set-up-in-streams.md).

A gym set up before 2026-12-22 that never chose a time zone counts in UTC until an admin opens the
app, which then shows "Your gym" and asks for it; a gym with no name is asked the same way. A bespoke copy (`cos product copy gym`) does
not carry `setupRequires` or `setupScreen` yet.

There is no single **Gym details** page yet (name, logo, time zone, currency, country, site
address; the owner, 2026-12-22). Until there is, "Your gym" is where an admin changes the name,
time zone, country and currency (Settings → General → Your gym → Change); the logo is set nowhere
in a gym's app.

A "Get started" item is not ticked off when it is done: the list stays until an admin dismisses
it. A richer setup is issue #930.

Online programs (stage 101): the Online panel does not name or change the memberships that give a
program; a sales page's banner is picked from the gym's pictures (no upload there) and its coach is
a name and a line; nobody is told a review waits to be shown; the member's phone preview from the
panel and a member's list of what follows the next session are not built. The coach role does not
hold the Clients screen's permission; a coach keeps "My clients". The site still says the online
set-up screen is not built.

Members' photos (stage 150) have no screen in the gym's app yet: the host, the client entry and the
phone parts (`blocks/native-photos`) are built, and the posts, chats and letters that use them are
the other pieces of the gym app plan. Children's accounts may not share photos until an admin turns
it on, and a lawyer looks first: leave it off, and keep its warning wherever the switch is shown.

## Free class and the first weeks (stage 187)

- A new gym starts with the free class off, and its Enquiries board taking a card from the website's enquiry form
  and from a first chat. A gym already running keeps the board it has.
- A starter course is set up from what exists: a pass, a skill done by itself after so many classes, and the class
  types that need the skill. Don't build a course object.
- First weeks is a pipeline a gym makes and reads before anything is sent (days 1, 7 and 30). "Not seen in 10
  days" is Bookings' "has stopped coming" (stage 173), not a list of its own.
- "Feedback or a complaint" is a draft form. Opened, it shows in Account, and each answer is a task until done.
- The free class page needs the site's Turnstile key, as every public form does.

## Where things live

- Alerts on the phone (stage 148) are built against a fake sender and not tried on a real phone: that
  waits for a gym with its own Apple and Google keys. The gym's member app has no `mobile.app.alerts`
  until then.
- `products/gym/product.ts`: packs, menu, glossary (its words), `words` for what a pack names neutrally, theme.
- `products/gym/setup.ts` also holds what a gym's Pipelines start from (ADR 1370 as amended
  2026-12-22): the moves (what moves a card, each naming Bookings' or Memberships' journey
  signals), five pipelines to start from (Enquiries, Online coaching, Win back, Member check-in, First weeks)
  with their follow-ups, and six sources. They are ordinary records the gym changes or removes
  in Pipeline settings; each is an `upgrade` entry with a `find`, so a gym already running gets
  them once and one it already has is left alone. The Pipelines pack itself names nothing of a
  gym's.
- `products/gym/setup.ts`: the set-up records every gym starts with (safety and front-desk
  sections, two help topics, the News category), and one upgrade for gyms already running:
  `equipment:location-from-place`, which carries each item's old free-text place into its
  Location (Equipment 0.2.0, `fieldOptions.carry`) once. An equipment item's **Location** is a
  pick-or-add list (the owner, 2026-12-11): never call it a place, which is a menu section.
- `setupRequires: ["timezone", "name"]` in `product.ts` (the owner, 2026-12-22): the gym's time
  zone and its name are given before setup closes; the host refuses `setup.finish` until then. Everything that counts
  "today" for a gym (Programs for staff, coaches, members and the wall screens) reads that one
  zone (`settings.timezone`).
- `setupScreen` in `product.ts` (the owner, 2026-12-22; mock-ups in `.kim/mockups/gym/setup/`):
  a gym's setup is one screen, **Your gym**, in place of the wizard's steps. It asks the gym's
  name (required), time zone (required, filled in from the device, no Skip), country (optional)
  and currency (required). In a first setup the country follows the zone and the currency the
  country; a gym already running keeps its country and currency whatever zone is picked, until
  the admin changes that field. It saves them as the organisation's
  general settings (`settings.update`): one source of truth, nothing kept by setup. The admin then
  lands on Today with **Get started**: Add a class (Weekly classes), Add a membership plan
  (the plan editor),
  Import members. All optional, since some gyms run no classes; Dismiss takes the list off for
  good. There is no "first class" step. The screen is
  `apps/app/src/components/setup/own-setup.tsx`; the list is
  `apps/app/src/components/today/get-started.tsx`; the rules are the host's (ADR 0167, amended
  2026-12-22).
- `setupScreen.starts` in `product.ts` (stage 191, ADR 2513): a new gym picks **Classes** or **Open gym**, once, on
  Your gym. Each sets ordinary settings, which the gym changes where they always are. Neither turns on anything
  that waits for a lawyer: `apps/runner/test/gym-off-until-a-lawyer.test.ts` holds the list, and a new one is
  added there.
- `products/gym/help/`: the gym's help pages, published as a section of the docs site. A page names its settings
  as the menu does, and its picture is taken from the demo gym (`apps/app/e2e-gym/help-pictures.mjs`). A change to
  a screen changes its page and picture in the same PR.
- `apps/app/e2e-gym/`: eight days in the life of the gym, through the website, the app and the admin (`pnpm
  --filter @composable-os/app test:e2e:gym`), on a gym of their own made from the demo. `rush.mjs` there has a
  hundred members book in a minute.
- `products/gym/demo/`: the demo gym (its class program and client programs in `training.ts`).
  `pnpm demo:load` makes it from nothing, the same every time: two locations, 200 members, six months of history.
  Its website's enquiry form keeps the name (asked as First name and Last name) and the email on
  the person who sends it: an enquiry makes a new person, or joins the one with that email.
- `products/gym/scenarios/`: scenario tests.
- `products/released.json`: the release's packs per product; a pack a product drops is retired here.

A client names its product once, `COS_PRODUCT` (`cos client add --product gym`), and adds to it
with `COS_ADDITIONS`. A client that needs more taken away or renamed starts from a copy:
`cos product copy gym` (bespoke).

## Rules

- Packs stay general and never know they are in Gym.
- A change to the Gym product reaches every gym at the next release.
- A gym that needs something removed or renamed is bespoke; do not edit Gym for one gym.
- A change to `products/gym/` updates this skill in the same PR.
