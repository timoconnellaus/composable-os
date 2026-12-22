# Stage 128: Setup that depends on an answer

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Product setup, Setup
wizard, Seed record, Demo data), ADRs
[1160](../adr/1160-a-product-holds-its-whole-composition.md) (a product holds its whole
composition), [1161](../adr/1161-product-setup-as-built.md) (setup at install, as built),
[0167](../adr/0167-first-run-setup-wizard.md) (the first-run wizard) and
[1480](../adr/1480-setup-that-depends-on-an-answer.md) (the decisions this stage proposes); stage
[91](91-product-composition.md) (Parts B and C); code: `products/src/setup.ts`,
`products/src/setup-check.ts`, `packages/core/src/extensions/product-setup.ts`,
`packages/core/src/operations/setup.ts`, `apps/app/src/routes/_app/setup.tsx`.

Status: **draft, not agreed.** Design only (the owner's request of 2026-12-22, piece 9). Nothing
here is built and build must not start: the owner has not agreed the spec, the questions at the
end are open, and the screens are mock-ups, not agreed frames.

## Goal

A product's setup is one fixed list today: every business on the product starts with the same
set-up records and settings. Some of what a business should start with depends on a fact only the
business knows. A trades business that does plumbing needs plumbing's visit types; one that takes
work orders from real estate agencies needs the stages those go through; one that keeps no stock
needs no stock places. Today the product has two bad choices: give everyone everything (and each
business deletes what is not theirs), or give no one anything (and each business types it in).

After this stage a product can ask a new business a few questions, once, and each answer decides
which of its setup entries run:

```ts
// products/<id>/setup.ts
export const questions = [
  { key: "trades", kind: "many", options: ["plumbing", "gas", "electrical", "aircon"] },
  { key: "agencies", kind: "yesNo" },
  { key: "stock", kind: "yesNo" },
  {
    key: "stockPlaces",
    kind: "one",
    options: ["warehouse", "vans", "both"],
    when: { question: "stock", is: true },
  },
] as const satisfies readonly SetupQuestion[];

export const setup = [
  { key: "pipeline:jobs", record: { object: "jobs.pipeline", values: { name: "Jobs" } } },
  {
    key: "visittype:hot-water",
    when: { question: "trades", is: "plumbing" },
    record: { object: "jobs.visittype", values: { name: "Hot water service" } },
  },
  {
    key: "pipeline:work-orders",
    when: { question: "agencies", is: true },
    record: { object: "jobs.pipeline", values: { name: "Work orders" } },
  },
] as const satisfies readonly SetupEntry[];
```

The questions, options and records above are examples. Tradies has no packs agreed, so its real
questions are decided when its setup is written. The gym and the CRM declare no questions and
nothing about them changes.

## What exists today (from the code, `main` at 2026-12-22)

- **Product setup** (`products/src/setup.ts`, ADR 1160): entries of three kinds (`record`,
  `settings`, `call`), each with a `key` kept for ever and an optional `upgrade`. No entry is
  conditional.
- **The run** (`runProductSetup`, ADR 1161): by the host as the system user, after the packs
  install, with no person present. One row per entry in the client's ledger
  (`core_product_setup`), with a state. An entry needing a pack the client lacks is `skipped` with
  the reason `pack-missing`, and runs at the first run after that pack is installed. So the ledger
  already holds an entry that waits for a fact and runs when the fact arrives.
- **New or running** is decided once, before the packs install (the `$start` row). A new business
  becomes running when its first run finishes with nothing failed, which is before anyone has
  signed in.
- **The setup wizard** (`/setup`, ADR 0167) is core's and the same for every product: account,
  organisation, AI, approval policy, connect or import, sample data. Its operations (`setup.*`)
  only track progress. It asks the product nothing, and product setup may not call it
  (`SETUP_NEVER_AREAS`).
- **The check** (`checkProduct`, `checkHistory`, `products/released.json`) holds every entry to
  what the release's packs offer, keeps every released key, and dry-runs the list.
- **A product's words**: `Product.words` exists and is empty (ADR 0980 decision 5 is piece 1 of
  the same request, on its own branch).

## The design

### Part A: questions

A product lists its **setup questions** beside its setup, in `products/<id>/setup.ts`, and names
them on `Product` as `questions`. A question is data:

