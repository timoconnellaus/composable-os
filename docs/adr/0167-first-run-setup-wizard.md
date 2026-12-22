# ADR 0167: First-run setup wizard

Status: accepted, 2026-11-05 (stage 8 build).

## Decision
- **When:** `core_setup` (migration 0161) starts `pending` on a fresh install (no human users when
  migrations run) and `skipped` on a deployment upgraded into stage 8. While it is pending or in
  progress, an admin's navigation in the app redirects to `/setup` (`getSession` reports
  `setupOpen`). Members are never redirected.
- **Steps** (`/setup`): 1. the admin's account (Better Auth: the first sign-up is the admin;
  Cloudflare Access: confirm the identity); 2. organisation name, logo (a small data: URL), base
  currency and timezone (`settings.update`); 3. AI: "Use Workers AI only for now" (`aiMode:
  "workers-ai"`; per-role providers come with stage 7a's Settings → AI); 4. approval policy preset
  (`policy.update`); 5. optional: connect Google or Microsoft (Settings → Integrations) or import a
  CSV; 6. optional sample data.
- **Skippable and resumable:** every step saves the step reached and non-secret answers
  (`setup.save`); Skip and Finish close it (`setup.finish`); Settings → General reopens it
  (`setup.restart`).
- **Sample data:** `sample.install` creates 3 organisations, 6 people with affiliations and 3 tasks
  through the ordinary operations (audited, searchable), marked "(sample)", and records their ids in
  `core_sample_records`. `sample.remove` erases exactly those (tasks deleted, people and
  organisations erased) in one click, from the wizard or Settings → General.
- Every change is an operation; the wizard's own operations only track progress (`setup.*`, human
  admins, never MCP).

## Consequences
- The e2e global setup skips the wizard once; `setup-wizard.spec.ts` reopens it and walks it at desktop
  and phone sizes, including Workers AI only and sample data install and removal.

## Amendment, 2026-11-06: the AI step shows the real configuration
Step 3 offered one choice, "Use Workers AI only for now", and saved `aiMode: "workers-ai"`. Nothing
read `aiMode` but a label on Settings → General; the model registry (ADRs 0150, 0192, 0203) never
did. So a deployment installed with the `deepseek-flash` preset was told it used Workers AI.

- Step 3 now shows what the roles resolve to, from `ai.settings` (the data behind Settings → AI):
  which provider and model run which roles, whether that comes from the shipped defaults, the deploy
  configuration or Settings → AI, and each provider in use that is not ready (a missing key, say).
  Its choices are the real ones: keep it, or open Settings → AI to switch a role or add a key. A
  preset is deploy configuration (`--model-roles`); the admin layer has no preset, so the wizard
  does not offer one. Continuing saves only `{ ai: true }` as the step's answer.
- `aiMode` is removed: the `settings.get`/`settings.update` field, the `ai_mode` setting (a stored
  row is ignored) and the General label. `settings.update` strips unknown keys, so an older client
  that still sends `aiMode` keeps working.

## Amendment, 2026-12-22: a product may require the time zone before setup closes
The owner decided that a gym's time zone is required at setup: classes, programs and the wall
screens count the gym's day in it. A product says what the owner must choose before the wizard
closes with `setupRequires` in its `product.ts` (`["timezone"]`; the Gym declares it, the other
products do not). While one is not chosen, `setup.status` names it in `needs`, `setup.finish` is
refused (completed or skipped alike), and the wizard offers no Skip; the Organisation step's time
zone starts at the device's zone, as before. An organisation set up earlier with no zone is not
asked again and counts in UTC until an admin sets it in Settings → General.

## Amendment, 2026-12-22: a product may have one setup screen in place of the steps
The owner agreed the gym's setup as one screen (the mock-ups in `.kim/mockups/gym/setup/`): "Your
gym" asks the gym's name, time zone, country and currency, then the admin lands on Today. The six
steps stay for every other product.

- **Declared by the product.** `setupScreen` in `product.ts` gives the screen's heading, the
  label of the business's name, what that field says when empty, and the "Get started" items
  (each a label, where the menu has it, and what it opens: a listed pack's list, or the import of
  people). The product check holds each list to a pack the product lists. The Gym declares it; the
  CRM and the fixture do not.
- **One source of truth.** The screen reads `settings.get` and saves with `settings.update`
  (`orgName`, `timezone`, `country`, `baseCurrency`), then calls `setup.finish`. It stores nothing
  of its own, so Settings shows the same values. The gym has no single "Gym details" page yet
  (name, logo, time zone, currency, country, site address); until it does, Settings → General
  links to this screen, which then offers Save and Cancel instead of Continue.
- **The time zone is required and cannot be skipped.** The field starts at the device's zone and
  can be changed; a device that reports none (UTC) leaves it empty. The screen has no Skip, and
  `setup.finish` is refused without a zone, as before.
- **The name is required by the host too.** `name` is a setup requirement beside `timezone`, and
  the Gym declares both: `setup.finish` is refused while the organisation has no name, and the
  screen opens again for an admin if the name is later emptied.
- **Country and currency follow only in a first setup.** There the country starts as the zone's
  and the currency as the country's, and a pick of either moves the one that follows it. A gym
  already running (one sent to the screen for its zone, or one that opened it from Settings)
  keeps the country and currency on file whatever zone or country is picked: each changes only
  when the admin changes that field, because a new currency relabels every amount and converts
  none.
- **A gym set up earlier with no zone, or no name, is now asked.** This replaces the last sentence of the
  amendment above. For a product with a setup screen, `setup.status` reports `open` while
  something it requires is not chosen, whatever the setup row says, and the app sends an admin to
  the screen (`setupGate`, read by the session). The screen is filled in from the settings on
  file; choosing a zone closes it. A product with the wizard is not reopened this way.
- **Get started.** Closing a first setup (the row was `pending`) on the product's screen marks
  the list open in `core_setup.data`. `setup.status` then gives an admin the product's items whose
  pack is installed, and Today shows them until an admin dismisses the list
  (`setup.dismissGetStarted`, human admins, never MCP). Nothing on it is required, and an item is
  not ticked off when it is done. A gym already running gets no list.
- **The frame.** An admin sees the screen without the menu: the top bar with the business's name
  and the account menu. Anyone else who opens `/setup` is told an admin sets it up; the host
  refuses their `settings.update` and `setup.finish` whatever the page shows.
