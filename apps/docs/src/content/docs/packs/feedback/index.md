---
title: "Feedback"
description: "Review comments on the running app, pinned to what is wrong on a screen, with the element's names, the screen's details, recent errors and a picture; replies, questions that wait for the reviewer, and states from open to done. On local development and staging only."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

Review comments on the running app, pinned to what is wrong on a screen, with the element's names, the screen's details, recent errors and a picture; replies, questions that wait for the reviewer, and states from open to done. On local development and staging only.


## What it is for

Feedback keeps the comments someone makes while reviewing a running app. They point at what is
wrong on a screen and say so; the comment keeps which element it is (its names, from the screen
down), the screen's address, width, theme and platform, who made it and the role they were signed
in with, the console errors and failed requests just before, and a picture of the screen. An agent
building the app reads each comment, replies, asks when something is unclear, and moves it on; the
reviewer marks it done or reopens it.

It is for building a product, not for running a business: every tool runs only on a test
environment (local development, a staging client), and the host refuses each on a live one. It
requires no other pack and knows nothing of what the screens are about.

## Concepts

- **Review comment** (`feedback.comment`): what is wrong (its words and a title from the first
  line), the **element's chain** of names from the screen down (ADR 1331:
  `screen:classes/weekly-classes`, `dialog:bookings.series.new`,
  `field:bookings.series.staffMember`), the screen's name and the pinned element's, where on the
  element the pin is, the address, width, theme (light or dark), platform (web or phone), the role
  the reviewer was signed in with, who made it, the last 20 console errors and failed requests,
  and the picture: a record file that belongs to the comment (its `screenshot` field, ADR 0834).
- **States of a comment**: open, seen, working on it, fixed (with what changed) and done. Reopening
  sends any comment back to open.
- **Reply** (`feedback.reply`): one message in a comment's thread: what was said, by whom, whether
  it came from an agent, whether it **asks** the reviewer a question, whether it **answers** one,
  and the state it moved the comment to.
- **Waiting for you**: a comment whose latest reply asks, and is not done, waits for the reviewer
  until a person replies.

## How the pieces fit

The rules are the host's. The states are declared moves (ADR 0425): fixed requires what changed,
and done is made only by `commentDone`, a person's own tool (`humanOnly`, ADR 0512), so the
assistant and MCP clients are refused and no record write makes the move (ADR 0513). What a comment
and a reply say is written by the tools only (`readOnly`). Every tool needs `feedback:review`, a
restricted permission (ADR 0625): admins hold it, and staff an admin grants it to. Every tool is
`testOnly` (ADR 1332). `commentWait` is a read the host waits on (ADR 1332): the host runs it again
every two seconds until something has changed or 60 seconds pass.

The picture is a record file attached to its comment. `commentAdd` takes only the reviewer's own
upload, not yet attached to anything; the host refuses any other. Whoever may read the comment is
served the picture at `/api/files/<id>`; a comment in the Trash serves nothing. An agent reads the
picture's bytes with the core operation `file.read`, on a test environment only, and every read is
in the audit log. The picture goes when the comment is erased or Feedback's data is dropped.

Each comment records its last change (added, moved, replied to, answered), when, and whether an
agent made it, so whoever waits hears of a person's changes and not their own.

## Main flows

- **Comment.** Review mode calls `commentAdd` with the words, the element's chain, the pin, the
  screen's details, the recent errors and the picture's record file. It starts open.
- **Work on it.** An agent waits with `commentWait`, reads a comment with `commentGet` and its
  picture with `file.read` (`cos review show` saves it in `.cos/review/pictures/`), moves it to
  seen and working on it with `commentMove`, and to fixed with words saying what changed, which
  also reply in the thread.
- **Ask.** The agent calls `replyAdd` with `asks: true`; the comment waits for the reviewer. The
  reviewer's reply answers it, and `commentWait` hands the answer to the agent.
- **Finish.** The reviewer marks it done with `commentDone`, or reopens it with `commentMove` to
  open.

## What is built

Stage 105 step 2: the two objects, the seven tools, the permission, the test-environment rule and
the wait. Review mode on the web (step 3) calls these tools. `cos review` and its Claude Code
hooks (step 4) call them over the host's `/mcp`, as an agent: its replies are an agent's, and it
cannot mark a comment done (ADR 1332, amended). The picture is a record file that belongs to the
comment, and an agent on a test environment reads it with `file.read` (ADR 0834, amended
2026-12-16).


## Reference

Generated from the code:

- [Data model](/packs/feedback/data-model/)
- [Operations and tools](/packs/feedback/tools/)
- [Permissions and roles](/packs/feedback/permissions/)
- [Screens](/packs/feedback/screens/)
- [Messages](/packs/feedback/messages/)
- [Settings](/packs/feedback/settings/)
- [Decisions](/packs/feedback/decisions/)

The specification is stage 105's, [105-review-on-the-real-screen.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/105-review-on-the-real-screen.md).

This page is [feedback/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/feedback/docs/overview.md), written by hand beside the code.