| Field | What it holds |
| --- | --- |
| `key` | Its name for ever, as an entry's key is. `released.json` keeps it |
| `kind` | `yesNo`, `one` (pick one option) or `many` (pick any number, including none) |
| `options` | For `one` and `many`: option keys, each kept for ever once released |
| `when` | Optional. Ask it only when an earlier question's answer matches (Part B) |
| `default` | Optional. The option shown already picked. Never applied without a person |

A question holds no words. Its wording and each option's label are the product's messages, by
key: `setup.<question>.ask`, `setup.<question>.<option>`, and `setup.title` for the step's name.
They are words a person reads, so they follow the wording rules where they live (U38, U41).

A question picks from options. It never takes typed text or a number: a name or a price belongs
on the record, where the business can change it, and an entry whose values differ per business
could not be compared with what the product shipped (ADR 1161 decision 3).

### Part B: `when`

An entry, or a question, may carry one condition:

```ts
type SetupWhen = { question: string; is: string | boolean };
```

- For `yesNo`, `is` is `true` or `false`.
- For `one`, `is` is an option key and matches when that option is the answer.
- For `many`, `is` is an option key and matches when it is among those picked.

One condition, with no `and`, `or` or `not`. An entry two answers decide is written under a
follow-up question (a question with its own `when`), which keeps every branch something the
person saw and answered.

### Part C: the answer, and when an entry runs

1. **At install nothing changes for unconditional entries.** An entry with a `when` whose question
   has no answer is `skipped` with the reason `unanswered: <question>`. It does not fail and does
   not hold back the install record.
