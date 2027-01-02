---
name: write-prd
description: Write a PRD (requirements document) with the owner before any screen or code - what people need to do and the words we use, in plain business language, settled one question at a time and kept private until the owner says otherwise. Use when starting a new feature in Composable OS, when an existing part of the application is redone, or when asked for a PRD, requirements or what a feature should do.
---

# Write a PRD with the owner

Describes extension contract version 1. Nothing here depends on it: the line is for the skills
check.

The first step of a feature (ADR 2910). The screens are designed from it
([`design-screens`](../design-screens/SKILL.md)), so nothing is drawn until it is agreed.

## Which work needs one

- **Needs one:** work that gives people something new to do, or changes how something they do works.
- **Needs none:** a bug fix, which makes the thing do what was agreed (an urgent one goes ahead at
  once; its issue has the label `bug`); a small change inside what was agreed, such as a label, a
  spacing or a default; and maintenance: upgrades, speed, refactors, tests, docs, infrastructure.
- **In doubt:** does the owner have to decide anything about what people can do? Then it needs one.
- **Work with no epic** carries on as it began. Once a part has an epic, what has not been started
  under it waits for its PRD, even if a spec for it was agreed before. An issue under an epic that
  needs no PRD (maintenance, or work already being built when the epic opened) has the label
  `no-prd`, and its description says why. "Names its issue" fails any other pull request under an
  epic whose PRD is not agreed, unless it changes only documents.

## Steps

1. **Find or open the epic** (`pnpm epic list`, `pnpm epic new "<name>" "<what it covers>"`), and
   say its PRD has begun: `pnpm epic start <number>`. Put its open issues under it:
   `pnpm epic add <number> <issue>`. Then read
   what is there: the product skill, the domain brief (`docs/domains/`), the words in
   `CONTEXT.md`, and the PRDs and stage specs the feature touches. See how two or three established
   products do it, so the owner is asked only about real choices, never how the trade works.
2. **For a part already built, use it first.** Run it and go through it as each person who uses it,
   on a computer and a phone. List what it does, what is wrong and what is missing, and show the
   owner that list before the first question. The PRD then says what the part should do, including
   what it already does right. A fault that hurts somebody now is fixed at once, without waiting.
3. **Settle it with the owner one question at a time** (the `interviewer` skill). Give each question
   the answer you recommend and why. Follow each answer through before the next: what happens when
   the answer is no, when two things clash, when it is undone. While the epic waits for the owner,
   say what for: `pnpm epic waits <number> "Answer the PRD questions"`.
4. **Write it as you go,** from the template, in a private document shared with the owner, in plain
   business language. No screens, buttons,
   tables, operations or code. When a sentence needs one of those to make sense, the need under it
   has not been found yet.
5. **Read it as a stranger would:** each person's job from start to finish, each word meaning one
   thing. Run it through `avoid-ai-writing`. Take out anything private: the repository is public.
6. **The owner agrees the whole of it.** When the PRD was written from screens already agreed, first
   give the owner a list of everything in it that goes beyond those screens. Only then set its status to agreed, put its new words in
   `CONTEXT.md` and tick the line with a link to it: `pnpm epic done <number> 1 <link>`.
   **It stays in the private document.** The owner has not said that agreed PRDs can be public, so
   none goes in `docs/prds/`, an issue or a pull request until they do (`docs/prds/README.md`;
   `pnpm lint` refuses one). The link is in a public issue: check that it opens only for the owner.
7. **Run the retro** ([`retro`](../retro/SKILL.md)) in the same session, on the decisions the owner
   had to correct. Its line moves the epic to its screens.

Building sometimes shows that the PRD was wrong. It can change then, but it is never skipped: settle
it with the owner and change the PRD first, with a dated note under Changes, then the work.

## Template

```markdown
# PRD: <Feature>

Epic: #<its issue>

Status: **draft, not agreed**

<!-- Once the owner agrees: Status: **PRD agreed (owner, YYYY-MM-DD)** -->

## Why

What people can't do today, or do badly, and what is better once this is there.

## Who it is for

Each person who uses it, and what they are trying to get done.

## The words we use

Each word and the one thing it means.

## What people need to do

One heading for each job. Under it, numbered sentences a person could check: what they can do, what
happens then, and what happens when it goes wrong or somebody changes their mind.

## Rules

What is always true, who may do what, and what a business can change for itself.

## Not in this

What was left out, and why.

## Changes

Dated, once agreed.
```

## The check

`pnpm lint` reads the title, the epic and the status (`scripts/rules/process.mjs`). A stage spec cannot say
"spec agreed" until it names an agreed PRD, or the epic of one kept private (`PRD: epic #12`). The
pull request's "Names its issue" check asks GitHub whether that epic's PRD line is ticked, and fails
a PRD in `docs/prds/` whose epic is not an open issue with an `epic:` label.
