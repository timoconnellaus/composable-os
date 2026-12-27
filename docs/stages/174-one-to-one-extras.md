# Stage 174: One to one extras

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
[stage 152](152-one-to-ones-a-member-books.md) (one to ones a member books),
[stage 164](164-late-cancels-and-no-shows.md) (what a late cancel costs), and this stage's decisions:
[2340](../adr/2340-what-cancelling-a-one-to-one-costs.md),
[2341](../adr/2341-the-same-time-every-week-with-one-coach.md),
[2342](../adr/2342-a-free-one-when-the-business-cancels-late.md),
[2343](../adr/2343-a-one-to-one-for-two.md), [2344](../adr/2344-your-coach-and-asking-for-another.md),
[2345](../adr/2345-a-coach-whose-clients-pay-them.md), [2346](../adr/2346-a-stand-in-and-a-free-no.md)
and [2347](../adr/2347-a-review-every-few-weeks.md). The drawings are in
[`.kim/mockups/gym/coaching/`](../../.kim/mockups/gym/coaching/); code: `packs/bookings/one-to-one*.ts`.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

What a business with a lot of one to ones needs on top of booking them: a cancel that costs more the later
it is, two people sharing one, the same time every week, a stand-in when the coach is away, a review every
few weeks and sessions by video.

## What a member can do

- Read what a cancel costs before they book and before they cancel: "Cancel for free until Wed 5:00 pm.
  After that it's 50%."
- Bring someone, by name or from their family, where the one to one allows it, and pay their half.
- See the time their coach keeps for them ("Every Thursday, 6:30 am"), the weeks left out and why, and stop it.
- Say yes or no to a stand-in ("Tess is away. Omar can take you."). A no is free at any time.
- See "Your coach", ask for a coach to be theirs, or ask for a different one without a reason.
- See "Next review, week of 1 Mar".
- Open the video link from 15 minutes before.

## What staff can do

- A coach keeps a client the same time every week, books their next one after Done, and sees who is due a
  review.
- A manager sees who is away with people booked, hands each to somebody free who gives that service, and
  answers what people ask about their coach.
- The set-up screen says each setting below as a sentence.

## Settings

Each is on the one to one, but for "Paid directly", which is on the coach's profile.

| Setting | Starts as |
| --- | --- |
| Cancel steps: until when it is free, then the session, a share, a set amount, or only moving. Up to three | 24 hours, then the session |
| Moving is free until | The same as cancelling |
| When we cancel late | The session comes back. Adding a free one is off |
| For two: no, may, only; its price each; whether each pays half | No |
| What a coach costs on top | Nothing |
| Coaches can keep the same time every week | On |
| A review every so many weeks, for the plans chosen | Off |
| By video | Off |
| Clients pay the coach directly | Off |

## Acceptance

1. Three steps (over 24 hours, 4 to 24, under 4) each cost what they say, to the minute.
2. A weekly time skips the coach's holiday and says so.
3. A stand-in who isn't free, or doesn't give that service, is never offered, and is refused if sent.
4. A session only for two can't be confirmed for one person, by a member, the desk or an assistant.
5. "5:00 pm the day before" is the business's own clock, across a clock change.
6. A one to one set up before this stage costs, shows and refuses what it did.
7. The coach a request is about is never shown it.
8. The video link is answered to nobody but the person booked, and not before 15 minutes.

## Not here

The price for members comes with events (one field, `memberPrice`, for everything sold). Also not here: two
coaches in one session, payers and referrals, reports to doctors, video on classes, a stand-in for a class
(Rostering's own cover does that).

## Suggested build order

1. **The rules underneath**: steps that cost part of the price, a time kept every week, one of two names asked for.
2. **The booking actions**: weekly times, stand-ins, asks, reviews, for two, paid directly.
3. **Messages** for each.
4. **The screens**: the member's on the phone and the website, the coach's day, Cover a coach, the set-up.

## Status

- **Step 1** — built — PR #PRNUM — Cancel steps by share and amount, `staffed.open.held`, `requiresOne`, and
  why a time is not free. No migration. ADRs 2340, 2341 and 2343.

- **Step 2** — built — PR #PRNUM — Weekly times, a free one, stand-ins, coach asks, reviews and paid directly.
  ADRs 2342 and 2344 to 2347.

- **Step 3** — built — PR #PRNUM — Email, text and phone alerts for each; no video link is ever in one.

- **Step 4** — built — PR #PRNUM — The member's screens, the coach's day, Cover a coach, coach asks and the set-up.
