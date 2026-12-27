---
title: "Health answers that hold"
description: "What a yes on a health question does, a doctor's letter sent from the app, and staff saying somebody can train."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

What a yes on a health question does, a doctor's letter sent from the app, and staff saying somebody can train.


## What it is for

A health form tells the staff who read it that somebody answered yes. Some answers need more than
that: a business may want nobody with a heart condition in a class until somebody has read what they
wrote, or until their doctor says they can train. Here the business chooses, question by question.

It is off to start. The law says what a business may turn somebody away for, what it must offer them
instead and how long it may keep their answers, so the settings page opens with a warning to have a
lawyer look before it is used.

## Concepts

- **What a yes does**, for each question: tell the people who read answers and hold nothing, hold until
  they have read it, hold until a doctor's letter, or hold for a number of days. It holds everything,
  the door too, or only the kinds of class, one to ones and rooms chosen.
- **Health check**: what one such yes opens for one person. The rule is copied onto it, so a setting
  changed later neither holds nor lets go anybody.
- **Doctor's letter**: a photo or a PDF the person sends from Your health in the app. It is private, and
  they can't take it back once sent.
- **Decision**: OK to train, OK with limits, or ask for more, with the date it is good until. The person
  is asked again before then.
- **Line for coaches**: the only words a coach reads, such as "No jumping until 1 May".
- **The permission `agreements:health`**: whoever reads answers and letters. Admins always do; others
  are named one by one.

## How the pieces fit

- An open check is one more reason a person may not book or come in, beside a
  [hold](/capabilities/on-hold/). Bookings, the door, checkout and waitlists ask the same question they
  asked before.
- Only the person, and a child's parent, hear why. Staff, packs and an AI hear that they are on hold.
  "Book anyway" does not pass a health check; staff read the form instead.
- A letter is a member's private file, opened by a signed address that works for one person for five
  minutes. Every opening of a letter or an answer is recorded, and so is a try by somebody who may not.
- Joining always finishes. The first payment waits, and the decision that lets the person train starts
  it.

## Main flows

- **Answer yes.** The person agrees to the health form as before. If the question holds, the app says what
  happens next, and they can finish joining.
- **Send the letter.** Your health says what the letter should say and has a form to print for the doctor.
  They take a photo or choose a file.
- **Read it.** Today lists what waits, oldest first. One that waits more than a day goes to the owner. The
  page shows the letter and the answers beside "Can Sam train?".
- **Somebody hurt here.** From the person's page, staff ask for a letter, for the person's own words that
  they are better, or set a number of days.
- **Erase.** Erasing a person keeps only what a decision was read from, without their name, until the date
  the business chose, and says so first.

## What is built

Everything above. It has not been tried on a real phone, and the wait for a first payment has not been
run against the payment provider's test mode.


## Reference

Generated from the code:

- [Operations](/capabilities/health-holds/operations/)
- [Permissions](/capabilities/health-holds/permissions/)
- [Behaviours](/capabilities/health-holds/behaviours/)
- [Screens](/capabilities/health-holds/screens/)
- [Decisions](/capabilities/health-holds/decisions/)

The specification is stage 177's, [177-health-answers-that-hold.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/177-health-answers-that-hold.md).

This page is [health/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/health/docs/overview.md), written by hand beside the code.
