# Stage 82: Rules, automations and pipelines

Read first: [`AGENTS.md`](../../AGENTS.md), ADRs
[1020](../adr/1020-rules-automations-a-business-edits-and-pipelines.md) (the decisions this stage
builds, accepted), [0800](../adr/0800-journeys-as-a-host-primitive.md) (journeys),
[0802](../adr/0802-journey-signals-declared-by-shipped-packs-recorded-in-the-write.md) (signals),
[0130](../adr/0130-automation-runtime.md) (the automation runtime),
[0675](../adr/0675-consent-to-be-contacted.md) and
[0678](../adr/0678-every-sender-asks-the-consent-register.md) (consent),
[0676](../adr/0676-quiet-hours-and-urgent-messages.md) (quiet hours),
[0590](../adr/0590-routine-mail.md) (routine mail), [0870](../adr/0870-todays-items-and-the-today-items-declaration.md)
and [0874](../adr/0874-today-get-the-host-items-and-a-pack-roles-today.md) (Today),
[1000](../adr/1000-places-and-presets-how-a-business-sees-the-admin.md) (places) and
[1002](../adr/1002-products-built-once-added-to-or-bespoke.md) (products); stages
[53](53-journeys.md) (Journeys, half built), [30](30-notifications.md), [29](29-forms.md),
[79](79-places-and-presets.md) and [81](81-products.md); code: `packages/core/src/journeys/`,
`packages/core/src/operations/journey.ts`, `packages/sdk/src/journey-signals.ts`,
`packages/core/src/contact/`, `packages/core/src/today/`, `packages/sdk/src/automation.ts`,
`apps/runner/src/automations/`, `packs/deals/index.ts`, `packs/lifecycle/index.ts`,
`packs/forms/index.ts`, `packs/memberships/index.ts`, `packs/bookings/index.ts`,
`packs/leads/tools.ts`, `packages/presets/src/gym.ts`, `packages/presets/src/crm.ts`,
`hosts/crm/host.ts`.

Status: **spec agreed (owner, 2026-12-01)**. He agreed the plan in that day's interview, then the
spec itself ("are the three specs agreed so building can start?": "Yes"). His answer on Lifecycle
changed the Pipelines pack and added step 12; the spec's five questions were decided by the
coordinator and are under "Decided by this spec".

## Goal

A gym sees who needs attention and acts on it, with three pieces it edits itself. **Rules** name
facts about a person (At risk, New, Lapsed, or the gym's own), built from measures the packs
offer. **Automations** say what happens: when something happens, if conditions hold, then do
things in order (a nudge on Today, add to a pipeline, send a message, wait, give someone a task).
**Pipelines** are boards people work by hand, with the gym's own stages. The gym product ships a
starting set (an At risk rule and automation, a Check-in and an Enquiries pipeline, three emails
on and a win-back off) that each gym edits or deletes. Every automatic message passes the host's
guard rails: consent for marketing, an unsubscribe, a cap per person, quiet hours.

## What exists today (from the code, `main` at 2026-12-01)

- **Journeys are half built, and they are most of this stage's engine** (stage 53, ADR 0800).
  `core_journey`, `core_journey_version` (never changed, a trigger), `core_journey_entry` (one live
  entry per Person per journey; `next_at` with an index on `state, next_at` for a tick) and
  `core_journey_step_log` (migration `1170_journeys.sql`). The document
  (`packages/core/src/journeys/definition.ts`): an entry rule (`signal`, `quiet`, `birthday`,
  `manual`), up to 5 conditions (`liveMembership`, `signalSinceEntry`, `promotionalConsent`), exit
  signals, a re-entry rule, and steps `send` (email only), `wait`, `branch`, `task`, `end`; at most
  20 steps, 8 messages, 10 branches. Operations `journey.*` (`operations/journey.ts`), permissions
  `journeys:read`, `journeys:manage`, `journeys:publish`; publish is the approval of the wording;
  an AI may draft and ask, a person publishes. Settings (`journeys/settings.ts`): `sendOnOwn` off
  by default, `JOURNEY_WEEK_CAP = 3`, `JOURNEY_DAY_CAP = 1`, a reply-to allow-list. **Not built:**
  the engine (step 4: no tick, no scan, nothing sends; "journey" appears nowhere in `apps/runner`)
  and the screens (step 5). Four starter journeys are seeded as drafts by migration 1170 into every
  database, the CRM's included.
- **Signals** (stage 53 step 2, ADR 0802): `journeySignals` in a shipped pack's manifest
  (`packages/sdk/src/journey-signals.ts`); `core_person_signal` keeps, per Person and signal, the
  **last time only** (no count), written in the write's own batch (`journeys/signals.ts`, called
  from `pipeline.ts`). Declared: Memberships `started`, `joined`, `ended`, `trialEnded`,
  `passStarted`; Bookings `booked`, `attended`; Ticketing `ticketBought`, `checkedIn`.
- **Code automations** (ADR 0130): declared in a pack's manifest (`defineAutomation`,
  `packages/sdk/src/automation.ts`: triggers `record`, `fieldChanged`, `schedule`, `dateRelative`,
  `manual`, `approvalDecided`, `webhook`, `syncEvent`; conditions as a `ViewFilter`; steps declaring
  what they read, write, notify and call; a `run` function in code). One Cloudflare Workflow per run
  (`apps/runner/src/automations/workflow.ts`, `MAX_ADVANCES = 200`); rails in
  `packages/core/src/automations/types.ts` (cascade depth 3, 500 runs per root event, 60 runs a
  minute). Runs in `core_automation_runs` (migration 0130). Staff can only switch one on or off,
  run, retry, replay or cancel it (`operations/automation.ts`): **there is no `automation.create` or
  `automation.update`**; the only automation kept as data is an assistant routine (`scope =
  'personal'`). Screens: `/automations` and `/automations/$id`. Under Balanced every email a code
  automation sends is an outbound action a person approves.
- **No measures and no rules.** Nothing counts visits per person, keeps a person's usual visits, or
  counts failed payments: a failed payment tells staff "attempt N" from the provider's count
  (`packages/core/src/subscriptions/events.ts:366`) and `core_subscription.failing_since` is set,
  but no counter is kept. No sign-up facts exist (no experience, goal or injury field anywhere).
  Saved views (`core_views`, `operations/view.ts`) and the list filter (`packages/core/src/filter.ts`,
  over `rec_person` fields) filter on fields, not on facts derived from activity.
- **Pipelines.** Deals has pipelines and stages as records (`deals.pipeline`, `deals.stage` with
  `type` open, won, lost), the `stages` behaviour (`packages/core/src/records/transitions.ts`), a
  board grouped by the `stage` relation (`apps/app/src/components/views/board-view.tsx`,
  `board-choices.ts`), an owner, and several pipelines. Lifecycle is one `select` field on a person
  (`lifecycle.lifecycleStage`, eight fixed HubSpot stages, in `x_lifecycle_person`), a board view
  grouped by it, and one automation that stamps the date; nothing moves a stage except Leads'
  `convert`. A field gives a person one stage, so a person cannot be on two Lifecycle boards. The
  gym product has neither Deals nor Lifecycle (`packages/presets/src/gym.ts` covers 12 packs).
