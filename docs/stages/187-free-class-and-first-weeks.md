# Stage 187: Free class and first weeks

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Card, Move, Follow-up,
Pass), stage [103](103-pipelines-follow-ups-and-campaigns.md) (The free class page), stages
[157](157-needs.md), [170](170-offers-and-who-can-have-them.md) and
[182](182-passes-and-make-ups.md), ADRs [0720](../adr/0720-the-intake-door-one-public-write.md),
[1370](../adr/1370-pipelines-follow-ups-and-campaigns.md), [2170](../adr/2170-a-thing-says-what-it-needs-and-a-pack-says-what-can-be-needed.md),
[2300](../adr/2300-one-rule-for-who-can-have-something.md) and
[2303](../adr/2303-once-each-is-by-person.md).

## Status

**Spec agreed (owner, 2026-12-25).** Piece 47 of the gym app plan (issue #1196). Numbers: migrations
2670 to 2679 (none expected), ADRs 2470 to 2479.

- **All steps** — built — PR #PRNUM — A free first class on the website, enquiries and first chats on the board, free passes once in so many months, starter courses and assessments, what comes with a plan, the first weeks' messages, and a feedback form in Account; no migration, ADRs 2470-2476

Different from the plan:

- The free class asks for a date of birth, as "same name and birthday" needs one. The confirmation is an
  email, not a text. The waiver is signed when they sign in after booking.
- "Not seen in 10 days" is stage 173's "has stopped coming", which counts from the day a plan began (ADR 2475).
- A starter course is a pass, a skill and classes that need it, not a thing of its own (ADR 2473).
- The words on a plan for what comes with it change when the plan is next saved.

Not yet tried on a real phone. No drawing showed: the free class settings beside Class settings, "Comes with" on
a plan, "They may have another" on a pass, "Get it free", or Feedback in Account.

## Goal

The way from "I saw your sign" to a regular: a free class anyone can book, an enquiry that puts itself on
the board, a first course or assessment, what comes with a plan, and a few messages in the first weeks.

## What it is

1. **A free class.** On the business's website a visitor picks a class, gives their name, mobile, email and
   date of birth, says Yes or No to offers, and books. No card and no account. It is a real booking, marked
   Free class, that spends nothing. One a person (ADR 2470).
2. **The business chooses** which class types, who (anyone new, or new people who live nearby) and how many
   in one class. Off until it is turned on.
3. **A free pass** (a first visit with no class, three, five or seven days): a pass type with a price of 0,
   sold once a person, that someone signed in takes themselves (ADR 2471). Who can have it is asked as ever.
4. **Once in so many months:** a pass type sold once a person can be had again after so many months.
5. **An enquiry and a first chat put a card on the board** by themselves, one for each person, and whoever
   new cards go to is told (ADR 2472).
6. **A starter course or an assessment first** is a skill that something else needs. It is done by itself after
   so many classes, or after a one to one. People the business already knew when it was set don't need it (ADR 2473).
7. **Comes with a plan:** a pass (for classes, or a one to one to book) given the moment someone joins, and
   something for staff to hand over (ADR 2474).
8. **First weeks:** messages at days 1, 7 and 30 on a pipeline of their own, off until they are read. A
   follow-up can wait up to 90 days. Staff are told when a new person has not come in 10 days, by stage 173
   (ADR 2475).
9. **The board** shows enquired, booked, came and joined, moved by what happened.
10. **Feedback:** a form can be shown in the member's Account. Each answer is a task for a named person until
    it is closed (ADR 2476).

## Settings

| Setting | Starts as |
| --- | --- |
| Free class | Off |
| Which classes | The class types that are ticked |
| Who | Anyone new |
| How many in one class | 2 |
| Comes with a plan | Nothing |
| First weeks | Off until the pipeline is made and its messages are read |
| Not seen in (stage 173) | Off; 10 days in a new gym |
| Feedback form | A draft in a new gym |

A gym already running keeps what it has until it changes a setting.

## Acceptance criteria

- A second free class with a new email, but the same mobile or the same name and date of birth, is refused
  kindly, and the answer never says what the business holds.
- Two people cannot take the last free place, nor one person two free classes, at the same moment.
- A form sent twice makes one card.
- Finishing the starter course opens group classes the same minute.
- Someone who joins on day 3 does not get the day 7 "Ready to join?" message.
- A free pass that ends never turns into a paid plan.
- A free class does not stop someone having an offer for new people.

## Not here

Two people joining as a pair, a quiz, advertising.
