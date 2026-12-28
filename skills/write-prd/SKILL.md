---
name: write-prd
description: Write a PRD (requirements document) with the owner before any screen or code - what people need to do and the words we use, in plain business language, settled one question at a time and kept in docs/prds. Use when starting a new feature in Composable OS, when an existing part of the application is redone, or when asked for a PRD, requirements or what a feature should do.
---

# Write a PRD with the owner

Describes extension contract version 1. Nothing here depends on it: the line is for the skills
check.

The first step of a feature (ADR 2910). The screens are designed from it
([`design-screens`](../design-screens/SKILL.md)), so nothing is drawn until it is agreed.
`AGENTS.md` (How a feature is built) says which work needs one.

## Steps

1. **Find or open the epic:** one issue for the feature or part, labelled `epic: prd`. Then read
   what is there: the product skill, the domain brief (`docs/domains/`), the words in
   `CONTEXT.md`, and the PRDs and stage specs the feature touches. See how two or three established
   products do it, so the owner is asked only about real choices, never how the trade works.
2. **For a part already built, use it first.** Run it and go through it as each person who uses it,
   on a computer and a phone. List what it does, what is wrong and what is missing, and show the
   owner that list before the first question. The PRD then says what the part should do, including
   what it already does right. A fault that hurts somebody now is fixed at once, without waiting.
3. **Settle it with the owner one question at a time** (the `interviewer` skill). Give each question
   the answer you recommend and why. Follow each answer through before the next: what happens when
   the answer is no, when two things clash, when it is undone.
4. **Write it as you go,** from the template, in plain business language. No screens, buttons,
   tables, operations or code. When a sentence needs one of those to make sense, the need under it
   has not been found yet.
5. **Read it as a stranger would:** each person's job from start to finish, each word meaning one
   thing. Run it through `avoid-ai-writing`. Take out anything private: the repository is public.
6. **The owner agrees the whole of it.** Only then set its status to agreed, put it in `docs/prds/`
   and merge it. New words go in `CONTEXT.md`. Link it from the epic.
7. **Run the retro** ([`retro`](../retro/SKILL.md)) in the same session, on the decisions the owner
   had to correct. Then move the epic to `epic: screens`.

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
"spec agreed" until the PRD it names is agreed. The pull request's
"Names its issue" check fails a PRD whose epic is not an open issue with an `epic:` label.