- **Enquiries.** No enquiry object exists. Forms (stage 29) has forms of kind `enquiry`,
  `sign-up`, `survey`, `feedback` and `staff`, public submission (`intake.submit`) and a submission
  inbox (new, in hand, done, spam); "also make a record" from a form is not built. Leads
  (`leads.lead`) is the CRM's, requires Deals and has no form behind it. Ticketing's `ticketBought`
  signal exists. The shared inbox (stage 36) is specced, not built.
- **Consent and unsubscribe exist** (stage 30 step 5, ADRs 0675 and 0678,
  `packages/core/src/contact/`): purposes `account`, `follow_up`, `news_and_offers` (only the last
  needs a recorded yes, never for a child); `contactDecision` refuses with `off`, `no_consent`,
  `stopped`, `suppressed`, `child` and others; a stop link and the public `contact.stop`; a member
  sets their choices in My account. **Missing:** a ticked marketing line on a form stays on the
  submission (`recordFromForm` exists in `contact/register.ts` and nothing calls it), so a sign-up's
  yes never reaches the register.
- **Quiet hours** are a routine setting (`routine-mail/quiet.ts`, 21:00 to 07:00 by default),
  applied to texts and pushes only. **A cap per person across every source** does not exist: each
  sender has its own (routine mail 20 a day per mailbox, texts 5 a day, journeys 3 a week).
- **Routine mail** (ADR 0590): the packs' fixed words, sent without approval; no pack declares a
  welcome, trial follow-up, enquiry follow-up or win-back. A gym cannot edit routine words (stage 30
  step 6, not built).
- **Today** (stages 60 and 79): `/` is Today for every account (host numbers, the person's tasks
  due today, what waits for them, checklists). Packs may declare `todayItems` (numbers with an
  attention threshold); none does. Nothing like a nudge about one person exists.
- **Tasks** (`core_task`): a title, notes, due date, one assignee (`core_user`) or none, linked to
  any records (`core_task_links`).
- **Durable waits** today are Workflow sleeps (code automations) or rows with `next_at` read by the
  one minute cron (`apps/runner/src/index.ts`, `minuteTick`; on the shared host it fans out per
  client).

## Decided by the owner (2026-12-01)

The plan agreed in the interview:

1. **No built-in journey.** Three pieces, and a gym edits all three: rules, automations,
   pipelines. No built-in "before joining / after joining" split.
2. **Rules** are named facts about a person, built in an editor from measures the packs offer,
   joined with all or any. A preview shows who matches before saving; every match shows its
   reason. No free-form formulas.
3. **Automations:** When (something happened), If (conditions), Then (actions in order: a nudge on
   Today, add to a pipeline, send a message, wait, give someone a task). "What happens when someone
   is at risk is just a rule too."
4. **Pipelines:** boards people work by hand, with the gym's own stages. A person can be in
   several. Automations put people in ("a pipeline for someone that buys an event ticket").
5. **The product supplies** the Whens, Ifs, Thens and measures (from the packs), and a starting
   set a gym edits or deletes.
6. **The shipped At risk rule:** any of: no visit in 14 days; visits in the last 2 weeks under half
   their own usual; 2 payments failed.
7. **The shipped At risk automation:** a nudge on Today and into the Check-in pipeline; a person
   sends the message.
8. **Shipped emails, switched on:** a welcome series for a new member, a trial follow-up, an
   enquiry follow-up. Win-back is shipped switched off.
9. **Enquiries:** every source is an option: the website form, a message, a phone call or walk-in a
   person types in, an event ticket. Each is a When an automation can start from.
10. **No personas for now.** A few sign-up facts (experience, goal, classes or private, injury) are
    conditions. A judgement by a model can become a measure later.
11. **Guard rails on automatic messages, built in:** marketing only to people who agreed, with an
    unsubscribe; a cap per person across all automations; quiet hours; before switching on, who it
    would have messaged in the last month; per automation, send or put the draft on Today for a
    person to send.

His answer when he agreed the spec (2026-12-01):

