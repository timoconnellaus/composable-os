---
title: "Reviews"
description: "Asks people for a review at the right moment, shows only the reviews their authors agreed to show and a person approved, as written, and keeps what an unhappy customer says privately to the people the business chose. Answering an ask is not built yet."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

Asks people for a review at the right moment, shows only the reviews their authors agreed to show and a person approved, as written, and keeps what an unhappy customer says privately to the people the business chose. Answering an ask is not built yet.


## What it is for

Reviews lets a business ask the right people for a review: a gym member after their tenth class, a
trade's customer after a job. The person gives a rating and a few words, says whether the business
may show them, and can take that back at any time. Nothing is shown until a person the business
trusts approves it, exactly as it was written. Someone unhappy can say what went wrong privately,
and only the people the business chose read it.

It requires no other pack. Its one automation that counts classes waits for Bookings.

## Concepts

- **Review ask** (`reviews.ask`): an invitation to one Person, with the moment it was made for (by
  staff, or after a number of classes), what the review is about (a class type, a service), who
  asked and when.
- **States of an ask**: not sent yet, sent, then answered, expired or cancelled (each final).
- **Review** (`reviews.review`): a Person's rating (1 to 5), their words, the name they chose to
  show, what it is about, whether they may be contacted, and the words they agreed to with the
  time they agreed.
- **States of a review**: not to be shown (`private`), may be shown (`consented`), withdrawn
  (final). The state is the author's consent.
- **Private feedback**: what an unhappy reviewer told the business privately. It is not part of
  the record staff see: the host keeps it apart.

## How the pieces fit

- **A review is its author's.** The author reads and writes their own review. Staff, imports and
  every AI are refused any change to its rating, words, shown name, contact tick and private
  feedback (ADR 0810), so a shown review is always the author's words.
- **Consent is the state, and only the author moves it.** A review starts as not to be shown. The
  author moves it to may be shown and back. Nobody on the staff moves a review's state.
- **Approval is publishing.** A person holding `records:publish` (admins, and whoever an admin
  grants it to) publishes a review. The host refuses a publish unless the review may be shown, and
  an AI can only ask. The public reads the published version of a review that may be shown, and
  only its rating, words, shown name, subject and date.
- **Taking consent back hides it at once.** Moving a review out of may be shown unpublishes it in
  the same write. Withdrawing is final.
- **Private feedback is restricted** (ADR 0811). It is in no list, search, export, dashboard or
  summary. A person holding `reviews:feedback` reads it through the `feedback` tool, and every
  read is recorded. An AI is refused, even for an account that holds the permission.
- **One live ask per Person.** The database refuses a second ask while one is not sent or not
  answered. A child is never asked, and nobody is asked again within the cool-down (180 days
  unless Settings says otherwise). A cancelled ask does not count.
- **Who may do what.** Every staff member holds `reviews:ask` (ask, cancel an ask, record a
  withdrawal); an admin may grant it to an account with another role. `reviews:feedback` is
  restricted: admins, and whoever an admin grants it to.

## Main flows

- **Ask by hand.** Staff use "Ask for a review" on a Person or on a selection from a list, or the
  `ask` tool for up to 25 people. Each Person left out comes back with the reason in words. An
  AI's call to `ask` waits for a person.
- **Ask after a number of classes.** With Bookings installed, a member marked as attended for
  their tenth class (the number is in Settings; 0 turns it off) gets an ask about that class type.
  The eleventh class asks nobody.
- **Approve.** "Waiting for approval" lists the reviews that may be shown and are not published.
  A person publishes one, and it joins "Shown". Every morning the admins are told how many wait.
- **Follow up an unhappy review.** A review at or below 3 stars (in Settings) tells the admins and
  makes an unassigned task "Follow up a review" linked to the Person. Neither says what the review
  or the private feedback said.
- **Withdraw.** A signed-in author withdraws their own review with `withdraw`. When they ask by
  phone or in person, a person on the staff records it with `withdrawFor` and a reason.
- **Show.** `list` reads the published reviews, newest first, at most 50 a page, narrowed to one
  subject when asked. `links` gives the public review sites the business listed in Settings.

## What is built

Built (stage 54 step 4, first part): both objects with their states and rules, the settings above,
the tools `ask`, `cancelAsk`, `links`, `list`, `withdraw`, `withdrawFor` and `feedback`, the four
automations, and the five lists.

Not built, and why:

- **Answering an ask.** The host's one door for writes from outside the staff (`intake.submit`)
  takes answers to a published form only. Stage 54 needs it to take a declared intake: a pack's
  object with a fixed set of fields and no form record. Until then nothing makes a review, so the
  tools `answer` and `page` are missing and the pack is left out of every product.
- **The ask's email, its reminder and its expiry.** A personal link is made for a form only, so
  an ask stays "not sent yet". The thank-you email and withdrawing by its link wait on the same.
- **Turning asks off.** A Person's choice not to be asked is read per kind of routine message, and
  the ask has no kind until its email exists.
- **Telling the people who hold a permission.** Notices go to the admins: an automation cannot yet
  address everyone holding `reviews:feedback` or `records:publish`.
- **A limit on the words' length and links,** an average rating, the answer page, the wall, the
  staff screen and the My account section (step 5).


## Reference

Generated from the code:

- [Data model](/packs/reviews/data-model/)
- [Operations and tools](/packs/reviews/tools/)
- [Permissions and roles](/packs/reviews/permissions/)
- [Screens](/packs/reviews/screens/)
- [Messages](/packs/reviews/messages/)
- [Settings](/packs/reviews/settings/)
- [Decisions](/packs/reviews/decisions/)

The specification is stage 54's, [54-reviews.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/54-reviews.md).

This page is [reviews/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/reviews/docs/overview.md), written by hand beside the code.
