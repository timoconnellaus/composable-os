---
name: design-screens
description: Design a new screen or a redesign with the owner, one topic at a time - visual options in a kim interview drawn in the real theme and shell at 1280 and 390, the owner's pushback fixed at once, a running mockup that carries every decision and a plan file from the first round; then, once the design is locked, the docs, the mockups the owner agreed, the build by Opus agents and the built screens shown beside the mockups. Use when asked to design, redesign or rethink a screen, a page or a set of screens in Composable OS.
---

# Design screens with the owner

Describes extension contract version 1. Nothing here depends on it: the line is for the skills
check.

## When to use it

The owner wants a screen designed or redesigned: a new page, a builder, a flow across several
screens. It starts from an agreed PRD
([`write-prd`](../write-prd/SKILL.md)), unless `AGENTS.md` (How a feature is built) says the work
needs none. The design is worked out with the owner before any spec or code. This is the process
that designed the class program builder (stage 93 step 21, ADR 1300); read its plan
(`.kim/plans/2026-12-13-class-program-builder.md`) and its mockups (`.kim/mockups/class-builder-*`)
to see the result.

Small details inside a locked design (a spacing, a label, which icon) are not a design round:
decide them, show the result, and carry on.

## Before the first round

1. **Read** the PRD, whose words the screens use, [`.kim/design-rules/rules.md`](../../.kim/design-rules/rules.md) and the
   corrections so far (`kim corrections`), [`docs/ui-rules.md`](../../docs/ui-rules.md),
   [`docs/screen-standards.md`](../../docs/screen-standards.md),
   [`docs/screen-patterns.md`](../../docs/screen-patterns.md),
   [`design/README.md`](../../design/README.md) and the product skill (`product-gym`,
   `product-tradies`).
2. **List the topics** in the order the owner gives them. When they name none, start from what a
   person does first on the screen. One topic per round, agreed before the next. When a round shows
   the PRD is wrong, settle that with the owner and change the PRD first.
3. **Start the plan file** (`kim plan <session> --file plan.md`) and keep a copy in the
   scratchpad. It holds every decision, its reason and what is still open. A summarised
   conversation loses the plan; the file does not.
4. **Build the mockup base once:** the product's real theme (the Gym theme for Gym, not the
   default), the library's roles and tokens (not invented colours), the real app shell (side menu,
   header) and the product's real data (the gym's classes, exercises and names, not lorem or
   random names). Every option in every round starts from this base. Each mockup works at 1280
   and at 390 wide, as a real responsive page; never a drawn phone bezel.

## A round

1. **Draw two to four options** for the one topic, as separate mockups
   (`kim artifact add … --description`), and ask one question with `optionArtifacts`. Set
   `default` to the option you recommend and say why in `recommendation`. Use live controls
   (`optionValues`, `data-kim-*`, CSS variables) for small variants within one option, not a
   mockup each.
2. **Check each mockup before showing it:** screenshot it at 1280 and at 390
   (`kim artifact screenshot`, `--width 390`) and look at it zoomed in. Text that wraps badly,
   overlaps, cut-off rows or a hidden part fails the check; fix it first. Then
   compare it with the design rules and every correction (`kim compare`), and tell the owner first
   if it departs from one.
3. **The owner's pushback is fixed at once,** in the same mockup, and screenshotted again before
   you reply. Reply in one line saying what changed. Put it on the list the same day, written as
   what holds for every design (`kim correction add`), and merge that to `main`. A mistake a
   reviewer finds, or one found on a built screen, goes on the list the same way.
4. **Delete the rejected options** (`kim question delete`, drop the artifacts) so the canvas holds
   only what is live.
5. **Fold the choice into the running mockup:** one "screen so far" mockup that carries every
   decision taken. The next round's options are drawn from it, so the owner always sees the
   design whole.
6. **Rewrite the plan** with the decision and its reason.
7. **A principle the owner states once applies everywhere:** sweep the earlier rounds' mockups
   for it and write it in the plan under its own heading. Examples: no explainer text on screens;
   no load on a class program; the trade's standard words (U39).
8. **Frame-level choices are one-line questions,** asked before you draw: which page it lives on,
   whether it replaces a screen, whether phone gets its own layout. Don't draw options for them.

## When the design is locked

Nothing below starts until the owner says the design is done. No ADR, spec amendment or code
while rounds are still running (they would have to be rewritten each round).

1. **Stop the interview,** keeping the plan and the running mockup (`kim design keep`, then
   `kim session stop`), so they land in `.kim/plans/` and `.kim/mockups/`.
2. **Run the retro** ([`retro`](../retro/SKILL.md)) in this session, so what the rounds taught is
   fixed before the build. Tick both lines: `pnpm epic done <number> 3 <link to the mockups>`, then
   line 4 with the retro's link. The rest is a new session, which starts from the PRD, the plan and
   the mockups.
3. **Write the docs:** an ADR for the decisions, the stage spec with its acceptance criteria and
   its `PRD:` and `Screens:` lines (CONTRIBUTING.md, Working in parallel), `CONTEXT.md` for new words and `docs/architecture.md` when the shape changed. Run
   them through `avoid-ai-writing`.
4. **The agreed mockups are the design** (ADRs 1770 and 1830). The screens are written by hand from
   the shared parts to match them, each view's file says which mockup it was agreed in, and the PR
   shows each built screen beside its mockup.
5. **Build with Opus agents,** in this order:
   - **The data first:** layout, operations, pure client logic and their tests. Its acceptance
     criteria include the rules the host enforces (ADRs 0401, 0404), not only what the screen
     does, and each role's permissions on every new object.
   - **Then the shared parts** the screens use, as components in the library and the pack.
   - **Then the screens,** one agent per group of screens.

   Each brief names the mockups to match, the seeded data to use (the mockups' own data), the
   product's theme, the real shell, and asks for screenshots of each built screen beside its
   mockup at 1280 and 390. Agents take turns on heavy commands (`/Users/tim/.cos/heavy`) and run no
   subagents.
6. **Check the built screens yourself** before showing them: each screenshot beside its mockup, the
   theme, the data and every principle from the plan. Send back what differs.
7. **Show the owner** the built screens beside the mockups and ask whether they pass. Only then
   open the PR, naming the UI rules applied and each screen's kind.
8. **Review it** ([`review-build`](../review-build/SKILL.md)), and tick lines 5 to 7 as each is true.
   Once it is deployed, a retro closes the back end too.

## Rules

- One topic per round, in the owner's order.
- Every option drawn in the real theme, shell and data, at 1280 and 390, checked by screenshot
  before it is shown.
- Pushback fixed at once; rejected options deleted; one running mockup carries every decision.
- The plan file is kept from round one and rewritten each round.
- No docs until the design is locked; no build until the mockups are agreed.
- Small details: decide, show, carry on. Don't ask the owner to pick each one.
- No explainer text on any screen or mockup.

## The check

Before the PR: every acceptance criterion in the spec met; the
pack's `pnpm cos ext check` and `pnpm cos ext test` pass; `pnpm lint`, `pnpm typecheck` and the
area's e2e journey pass; and the owner has passed the built screens against the mockups.