12. **Lifecycle is a pipeline: one mechanism, not two.** He asked "Is lifecycle a subset of a
    pipeline?" and agreed that it is. The Pipelines pack is built so it can express Lifecycle: a
    pipeline can be marked "everyone is on this", and "is on pipeline X at stage Y" is a condition
    in rules and in list filters, as the stage field is today. Lifecycle is dropped from the gym
    product now (the gym preset does not use it today; only the CRM's does). The CRM's Lifecycle
    becomes a pipeline the CRM product ships, with its data carried over, and the separate
    Lifecycle pack is retired: the last step of this stage (step 12).

## The design in one page

```
 packs declare (code)                 host keeps (per client)                 the gym edits (data)
 ─────────────────────                ───────────────────────                 ────────────────────
 signals   bookings.attended  ──────▶ core_person_signal (last time)
           memberships.joined         core_person_tally  (per day, counted)
 measures  daysSinceVisit     ──────▶ rule compiler: one set query per rule ◀── Rule: who + all/any
           visitsIn(14d)                    │  daily, and for people a write touched
           usualPerWeek                     ▼
           failedInARow               core_rule_match (person, since, reason) ──▶ chip, Members filter
           signUpAnswer                     │ starts / stops matching
 Whens     signals, rule changes ──────────▶│
 Thens     pipelines.addCard  ──────▶ the automation engine (journeys, widened) ◀── Automation:
           (host: send, wait,               minute tick over entries (next_at)       When / If / Then
            task, nudge)                    send decision = the guard rails           send or draft
                                            │
                                            ├─▶ core_nudge ─────▶ Today "To follow up"
                                            ├─▶ pipelines.card ─▶ Members → Pipelines board
                                            └─▶ routine message row ─▶ email (consent, cap, quiet)
```

- **A measure** is a figure about a person that a pack declares: days since a signal, how many
  times a signal happened in a window, a person's own usual rate, a record's state, a sign-up
  answer, a figure the host keeps. The host keeps what a measure needs in the write's own batch
  (signals' last time, which exists; a per-day tally, new) and computes the rest when asked.
- **A rule** is stored data: a name, "who it looks at" (everyone, or one condition such as "has a
  live membership"), and conditions over measures joined by all or any. The host compiles it into
  one set-based query and stores who matches, since when and why. It re-runs every rule once a day
  (time passing makes "14 days" true with no event) and, within a minute, for the people a write
  touched. The difference is the rule's "starts matching" and "stops matching".
- **An automation a gym edits is a journey, widened.** Stage 53's journey is already a gym's
  data, per person, with waits as rows, versions a person publishes, and a send decision in the
  host. This stage gives it the owner's shape: Whens (signals, a rule starting or stopping to
  match, an enquiry, a birthday, a person adding someone), Ifs (rules and measures), Thens (send,
  wait, task, plus a nudge on Today and add to a pipeline, and any operation a pack offers as a
  Then), and a send mode (send, or a draft on Today). Code automations stay as they are, on
  Workflows. **Two runtimes, on purpose** (below).
- **A pipeline** is a new general pack, Pipelines: pipelines, stages and cards as records, as Deals
  has, with a card per person per pipeline, so a person is on several boards. A pipeline marked
  "everyone is on this" holds a card for every person, which is what Lifecycle is; the CRM's
  Lifecycle moves onto it at the end of the stage (step 12). Deals does not change.
- **The guard rails are the host's send decision**, applied to every message an automation sends
  whoever built it: the consent register, the stop link, a cap per person across every automation,
  quiet hours on every channel, the business-wide switch, and the last-month preview before an
  automation that sends can be switched on.
- **The starting set belongs to the product** (stage 81): the gym product lists its starter rules,
  automations and pipelines in code; each client gets a copy it edits or deletes; a product change
  updates an untouched copy and only offers itself to an edited one.

## The answers in detail

### Measures: what they are and how a pack offers one

A pack offers measures in its manifest (`measures`, shipped packs only, as `journeySignals` and
`todayItems` are: a runtime extension cannot declare one, because the host runs them in every
rule's query). A measure has a key, a label in the business's words, a unit, the comparisons it
allows, and one of a fixed set of **shapes**. No measure carries SQL; the host owns the query for
each shape, which is what lets it compile any rule, explain any match and bound its cost.

| Shape | What it means | Kept how | Example (pack) |
| --- | --- | --- | --- |
| `daysSince` | days since the Person last had a signal, or since a baseline signal if never | `core_person_signal.last_at` (exists) | Days since last visit (Bookings: `attended`, baseline Memberships `started`) |
| `countIn` | times a counted signal happened in the last N days or weeks (N chosen in the rule, up to 26 weeks) | `core_person_tally` (new), per Person, signal and day | Visits in the last 2 weeks (Bookings) |
| `usualRate` | the Person's own average per week over the weeks before a window (8 weeks by default), blank with under 4 weeks of history | `core_person_tally` | Usual visits per week (Bookings) |
| `state` | the state of the Person's current record of an object, or "has none" | the record (read live, indexed by its customer field) | Membership state: trial, active, failing, paused, ended (Memberships) |
| `figure` | a number the host keeps on a record | a column the host writes | Payments failed in a row (Memberships, over `core_subscription`) |
| `answer` | the Person's latest answer to a choice question marked a fact | `core_person_answer` (new), written in the submission's batch | Experience, Goal, Classes or private, Injury (Forms) |

What each gym pack offers at first:

- **Bookings:** days since last visit; visits in the last N weeks; usual visits per week; days
  since last booking; booked a class in the next N days (yes or no).
- **Memberships:** membership state; days since joining (the `joined` or `started` signal); days
  in the current state; payments failed in a row; on a trial (yes or no); days until the trial
  ends; has a pass with visits left.
- **Forms:** the latest answer to any choice question a sign-up form marks "a fact about the
  person" (the gym's sign-up form ships with Experience, Goal, Classes or private, Injury).
- **Ticketing:** bought a ticket in the last N days; days since last event.
- **Pipelines:** is on a pipeline (at a stage, or any).
- **The host:** has agreed to news and offers by email; has a guardian (is a child); a tag.

**How a measure stays cheap at thousands of people** (decided: kept per-person figures updated
by events, compiled into set queries; not computed per person on a schedule):

- **Kept in the write's batch, like signals.** A signal declared `counted: true` also adds one to
  `core_person_tally(person_id, signal, day, n)` for the business's day, in the same batch as the
  write that made it, one upsert per statement however many records; a declared `leaves` (a coach
  unticking `attended`) takes one off. Rows exist only for days with something in them and are
  kept 26 weeks (the daily job trims). For a gym of 5,000 members visiting twice a week that is
  about 130,000 rows, read only through `(signal, day)` and `(person_id, signal, day)` indexes.
- **Never one query per rule per person.** A rule compiles to one statement over all people
  (below); a change to one person re-runs that statement restricted to that person.
- **Why not a scheduled job that recomputes every figure?** It would rewrite a figure per person per
  day whether anything happened or not, and still be stale between runs. "Days since" needs no
  stored figure at all: it is today minus `last_at`, so time passing costs nothing until a rule
  reads it.
- **Why not compute from the packs' own records** (count attended bookings directly)? Each pack's
  tables differ, so the host would carry pack-specific SQL, and an extension's records live in
  `x_*` tables the host must not hard-code. A tally is the same shape for every counted signal.
- **Payments failed in a row** is new: `core_subscription.failed_in_row`, set from the provider's
  failed-payment event (one more per failed attempt, `events.ts`) and back to 0 on a paid invoice.
  The measure is the largest across the Person's live subscriptions.
- **Sign-up facts are answers, not fields.** A choice question on a form can be marked "a fact
  about the person"; on submit the host writes `core_person_answer(person_id, question_key, value,
  form, at)` in the submission's batch (latest wins). No pack gains gym-only fields (experience,
  injury), so Forms stays general (stage 78), and the gym edits the questions on its own form.
  (Decided by this spec, decision 3 at the end.)

### Rules: stored, evaluated, explained

**Stored** in `core_rule`: id, name, description, colour of its chip, **who** (one condition, or
everyone), **join** (`all` or `any`), **conditions** (1 to 8; each a measure, a comparison, a value
and, for windows, N), **shows** (as a chip on the person, as a Members filter, both), starter key
(below), created and changed by and when, archived. A condition may be "matches rule X" (one level,
no cycles) so a gym can reuse its Member rule. No formulas, no arithmetic between measures: the
only comparison of two figures is `usualRate`'s "under a share of their usual", which the shape
itself declares ("visits in the last 2 weeks are under half their usual").

**Evaluated** by a compiler in `packages/core/src/rules/`: each condition becomes a sub-select that
returns `(person_id, value)` for the people it holds for; `all` is their intersection, `any` their
union, inside "who". It runs:

- **daily**, in the business's zone at 04:00, for every rule, from the minute cron's daily marker
  (as other daily jobs are, `core_automation_counters`);
- **within a minute of a write**, for the people whose signals, tallies, answers, subscriptions or
  measured records changed: the write's batch adds the Person to `core_rule_dirty`; the minute tick
  re-runs, for those people only, the rules whose measures they touched (batches of 200 people).

**Kept** in `core_rule_match(rule_id, person_id, since, reason)` (primary key the pair; index on
`person_id`). The run compares with what is stored: a new row is **starts matching**, a removed row
**stops matching**, each recorded in `core_rule_change(rule_id, person_id, at, change)` (kept 13
months: it is what the last-month preview and a person's history read) and offered to automations
as a When. **The first evaluation of a new or changed rule is a baseline:** it fills the matches
and fires nothing, so saving a rule never starts automations for everyone it already matches.

**The reason on every match** is what the sub-selects returned, stored as JSON with the match:
for `any`, each condition that held; for `all`, every condition. Rendered from the measure's label
and unit: "No visit for 19 days", "2 visits in the last 2 weeks; usually 3 a week", "2 payments
failed in a row". A reason never names a table or a measure key (U14).

**The preview** (`rule.preview`, read) runs the same compiled statement on the unsaved rule and
returns the count, the first 50 people with their reasons, and how many would start and stop
matching against the saved version. It reads; it writes nothing.

**Where a rule shows:**

- a **chip** on the person's header (R1) and on their row in a list, with the reason on tap;
- a **filter** on Members → Everyone and on any person list: the list filter gains `rule` (`in`,
  `not_in`), joined through `core_rule_match` as `tags` are; saved views may use it;
- a **When** for automations: starts matching, stops matching; and an **If**: matches, does not.

### Automations: one engine for the gym's, code automations unchanged

**Two runtimes, on purpose.** Code automations (ADR 0130) run a pack's code in a Workflow per run,
for mechanics (stamp a date, make the onboarding tasks when a deal is won). A gym's automation runs
no code: it is a document the host interprets one Person at a time, where a wait can last weeks for
thousands of people. Stage 53 already rejected Workflows for this ("one Workflow per Person per
journey sleeping for weeks"; ADR 0242 rejected the same on cost) and built the right shape:
entries with `next_at`, versions a person publishes, a step log. Putting a gym's automation on
Workflows would mean a Workflow per member per automation and every send reviewed under Balanced;
putting code automations on the tick would mean interpreting code. So:

- **A gym's automation is a journey, widened** (`core_journey*`, kept; no table renamed). The
  screens call it an Automation. The code keeps "journey" for the engine and its tables, and
  `CONTEXT.md` says so (one word, one meaning on screen, U13).
- **Code automations stay** under Settings → Platform → Automations for admins, as today. The gym's
  Automations screen lists only its own (decision 5 at the end). A pack never ships a gym automation as
  code: a pack's suggested automations are starters in a product (below).

**What a pack declares and what the client stores:**

| | Declared in code (pack or host) | Stored by the client |
| --- | --- | --- |
| **When** | signals (`journeySignals`, exists); host Whens: rule starts or stops matching, birthday, a person adds someone, an enquiry (below) | which When, which rule or signal, up to 3 Whens (any of) |
| **If** | measures; host Ifs: matches a rule, has agreed to news and offers | up to 5 conditions, all must hold, checked on entry |
| **Then** | host Thens: send, wait, task, nudge on Today, stop if, end; pack Thens: an operation the pack marks `then` with a fixed input form (Pipelines: add to a pipeline at a stage) | the steps in order and their inputs |
| **Stop when** | signals, rule stops matching | which (for example "booked a class", "stops being At risk") |

A pack Then is an ordinary operation (operations first): its manifest marks it `then: { label,
inputs }`, inputs limited to picked records (a pipeline, a stage, a staff member) and fixed
choices, never free text that reaches a member. The engine calls it as the host for that Person,
through the gate, with the entry recorded as its cause. A Then may not be `destructive`, `outbound`
or `bulk-write`; the check refuses one that is.

The stage 53 document changes to: `whens` (1 to 3) in place of `entry`; `conditions` widened to
`rule`, `measure` and the three existing ones; steps `send`, `wait`, `task`, `nudge`, `then` (a
pack's), `stopIf` (the existing `branch` with "otherwise end": the only branch the editor offers,
typically after a wait: "stop if no longer At risk"), `end`; `exits` widened to rule changes; and
`sendMode` (`send` or `draft`). The publish checks (`journeyProblems`) carry over: steps only
forward, slots from the fixed list, the unsubscribe slot in every send, links only to the
business's own site.

**Permissions and risk** (stage 53's, reused, in the business's words on screen):

| Operation | Who | Risk |
| --- | --- | --- |
| `journey.create`, `journey.update`, `journey.archive` (an automation's working copy) | `journeys:manage` (admins; grantable): "Edit automations" | write |
| `journey.publish` + `journey.goLive` (one "Switch on" in the editor) | `journeys:publish`, `actors: ["human"]`: "Switch on automations that message members". For an automation with no send step, `journeys:manage` is enough | write |
| `journey.preview`, `journey.pastMonth` (new, the last-month preview) | `journeys:read` | read |
| `journey.pause` | `journeys:manage`; an AI may pause | write |
| `rule.list`, `rule.get`, `rule.preview`, `rule.matches` | `rules:read` (anyone who reads people) | read |
| `rule.create`, `rule.update`, `rule.archive` | `rules:manage` (admins; grantable). **Human only** when a switched-on automation that sends starts from or checks the rule, because changing it changes who gets messages; the save shows how many more or fewer would match | write |
| `nudge.list`, `nudge.done`, `nudge.snooze`, `nudge.dismiss`, `nudge.send` (sends its draft) | who may read the Person; `nudge.send` is the person's own send | write |

An AI (the assistant, MCP) may draft rules and automations, preview, and ask to switch one on; a
person decides (ADR 0480). It may not switch on, change a rule a sending automation uses, or send a
nudge's draft.

**Waits survive** as rows: an entry's `next_at`, read by the minute tick through the `(state,
next_at)` index in batches (stage 53 step 4's engine, built here). A deploy, a restart or a paused
client loses nothing; a paused automation's entries wait.

**A run is recorded** as the entry (who, which version, entered by what, its state) and its step
log (each step: done, waited until, held, skipped and why, the task or nudge or card made, the
message row's id; never the words). Shown on the automation's Runs tab (each person, where they
are, what happened) and on the person's page (Messages tab: the automations they are in, what was
sent, stop).

**Floods.** Bulk writes enter nobody unless the automation says so (stage 53). Switching an
automation on enters people from that moment; the person switching it on sees how many already
match its When's rule and may add them. A rule's baseline fires nothing. At most 200 people enter
one automation in a day (a host maximum, lower per automation); the rest wait their turn and the
automation's page says so.

### Pipelines

**A new general pack, `pipelines`** (no gym words in it; any product may install it):

- `pipelines.pipeline`: name, position, description, default owner (a staff member, optional),
  **everyone** (yes or no: "everyone is on this"), the stage a new card starts at, archived.
- `pipelines.stage`: name, pipeline, position, type `open`, `done` or `dropped`. The `stages`
  behaviour orders and groups them by pipeline, exactly as Deals' stages.
- `pipelines.card`: person (required), pipeline, stage, owner (a staff member), note, added by (the
  automation and entry, or a person), added at, closed at. **One open card per person per
  pipeline** (declared uniqueness over open cards), so a person is on several pipelines with one
  card each, and an automation adding someone already on it does nothing (the step log says so).
- The board is the platform's board view grouped by `stage`, filtered by `pipeline`, as Deals' is
  (`board-choices.ts`). Cards show the person, their rule chips, why they were added, the owner and
  days on the stage.
- **Who works a card:** its owner. An automation's "add to a pipeline" may name an owner, else the
  pipeline's default owner, else the assignment rules (core, `assignment/`) as any owned record.
- **Leaving a pipeline** is moving the card to a `done` or `dropped` stage: the card closes and
  stays as history on the person (R4). "Remove" (a mistake) archives it. Nothing moves a card on
  its own: a person who stops being At risk stays on the Check-in board with the chip gone and
  "no longer At risk" on the card, until someone moves it. An automation can add a card; it never
  moves or closes one (pipelines are worked by hand).
- **Then:** `pipelines.card.add` marked `then` (inputs: pipeline, stage, owner). **Measure:** on a
  pipeline, at a stage. **Signal:** `cardClosed` (with the stage type), so "moved to Back" can start
  or stop an automation; `cardMoved` (with the stage), so "moved to Customer" can too.
- **On a pipeline, at a stage, is a condition everywhere a field is.** The measure above makes it a
  rule's condition. The person list filter gains `pipeline` (on pipeline P, at stage S or any;
  `in`, `not_in`), joined through the open card as `tags` are; saved views and the board's own
  filters may use it. This is what the Lifecycle stage field gives today (a filter and a grouping),
  so nothing is lost when Lifecycle becomes a pipeline (step 12).

**A pipeline everyone is on** (the owner's decision 12). A pipeline marked `everyone` holds one
card for every person, so it says where each person stands, as Lifecycle's field does:

- The host's write that creates a Person also creates their card on each `everyone` pipeline, at
  that pipeline's starting stage, in the same batch (a pack declares it, as `located` fills a
  zone; the Pipelines pack does not hook the write). Merging two people keeps the card further on
  (by stage position) and closes the other. Erase deletes the cards with the Person.
- Marking an existing pipeline `everyone` adds a card for each person without one, at the
  starting stage, in batches of 500 from the minute tick; it enters nobody into an automation (a
  bulk write) and the pipeline's page shows the count still to add.
- In an `everyone` pipeline a card never closes: a `done` or `dropped` stage marks where the
  person stands and nothing more, and "Remove" is refused. Unmarking `everyone` keeps the cards as
  they are, and they close as in any pipeline.
- An automation may still add (it does nothing: everyone has a card) and is offered the
  `cardMoved` When. Nothing moves a card on its own, here too.

**Why not generalise Deals.** Deals' card is a deal: money, an organisation, probability, won and
lost, sales words; a gym checking in on a member has none of them, and the general packs goal
(stage 78) keeps sales words out of a gym. Pipelines takes Deals' model (pipelines and stages as
records, the `stages` behaviour, the board) and puts a person on the card. **Deals is unchanged**
and stays in the CRM product.

**Lifecycle becomes a pipeline** (the owner's decision 12). Lifecycle's stage is a field on the
person, which can never hold a person on two boards; it is one pipeline everyone is on, with eight
fixed stages. With `everyone` and the filter above, a pipeline expresses all of it, so there is
one mechanism, not two. The gym product never has Lifecycle (the gym preset does not cover it
today). Step 12, the last, moves the CRM onto Pipelines:

- The CRM product gains the Pipelines pack and ships a starter pipeline, **Lifecycle** (starter key
  `lifecycle`), marked `everyone`, with today's eight stages in today's order and words (Subscriber
  first, the starting stage). As every starter, each CRM client gets a copy it may edit (step 8's
  table), so its stages are no longer fixed.
- **The data is carried over** by a one-off pack data step (not a core migration: `x_*` tables are
  never touched by one): each person's `lifecycle.lifecycleStage` becomes their card at that stage,
  `lifecycleStageChangedAt` the card's time at the stage; a person with no stage gets the starting
  stage. Dry run first, counted; a test proves every person's stage and date survive.
- **What used the field moves to the card.** Leads' `convert` moves the person's card on the
  pipeline with starter key `lifecycle` to Opportunity, when it is before it, as it moves the field
  today (a person's action, through the card's operations; no automation moves a card). The
  "stage changed on" automation is not needed: a card keeps when it reached its stage. The board
  view "People by lifecycle stage" becomes that pipeline's board, and saved views filtering on the
  field are rewritten to the `pipeline` filter.
- **The Lifecycle pack is retired:** taken out of the CRM product and of every host that lists it
  (`hosts/crm/host.ts`, `hosts/composable/host.ts`) once the data step has run; its table is then treated as any uninstalled
  pack's is (the reconciler's rule, never a migration). Its overview goes and the docs say where
  Lifecycle went.

### Enquiries

Every enquiry is a **Forms submission of a form of kind `enquiry`**, whatever its source, so there
is one record and one When ("an enquiry comes in", with the source as a condition):

- **The website form:** the gym's enquiry form, public, as today.
- **A phone call or walk-in:** "New enquiry" on Members → Pipelines → Enquiries (and in the command
  palette) opens the same form for a person on the staff to fill in, with the source set to Phone
  or Walk-in. The submission links to or creates the Person as a public one does.
- **An event ticket:** Ticketing's `ticketBought` signal is its own When ("bought a ticket"), since
  a ticket is not an enquiry; the owner's "pipeline for someone that buys an event ticket" is an
  automation on it.
- **A message:** when the shared inbox (stage 36) is built, a conversation from a new address
  offers "Make it an enquiry", which files the same submission. Until then a person types it in.

Forms declares a `submitted` signal (per form kind, with the form) and the source as a measure.
The gym product's Enquiries pipeline is then worked in place of the submission inbox for enquiry
forms; the submission stays the record of what they asked. (Decided by this spec, decision 2 at
the end.)

### Today: nudges

A **nudge** is a short item about one Person on Today, put there by an automation: "Sam: At risk.
No visit for 19 days", with the reason, who it is for, and buttons: open the person, send the
drafted message (if the automation drafts one), done, snooze to tomorrow, dismiss. It is not a
task: it belongs to Today, not to someone's task list, and it **closes itself** when the Person
stops matching the rule it was about, or when they leave the automation.

- `core_nudge`: person, entry and step, title, reason, for (a staff member, or anyone who works
  Today and may read the person), the draft (a routine message row in `held`, if any), state (open,
  done, snoozed until, dismissed, closed by the host), at.
- Today gains a host section, **To follow up** (`host.nudges`), between tasks and what waits for
  approval: a count, then the nudges, newest last; each action one tap with undo (D2, U20). A coach
  sees only nudges for them.
- **The draft for a person to send:** in `draft` mode the send step renders the message from the
  published version and stores it held on the nudge; "Send" is the person's send (their approval),
  through the same send decision except the business-wide "send on their own" switch, which a
  person's own send does not need. They may edit the words before sending; an edited draft is a
  person's words (its value marks say so).

### Guard rails on automatic messages

Enforced by the host's send decision for every message any automation sends (stage 53's decision,
built here), never by the editor:

| Rail | Exists | Built here |
| --- | --- | --- |
| **Marketing only with a yes** | Purposes and the register (`contactDecision`, ADR 0675): `news_and_offers` needs a recorded yes, never to a child | Each automation's kind is its purpose (`follow_up` or `news_and_offers`, stage 53's service and promotional); a send without the yes is **skipped**, and nobody can approve around it. A form's ticked marketing line reaches the register (`recordFromForm` called by Forms' submit), so a sign-up's yes counts |
| **An unsubscribe** | The stop link, `contact.stop`, List-Unsubscribe on routine email | Every automation email carries `{unsubscribe}` (the publish check refuses one without it); using it turns that purpose off on email and ends the Person's entries that only send on it |
| **A cap per person across all automations** | Journeys' 3 a week and 1 a day, a setting, not enforced (no engine) | Enforced at the claim across every automation (not routine mail: a booking confirmation is not counted). A message past the cap **waits** for the next allowed day, never dropped. The business may lower it, not raise it past 3 a week |
| **Quiet hours** | Business-wide, texts and pushes only (ADR 0676) | Applied to every automation message, email included (stage 53's rule over stage 30's setting): it waits until they end |
| **Who it would have messaged in the last month** | None | `journey.pastMonth`: before an automation that sends can be switched on (and shown again on every publish that changes its Whens or Ifs), the host replays the last 30 days and shows how many people it would have entered, how many messages would have gone, and how many the rails would have skipped or delayed (no consent, the cap, quiet hours), with names. It replays from `core_rule_change` and signals' history where they reach back; a When whose history the host does not have (a rule made today) is replayed from the tallies and records where the measures allow it, and otherwise says "no history before <date>; from today: N match". Switching on is refused until the person has seen it |
| **Send, or a draft on Today** | None | Per automation, `sendMode`; `draft` needs no business-wide switch and no publish right beyond `journeys:manage`, because a person sends each one |
| **Off until an admin says so** | `sendOnOwn` off by default (ADR 0590's D1 rule for routine mail) | Kept: nothing goes out on its own until a human admin turns on "Automatic messages go out on their own" once, seeing every automation that would then send and its words. Until then the shipped emails are drafted onto Today (decision 1 at the end) |

Plus stage 53's checks, unchanged: a version published by a person (or, for a starter, by the
product: below); every filled value marked a person's or a default's; the Person not stopped or
suppressed; an AI's unapproved change never the cause; Cautious and the floor hold every send; the
key `journey:<entry>:<step>:<channel>` sends nothing twice.

### The starting set the gym product ships

The starting set is the product's (stage 81: a product is its packs, its menu and its words; this
adds its **starters**). `products/gym/product.ts` lists them in code, reviewed like any product
change; packs supply only their pieces (measures, signals, Thens). Stage 53's four starter
journeys, seeded by migration 1170 into every database, are removed (only where still an untouched
draft) and replaced by the gym's starters; the CRM gets none.

| Starter | What | Shipped |
| --- | --- | --- |
| **Member** (rule) | Has a live membership (active, trial or failing) | on |
| **At risk** (rule) | Who: Member. Any of: no visit in 14 days; visits in the last 2 weeks under half their usual; 2 payments failed in a row | on, chip and filter |
| **New** (rule) | Who: Member. Days since joining under 30 | on, filter only |
| **Lapsed** (rule) | Membership ended in the last 90 days and no live membership | on, filter only |
| **Check-in** (pipeline) | To contact → Contacted → Booked in → Back (done) / Not coming back (dropped) | — |
| **Enquiries** (pipeline) | New → Contacted → Trial booked → Joined (done) / Not now (dropped) | — |
| **At risk** (automation) | When: starts matching At risk. Then: nudge on Today with the drafted check-in email; add to Check-in at To contact. Stop when: stops matching At risk. Mode: draft | on |
| **Welcome** (automation, follow-up) | When: membership starts (not a trial) or a trial becomes paid. Then: email day 0, wait 3 days, email, wait 7 days, email. Stop when: membership ends | on |
| **Trial follow-up** (automation, follow-up) | When: a trial starts. Then: wait until 2 days before it ends, email; when it ends without joining, email. Stop when: joins | on |
| **Enquiry follow-up** (automation, follow-up) | When: an enquiry comes in. Then: add to Enquiries at New; email at once; wait 2 days; stop if they booked or joined; give the card's owner a task "Call <name>" | on |
| **Win-back** (automation, news and offers) | When: membership ends. Then: wait 14 days; stop if a Member; email | **off** |

"On" for the three emails means switched on, not sending on its own: until a human admin turns on
"Automatic messages go out on their own" (shown at set-up, listing the three with their words),
each email is drafted onto Today as a nudge for a person to send (decision 1 at the end).

The welcome, trial and enquiry emails are follow-ups (`follow_up`: about something the person
started, no yes needed, stoppable); win-back is `news_and_offers` (a yes needed). Stage 53 had the
trial follow-up as promotional; the gym may change an automation's kind, and what needs a yes is
for the business to confirm with its lawyer.

**Copies and product changes.** At install (and when a client moves onto the product), the host
copies each starter into the client's own rows with its `starter_key` and the hash of the shipped
version (`core_starter(key, kind, shipped_hash, copy_id, state)`). A starter automation's first
version is **published by the product**, not by a person: the product's words are code, reviewed
as routine mail's are, so `published_by` is null and `published_as` is `product` (the version
trigger is widened for exactly this). Then:

| The client's copy | The product changes the starter | The product drops it | The product adds one |
| --- | --- | --- | --- |
| untouched, off | updated in place | removed | — |
| untouched, on, sends nothing (a rule, a pipeline, At risk in draft mode) | updated in place; the rule's next run is a baseline | kept, marked "no longer in the gym product" | — |
| untouched, on, sends on its own | **offered**: "The gym product updated Welcome", with the change, to switch on as a new version (a person publishes); the old version keeps running until then | kept, marked | — |
| edited | offered, never applied; "Take the product's version" replaces the copy | kept | — |
| deleted | nothing (the deletion is kept) | nothing | — |
| (new client) | — | — | copied as the product ships it |
| (existing client) | — | — | copied **off**, with a notice to admins on Today |

A pipeline's stages are never changed under cards that sit on them: a renamed stage is applied, a
removed one is offered.

### Where it lives in the gym menu

| Place | What | Kind of screen |
| --- | --- | --- |
| **Today** | To follow up: nudges, with the draft to send | day's-work (D1 to D6) |
| **Members → Everyone** | rule chips on rows, a filter by rule with counts (At risk 12) | library, filters (L1, L2) |
| **Members → Pipelines** (new tab) | one board per pipeline, a picker, "New enquiry" on Enquiries | day's-work (D1 to D6) |
| **A member's page** | rule chips with reasons in the header; the Messages tab gains "Automations" (entries, what was sent, stop); the Overview shows open cards | record page (R1, R4, R5) |
| **Settings → Your business → Members → Rules** | the gym's rules and the rule editor with its preview | library (L1 to L6) with an editor (E1, E2, E5) |
| **Settings → Your business → Members → Automations** | the gym's automations: list, editor (When, If, Then as a list, not a canvas), the message preview for a chosen member, the last-month preview, Switch on, Runs | library with an editor (E1, E2, E5, E6: draft and switched on are different states, the preview is what the member gets) |
| **Settings → Your business → Members → Pipelines** | pipelines and their stages | set-up page (S1 to S4; S4: a link from the board) |
| **Settings → Your business → Members → Messages** | the automatic messages switch, the cap, quiet hours, reply-to addresses | set-up page (S2, S3: turning on says what will go out) |
| **Settings → Platform → Automations** | code automations, as today | unchanged |

The gym product's menu (stage 79's preset) gains the Pipelines tab and the three set-up entries;
`places.mine` places them. UI rules applied: U5 (pickers scale), U11 (switching on and the
messages switch say what will happen), U13 (one word on screen: Automation), U14 (no table or
measure keys), U20 (nudge actions undo), U22 (the starting set as defaults), U25 (set-up apart
from the day's work), U26 (the member's tabs stay questions).

## Out of scope

- **A judgement by a model as a measure** ("seems unhappy"): a later measure shape, with the model
  role and the AI's standing on its result; nothing here prevents it.
- **Personas.** Not now (the owner).
- **Text and push steps:** stage 53 step 6, after stage 30's gatekeepers.
- **Moving a card by automation**, scores, A/B tests, best time to send, open tracking.
- **One-off broadcasts to a rule's matches** (stage 36's campaigns, which should use the same rails).
- **The shared inbox's "make it an enquiry"** (with stage 36).
- **Changing Deals.** Unchanged; folding deals into Pipelines is a later choice. (Lifecycle is not
  out of scope: step 12 moves it onto Pipelines.)
- **What else is inside each place** (stage 80).

## Acceptance criteria

1. **Step 1, measures.** A shipped pack declares `measures` of the six shapes and `counted` and
   `leaves` on its signals; a runtime extension declaring either fails `cos ext check` and install;
   `cos ext check` lists a pack's measures. An attended booking adds one to the Person's tally for
   the business's day in the write's batch, and unticking takes it off; a bulk write is marked.
   `core_subscription.failed_in_row` counts failed attempts and resets on payment. A choice question
   marked a fact writes `core_person_answer` on submit. Bookings, Memberships, Forms and Ticketing
   declare their measures. Erase deletes tallies and answers; merge adds tallies and keeps the later
   answer. Statement-count tests: one tally statement per write, however many records.
2. **Step 2, rules.** `rule.*` operations; the compiler for every shape, `all`, `any`, "who" and
   "matches rule X" (cycles refused); `core_rule_match` with reasons; the daily run and the
   per-person run within a minute of a write; starts and stops recorded in `core_rule_change`; a
   new or changed rule's first run fires nothing; `rule.preview` changes nothing. The shipped At
   risk rule over a seeded gym of 5,000 members runs daily in a bounded number of statements and
   rows read (a test bounds both); a member's attended class takes them out of At risk within a
   minute. The person list filter accepts `rule`.
3. **Step 3, the Pipelines pack.** Pipelines, stages and cards with the `stages` behaviour; one
   open card per person per pipeline; the board grouped by stage and filtered by pipeline; closing
   by a done or dropped stage; `pipelines.card.add` marked `then`; the on-a-pipeline measure; the
   `cardClosed` and `cardMoved` signals; the person list filter's `pipeline` (in a saved view too).
   A pipeline marked `everyone`: a new Person gets its card in the write's batch; marking an
   existing pipeline adds the missing cards in batches and enters no automation; its cards never
   close; merge keeps the card further on; erase deletes the cards. Statement-count test: one card
   statement per person write however many `everyone` pipelines. `packs/pipelines/docs/overview.md`;
   `cos ext check` and `cos ext test` pass.
4. **Step 4, automations a gym edits.** The journey document widened (Whens, Ifs, Thens, stop if,
   exits on rule changes, `sendMode`); the `then` manifest mark and its check (no destructive,
   outbound or bulk-write Then); a version published by the product; the publish checks carried
   over; the four stage 53 seeds removed where untouched. Existing tests of stage 53 still pass in
   what they prove.
5. **Step 5, the engine and the guard rails.** The minute tick over due entries; Whens from
   signals, rule changes, enquiries and a person; Thens run in order; exits; the send decision with
   every rail in the table above (a missing yes skips, the cap and quiet hours wait, a stop ends
   entries); a form's marketing yes reaching the register; at most 200 entries a day per
   automation. A welcome automation switched on sends its three emails under Balanced once an admin
   turned automatic messages on; with it off, nothing sends. A retried tick sends nothing twice.
   Statement-count tests: the tick reads due entries by index in batches; no Workflow per entry.
6. **Step 6, nudges on Today.** `core_nudge`, `host.nudges` on Today, the actions, the draft sent
   by a person (with edits marked as theirs), a nudge closed by the host when its rule stops
   matching; a coach sees only theirs.
7. **Step 7, the last-month preview.** `journey.pastMonth` for every When, the counts and names,
   the rails' skips and waits, "no history before" where the host lacks it; switching on an
   automation that sends is refused without it.
8. **Step 8, the starting set.** Starters in the product definition (after stage 81 step 2); the
   copy at install and at a client's move; `core_starter`; every row of the product-change table
   above, each tested; the gym's starters as listed, the CRM with none.
9. **Step 9, rules and pipelines on screen.** Members → Everyone's chips and rule filter with
   counts; the member page's chips and open cards; Members → Pipelines with New enquiry; Settings →
   Members → Rules (library and editor with its preview) and Pipelines (set-up). Each PR names its
   kinds and lines. One e2e journey: an admin builds a rule, previews it, saves it, and finds those
   members by the filter; a person moves a card on the board.
10. **Step 10, automations on screen.** Settings → Members → Automations (library, editor, message
    preview, last-month preview, Switch on, Runs) and Messages (set-up); the member's Messages tab's
    automations; Today's To follow up. One e2e journey: an admin edits the At risk automation,
    previews last month and switches it on; a nudge appears on Today and a person sends its draft.
11. **Step 11, docs.** ADR 1020 noted with what was built; ADR 0800 and 0802 and stage 53 carry dated notes (its
    steps 4 and 5 superseded by this stage's steps 5 and 10); `CONTEXT.md` (Measure, Rule, Match,
    Automation as a gym's journey, Pipeline, Card, Nudge, Starter); `docs/architecture.md`; the
    overviews of Bookings, Memberships, Forms, Ticketing and Pipelines; the generated docs and the
    pictures; `SITE.md` checked.
12. **Step 12, Lifecycle as a pipeline in the CRM product.** The CRM product has Pipelines and the
    starter pipeline Lifecycle (`everyone`, today's eight stages); the data step carries every
    person's stage and its date onto a card, with a dry run, and a test shows each survives; Leads'
    `convert` moves the card to Opportunity as it moved the field (its tests pass in what they
    prove); the board and saved views use the pipeline; the Lifecycle pack is out of every product
    and its overview gone; `CONTEXT.md`, the Leads and Pipelines overviews, the generated docs and
    `SITE.md` say so.

## Dependencies

- **Built:** signals and journeys' tables and operations (stage 53 steps 2 and 3), the consent
  register and stop link (stage 30 step 5), routine messages (stage 30 step 1), quiet hours
  (ADR 0676), Today (stage 79 step 8), places and Settings by place (stage 79 steps 3 to 12), Forms'
  public submission (stage 29 steps 1 to 5), the `stages` behaviour and the board view.
- **Stage 81 step 2** (products in code) before steps 8 and 12: the starters live in the product.
  Until then the gym preset cannot hold them, and the CRM product cannot ship its Lifecycle
  pipeline.
- **Supersedes, once agreed:** stage 53 step 4 (the engine) by step 5, and step 5 (its screens) by
  step 10. Stage 53 step 6 (text and push) stays.
- **Stage 80** (inside each place) should take Today's To follow up and the Members tabs as given.
- **Stage 36** (the shared inbox) for "make it an enquiry" from a message; not blocking.

## Migrations and numbers

Block **CK** (`docs/parallel-work.md`): migrations 1610 to 1629, ADRs 1020 to 1029. ADR 1020 is
this stage's. Expected migrations:

- **1610** (step 1): `core_person_tally`, `core_person_answer`, `core_subscription.failed_in_row`.
- **1611** (step 2): `core_rule`, `core_rule_match`, `core_rule_change`, `core_rule_dirty`.
- **1612** (step 4): the journey version trigger widened for a product publisher (`published_as`),
  `core_journey.starter_key`, the four stage 53 seeds removed where untouched.
- **1613** (step 6): `core_nudge`.
- **1614** (step 8): `core_starter`.

The Pipelines pack needs no core migration (its tables come from the reconciler); nor does step
12, whose carrying over of Lifecycle's data is a pack data step. New permissions:
`rules:read`, `rules:manage` (grantable); the pack's `pipelines:work` and `pipelines:manage`. No
`x_*` table is touched by a migration.

## Suggested build order

Steps 1, 3 and 4 can start together; 2 after 1; 5 after 2 and 4; 6 and 7 after 5; 8 after 5 and
stage 81 step 2; 9 after 2 and 3; 10 after 5, 6 and 7; 11 after 8, 9 and 10; 12 last, after 3, 8
and 11.

| # | Step | Kind |
| --- | --- | --- |
| 1 | Measures: the declaration, tallies, failed in a row, sign-up answers | sdk, core, packs, a migration |
| 2 | Rules: the compiler, matches, reasons, preview, starts and stops | core, a migration |
| 3 | The Pipelines pack | a new pack |
| 4 | Automations a gym edits: the document widened, pack Thens, the product publisher | core, sdk, a migration |
| 5 | The engine and the guard rails | runner, core, gate |
| 6 | Nudges on Today | core, app, a migration |
| 7 | The last-month preview | core |
| 8 | The starting set | products, core, a migration |
| 9 | Rules and pipelines on screen | app |
| 10 | Automations on screen | app |
| 11 | Docs and the ADR notes | docs |
| 12 | Lifecycle as a pipeline in the CRM product; the Lifecycle pack retired | products, Pipelines, Leads, a pack data step |

## Decided by this spec, open to override

The spec's five questions, decided by the coordinator under the owner's standing rule ("decide
the obvious, record it") and listed to him in the interview's plan of 2026-12-01 without
objection. They are not his words:

1. **The three shipped emails are switched on, but nothing sends until the gym's one-time
   "Automatic messages go out on their own" switch,** shown at set-up with the three and their
   words. Until then they are drafted onto Today for a person to send.
2. **An enquiry is a submission of the gym's enquiry form,** from the website, typed in by staff
   for a call or a walk-in, or from a message once the shared inbox exists. An event ticket is its
   own When ("bought a ticket"). In the gym product the Enquiries pipeline replaces Forms'
   submission inbox for enquiry forms.
3. **Sign-up facts are answers on the sign-up form,** kept per person (`core_person_answer`). No
   pack gains gym-only fields.
4. **A product change to a shipped automation that sends messages is offered, never applied
   silently.** An edited one is only ever offered. An untouched one that sends nothing updates in
   place. A deleted one stays deleted.
5. **The gym's Automations list shows only the gym's own.** Packs' code automations stay under
   Settings → Platform.

The rest of the design:

- **Measures are kept per person in the write's batch and compiled into one query per rule**, run
  daily and for the people a write touched. No measure carries SQL; six shapes.
- **Two runtimes.** A gym's automations are journeys, widened, on the minute tick; code automations
  stay on Workflows, out of the gym's list.
- **The word on screen is Automation;** the code keeps `journey` for the engine and its tables.
- **Pipelines is a new general pack;** Deals is unchanged. A pipeline everyone is on never closes
  a card, and its cards are made in the Person's own write. (That Lifecycle becomes such a
  pipeline is the owner's decision 12.)
- **Nothing moves a card on its own;** an automation only adds one.
- **A nudge is not a task:** it lives on Today and closes itself when its reason ends.
- **A rule's first run is a baseline,** and switching an automation on enters nobody already
  matching unless a person chooses, seeing the count.
- **The cap counts automation messages only,** not routine mail (a booking confirmation is not
  counted); 3 a week and 1 a day, lower only.
- **Quiet hours apply to every automation message,** email included.
- **A rule a sending automation uses is changed by a person only,** seeing the difference.
- **One open card per person per pipeline.**
- **Stage 53's four seeded drafts are replaced** by the gym product's starters; the CRM gets none.
- **An unedited starter that sends on its own is never changed in silence;** an edited one is
  never overwritten.

## Risks

- **Security:** a business's words sent with no person approving each one. The guarantees are stage
  53's (a published version, marks on every value, links only to the business's own site, the
  reply-to an admin allowed) plus the rails; step 5 needs the depth of review routine mail had. A
  version published by the product is a new kind of publisher: only shipped code can make one.
- **Mail floods:** a rule changed to match hundreds, an import, a new automation. Covered by the
  baseline, bulk writes entering nobody, the count shown at switch-on, 200 entries a day, and the
  cap; to be tested with a seeded gym of thousands.
- **Cost:** the daily run reads every rule's measures for every member. Estimated at a few hundred
  thousand rows a day for a gym of 5,000 with ten rules, well inside D1's allowance, but measured
  with rows-read tests, not trusted. The last-month preview is 30 runs of a rule: on demand, never
  scheduled.
- **The last-month preview can only be as good as its history:** signals keep only the last time,
  so a When on a brand new rule is replayed from tallies and records, and some measures (failed in
  a row) have no past; the preview says so rather than guessing.
- **Privacy:** tallies are a visit history; like signals they are in no `rec_*` view, export or
  dashboard, readable only as the Person is, and erased with them.
- **Consent and the law:** which messages need a yes is for the business to confirm with its
  lawyer; the site claims no compliance.
- **Deliverability:** automation mail from the same sender as booking confirmations (stage 53's
  risk, unchanged).

## Status

Spec agreed (owner, 2026-12-01). Each build step changes its own line here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — built — PR #618 — Measures: the declaration, tallies, failed in a row, sign-up answers: `measures` in six shapes and `counted`/`leaves` on signals (SDK, checked, refused at runtime, listed by `cos ext check`); `core_person_tally`, `core_person_answer` and `core_subscription.failed_in_row` kept in the write's batch (migration 1610); merge and erase; Bookings, Memberships, Forms and Ticketing declare theirs. Left for step 2: the 26-week trim, and the compiler that reads the shapes. The gym's sign-up form with its facts ships with the starters (step 8).

- **Step 2** — not built — needs: step 1 — Rules: the compiler, matches, reasons, preview, starts and stops

- **Step 3** — not built — The Pipelines pack

- **Step 4** — not built — Automations a gym edits: the document widened, pack Thens, the product publisher

- **Step 5** — not built — needs: step 2, step 4 — The engine and the guard rails

- **Step 6** — not built — needs: step 5 — Nudges on Today

- **Step 7** — not built — needs: step 5 — The last-month preview

- **Step 8** — not built — needs: step 5, stage 81 step 2 — The starting set

- **Step 9** — not built — needs: step 2, step 3 — Rules and pipelines on screen

- **Step 10** — not built — needs: step 5, step 6, step 7 — Automations on screen

- **Step 11** — not built — needs: step 8, step 9, step 10 — Docs and the ADR notes

- **Step 12** — not built — needs: step 3, step 8, step 11 — Lifecycle as a pipeline in the CRM product; the Lifecycle pack retired

## Questions for the owner

None open. His answer on Lifecycle is decision 12 under "Decided by the owner"; the spec's five
questions are decisions 1 to 5 under "Decided by this spec".