2. **Each question gets a ledger row** at the product's first run on a client: kind `answer`, key
   `$answer:<question>`, state `new` or `running` as the business was at that run (the `$start`
   row's answer). That row keeps whether the question reached the business when it was new, so
   the fact survives the business becoming running a moment later.
3. **A person answers** in the wizard's product step, or later in Settings (Part D), through one
   operation, `productSetup.answer`. It writes the answers to those rows (who, when, the value),
   then runs the product's setup again. The run is the one that exists: the host calls each
   entry's operation as the system user, audited as `product-setup` with the entry's key, and now
   also with the admin who answered.
4. **Which entries an answer starts:**
   - the question reached the business **new**: every entry whose `when` now matches;
   - the question reached it **running** (a release added the question later, or the business was
     moved or imported): only the matching entries marked `upgrade`, as for any new entry.
5. **An entry runs once.** An entry whose `when` does not match is `skipped` with the reason
   `answer: <question>`. Changing an answer later runs the entries that now match and were
   skipped. What an earlier answer made is left where it is (state `kept`), because the business
   may be using it. Setup makes and sets things; it never removes them (`setupRefusal`).
6. **A question with a `when`** is asked only when its condition matches; otherwise its entries
   stay `skipped` with the first question named as the reason.
7. **A failed entry** is retried as today, and the person is told which things were not set up.

### Part D: where a person answers

Two places, both drawn in the mock-ups below.

- **The wizard.** A product with questions adds one step after Organisation, named by the
  product (`setup.title`). It shows every question, a follow-up appearing under the answer that
  asks for it. Continue saves the answers and sets up what they ask for before the next step, so
  the sample data step and the first day see the business as it will be. Back and a different
  answer follow rule 5. Skip leaves the questions unanswered.
- **Settings.** The same questions with their answers, where the wizard is reopened today
  (Settings → Your business → General). An unanswered question says so. Changing an answer shows
  what will be added before it is saved, and that nothing is removed (S3).

Neither is a new kind of screen: the wizard step is a step card as the others are, and the
Settings part is a section of a set-up page.

### Part E: operations

| Operation | Who | Risk | What it does |
| --- | --- | --- | --- |
| `productSetup.questions` | admins (`settings:manage`) | read | The client's product's questions in order, each one's answer if any, who gave it, and for each option what picking it would add, as counts by kind of thing |
| `productSetup.answer` | human admins (`settings:manage`), not the assistant, not MCP | write | Saves answers and runs the matching entries (Part C). Answers the same shape as the run: what was made, skipped and failed |

`productSetup.answer` is a human admin's because it stands for the business saying what it is.
It grants nothing: every entry it can start was checked when the product was released, and runs
through the same operations with the same refusals as any setup entry.

### Part F: the check

`checkProduct` and `checkHistory` grow:

- a `when` names a question declared earlier in the list, and an option that question has;
- questions form no cycle, and a question's `when` names an earlier question;
- every question decides something: at least one entry or question names each question, and a
  warning for an option nothing names;
- an entry that refers (`$ref`) to an entry with a `when` carries the same `when`;
- a question's key, kind and released options are kept for ever in `released.json`; an option is
  added freely and never removed while an entry names it;
- a released entry's `when` does not change: a different condition is a new key, as a changed
  `call` is;
- the product's message file has `setup.title` and a message for every question and option;
- the dry run covers every entry with no answers given, and again once for each option.

`when` is part of `productSetupHash`, so a release that adds or changes questions runs setup once
on every client.

### Part G: the demo, scenarios and the harness

- The demo names set-up records by `{ $setup: key }`. Where setup made nothing, the demo already
  makes the record from the entry (ADR 1160, step 6 note), so a dataset loads whatever the
  business answered.
- A dataset may name the answers it was written for (`answers`), applied through
  `productSetup.answer` before its first step on a business with none.
- `productHost(id, { answers })` gives a scenario a business that answered. A product with
  questions has a scenario for its commonest answers.

## Mock-ups

Hand-drawn pages in the Tradies theme, each a responsive page to open at 1280 and 390 wide. They
are mock-ups for the owner's review, not frames: the FigCraft frames follow his agreement
(`design/README.md`). The business and its answers are the trades sample the other Tradies
designs use.

| File | What it shows |
| --- | --- |
| [`assets/128/wizard-step.html`](assets/128/wizard-step.html) | The product's step in the wizard, with a follow-up question open |
| [`assets/128/wizard-step-saved.html`](assets/128/wizard-step-saved.html) | The next step, with the message that says what was set up |
| [`assets/128/wizard-step-failed.html`](assets/128/wizard-step-failed.html) | The step when some things could not be set up |
| [`assets/128/settings-answers.html`](assets/128/settings-answers.html) | The questions in Settings, one unanswered |
| [`assets/128/settings-change.html`](assets/128/settings-change.html) | Changing an answer: what will be added, before it is saved |

They are drawn in the light theme only. The shell around each is the Tradies staff app's, taken
from `.kim/mockups/trade/jobs-settings`, and they read their theme from `.kim/mockups/shared/`.
The AI step in the second mock-up is a placeholder for the step as it is today.

Wording check: every word on the mock-ups was read against U6, U13 and U38 to U42 and run through
`avoid-ai-writing`'s detector (no findings). The labels become the product's messages when built
and are checked again there.

## Words this adds (to `CONTEXT.md`, once agreed)

- **Setup question**: a question a product asks a business once (`products/<id>/setup.ts`),
  picked from options, whose answer decides which setup entries run. Not a form question (Forms)
  and not a wizard step (core's).
- **Setup answer**: a business's answer to a setup question, kept in its ledger
  (`core_product_setup`, kind `answer`) with who gave it.

## Out of scope

- Typed answers (text, numbers, dates) and entries that repeat per answer ("one stock place for
  each van").
- Conditions on more than one answer.
- Removing or undoing what an earlier answer set up.
- Answers given by an operator when a client is created (`cos client add`), or by the assistant.
- Questions that change `features`, the menu or which packs install. Those are the product's and
  a release's, not a first-run answer (ADR 1160 decision 5).
- The gym's setup, and any real Tradies question.
- Redrawing the wizard's other steps.

## Acceptance criteria

For the build that follows agreement.

1. A product with no questions installs, runs and upgrades exactly as before (the gym's and the
   fixture's existing tests pass unchanged).
2. The fixture product declares a `yesNo`, a `one` and a `many` question and a follow-up, with
   entries of each kind under them; `checkProduct` passes it and refuses each fault Part F lists,
   naming the entry or question.
3. On a new business, an entry with a `when` is `skipped: unanswered` after install; after
   `productSetup.answer` the matching entries are `applied`, the others `skipped: answer`, and the
   audit names the entry and the admin.
4. An entry runs once: answering again with the same values writes nothing; a changed answer adds
   the newly matching entries and leaves the earlier ones `kept`.
5. On a running business a newly shipped question starts only `upgrade` entries.
6. `productSetup.answer` refuses a member, the assistant and MCP; `productSetup.questions`
   reports each option's additions.
7. The wizard shows the product's step only for a product with questions; Continue sets up before
   the next step; a failure is shown with the things that failed and can be tried again.
8. Settings shows the questions and answers, marks an unanswered one, and says what a change
   adds before saving.
9. The demo loads on a business with any answers, and with none.
10. The screens match frames the owner agreed, at 1280 and 390, light and dark, and their words
    are the product's messages.

## Dependencies

- Stage 91 steps 1, 2, 6 and 7 (built).
- A product's own words (piece 1 of the 2026-12-22 request; ADR 0980 decision 5) for the
  questions' wording. Until it lands, the fixture's wording can sit beside its setup.
- The trades product's packs and setup, for the first real questions.
- The Settings work of the same request (pieces 4 and 6) for where the Settings part sits.

## Migrations and numbers

- One migration, numbered when built: `core_product_setup.kind` also allows `answer`.
- ADRs 1480 to 1489 and stage 128 are this piece's block (the 2026-12-22 request).

## Suggested build order

1. Questions and `when` in the product, checked: the types, `checkProduct`, `checkHistory`,
   `released.json`, the fixture.
2. The ledger and the run: the migration, answer rows, `skipped: unanswered`, the run after an
   answer, new and running.
3. The operations: `productSetup.questions` and `productSetup.answer`.
4. The demo's `answers` and the harness's.
5. The frames in FigCraft from the agreed mock-ups, then the wizard step.
6. The Settings part.
7. The compose-product notes, `CONTEXT.md`, `docs/architecture.md`, the docs site.

## Decided by this spec (open to override)

- Answers live in the product's ledger, not in `core_setup` (the wizard's own progress) and not
  in settings: they are per product, exported and imported with the client, and read by the run.
- No new ledger state: a waiting entry is `skipped` with a reason, as a pack-missing one is.
- An answer never removes anything.
- One condition per entry.
- Human admins only.

## Risks

- **A wrong answer leaves things behind.** Rule 5 keeps what was made. The Settings screen says
  so before saving, and a business deletes what it does not want as it would any record.
- **Questions multiply.** Every question is a branch to test and a screen to read. The check
  warns past five questions; a product that needs more is probably two products or a pack's
  optional part.
- **The run takes time with a person waiting.** A setup of a few dozen entries is a few dozen
  operation calls. The step shows that it is working; the build measures it and, if it is slow,
  runs it as the demo does, a part at a time.
- **Two things called setup.** The wizard is core's first-run steps, product setup is the
  product's list. This stage joins them at one step only; the words above keep them apart.

## Status

Draft, not agreed (2026-12-22). Each build step changes its own line here (CONTRIBUTING.md,
Working in parallel).

- **Step 1** — not built — needs: the owner's agreement to this spec — Questions and `when` in
  the product, checked

- **Step 2** — not built — needs: step 1 — The ledger and the run

- **Step 3** — not built — needs: step 2 — The operations

- **Step 4** — not built — needs: step 3 — The demo's answers and the harness's

- **Step 5** — not built — needs: step 3, the owner's agreement to the frames — The wizard step

- **Step 6** — not built — needs: step 3, the owner's agreement to the frames, where Settings
  puts it (pieces 4 and 6) — The Settings part

- **Step 7** — not built — needs: step 5, step 6 — Notes, `CONTEXT.md`, the architecture and the
  docs site

## Pick-up note (2026-12-22)

Branch `cloud/conditional-setup-step`, from `main` at 52f9f61. It holds this spec, ADR 1480
(proposed) and five mock-ups under `docs/stages/assets/128/`. It leaves product code, migrations,
`CONTEXT.md`, `docs/architecture.md` and the roadmap alone: the design is not agreed, and other
branches of the same request edit those files. Next: the owner answers the questions below, the
spec and ADR are corrected to his answers and marked agreed, then the frames are drawn.

## Questions for the owner

1. **Does an answer ever remove anything?** The spec says no: changing an answer only adds, and
   what the earlier answer made stays. The other choice is to remove what is still untouched.
   Recommended: never remove.
2. **Is one condition per entry enough?** The spec allows one, with follow-up questions for
   anything finer. Recommended: yes, until a real product needs more.
3. **May the assistant or an operator answer for the business?** The spec says a human admin
   only. An operator answering at `cos client add` would let a business open already set up.
   Recommended: human only now; the operator's answers as a later step if the first customer's
   setup wants it.
4. **Where do the answers sit in Settings?** The spec puts them on Settings → Your business →
   General, beside "run setup again". Pieces 4 and 6 are moving Settings, so this follows them.
5. **Should a skipped wizard nudge?** Today a skipped wizard is silent. With unanswered questions
   the business may be missing its starting records. The mock-ups show them in Settings only.
   An item on Today is the other choice.
