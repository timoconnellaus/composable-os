# ADR 0100: Stage behaviour and object contract additions

Status: accepted, 2026-11-05 (stage 4b build). Refines ADRs 0023, 0024 and 0026.

## Context
ADR 0026 puts Deals in a shipped extension built only on the public contract, with stage rules
"enforced in operations, so they apply to every actor". Extension objects are written by the
generic `record.*` operations, and stage 3's contract had no way to say what a stage is, which
fields a stage needs, or that probability, status and the won/lost date follow the stage. Running
extension code on every write (a "before write" hook) would make every deal update a Dynamic Worker
call, and its result could not be simulated for the approval queue without running it again.

## Decision

**A declarative stage behaviour.** An object may declare `stages` (SDK `StagesSpec`):

- `field`: its relation (one) to a stage object of the same extension;
- `stage.type` (a select with `open`, `won`, `lost`), `stage.order`, and optionally
  `stage.requiredFields` (a multiSelect whose options are the object's field names),
  `stage.probability` and `stage.group` (the stage's pipeline);
- optionally `group` (the record's pipeline, matching `stage.group`), `probability`
  (`{ field, overridden }`), `closedDate`, `status` and `requiredByType`.

The host enforces it inside `record.create`, `record.update` and the record CSV import
(`packages/core/src/records/stages.ts`), so it holds for people, MCP clients, Code Mode scripts,
extensions and approved pending actions alike, and in the approval queue's dry run:

- A record without a stage starts in its group's first stage (by order); a stage alone sets the
  group; a stage of another group is refused; changing the group without a stage moves the record
  to the new group's first stage.
- Entering a stage (or creating a record in one) needs every field the stage lists plus
  `requiredByType[type]` to have a value. Later writes may not empty them. A refusal is a
  `StageRuleError`: code `invalid_input` and details
  `{ rule, object, field, fields, labels, stage: { id, title, type } }`; `field` is the first missing
  field, which a UI asks for.
- `probability` follows the stage's default unless set by hand; setting it marks `overridden`,
  clearing `overridden` resets it.
- `status` mirrors the stage type; `closedDate` is set on entering a won or lost stage and cleared on
  reopening. Both must be `readOnly` fields.
- Every stage change closes the record's current `core_stage_history` row and opens a new one
  (entered and left times, stage, group, stage type, who) in the same batch (migration 0100).
  `crm_stage_history` exposes it to `query.sql` with `days_in_stage`.
- When the stage field is `track: "timeline"`, the timeline post reads "Moved to <stage>" and its
  change carries the stage titles (`beforeLabel`, `afterLabel`).

**Other object keys.**

- `readOnly` on a field: set only by the host (the stage behaviour), refused by record operations.
- `timelineLinks`: relation fields whose records also get the object's timeline posts (a deal's
  moves appear on its organisation's timeline). `RecordChange.timeline` carries the subject, links
  and labels to the pipeline.
- `indexes`: up to 16 indexes of up to 4 own single-valued fields. The reconciler creates them as
  `<table>__<column>[__<column>…]` partial indexes on live rows (`WHERE deleted_at IS NULL`, which
  the `crm_x_*` views always filter on) and drops ones it owns that are no longer declared.
  Migrations still never touch `x_*` tables.
- `seed`: records inserted once, in the install batch that creates the object, with deterministic
  ids (`rec_0000000000` + a hash of extension, object and key) so seeds can reference each other
  (`{ seed: "newBusiness" }`) and demo data can name them. Later releases never re-apply seeds, so
  people may edit or delete them. Seeds do not run the stage behaviour.
- `navigation`: `main` (sidebar, default), `settings` (Settings → set-up, e.g. pipelines and
  stages) or `none` (reached from other records, e.g. deal participants).

All of it is validated by `extension.check` (`packages/sdk/src/behaviour.ts`) with structured
issues, so AI-written extensions can declare their own stage-like objects.

## Consequences
- Stage rules cost one stage read per write (cached per call during an import) and two
  stage-history statements per move. A stage move reads well under 200 rows
  (`packages/core/test/deals.test.ts`).
- The behaviour is deliberately narrow: one stage field per object, required fields, probability,
  status and a closed date. Automations on stage change are stage 5.
- Deleting a deal leaves its stage history; queries join the live `crm_x_deals_deal` view.
- 4a's `recordTabs`, `recordPanels` and `settings` are separate additions on the same contract
  version.

## Amended 2026-11-20 (stage 25, ADR 0425)
`stages` now runs on the transition engine it shares with `states`
([ADR 0425](0425-one-transition-engine-for-stages-and-states.md)). The declaration and every rule
above are unchanged, and Deals' tests pass without edits. What moved:

- The rules are `stagesLifecycle` in `packages/core/src/records/stages.ts`; the required-field
  check, the history statements and the "Moved to" name are the engine's
  (`records/transitions.ts`).
- `core_stage_history` became `core_transition_history`, the engine's history for both forms
  (migration 0420): `stage_id` and `stage_type` are `position_id` and `position_type`, and it
  gains `form` (`stages` for these rows) and `entered_as`. Every earlier row was kept. The view is
  `rec_stage_history` (renamed from `crm_stage_history` by migration 0380) and returns stage rows
  with the names and columns it had.
- "Every actor" above means everyone who works for the organisation. Stage moves are for `staff`
  and the `host`; a customer (stage 22) is refused with `stage_move_not_permitted`.
- `StageRuleError` is a `TransitionRuleError`. Its code and details are as described above.

## Amended 2026-11-24 (stage 39, ADR 0750)
A stage's `requiredFields` options and `requiredByType` may now name a read-only field (not a
formula, the stage field or a field the behaviour keeps): a fact the host sets, such as the time a quote was accepted. No
caller can enter the stage until the host has set it. The refusal names such fields first and
carries `setByHost`. Such a fact is written only by the host or a person's own tool, and the
stages that wait on one are changed only by an admin in person. See
[ADR 0750](0750-stage-rules-on-host-facts.md).

## Amended 2026-11-30 (stage 79 step 2, [ADR 1000](1000-places-and-presets-how-a-business-sees-the-admin.md))
An object no longer enters the menu by default.
- **`place` replaces `navigation: "main"` and `navigationOrder`.** An object suggests the place
  its list goes in: `place: { key, order? }`, a neutral camelCase place key (`bookings`, `people`,
  `team`) that packs share and a business's preset maps to its own place, and the list's position
  among what else suggests that place (default 100). An object with no `place` is in no menu: it
  is reached by links and by search only.
- **`navigation` is `settings` or `none`** (the default). A set-up object (`settings`) may name
  the `place` its list sits under in Settings. `none` with a `place` is refused.
- **The old keys are refused by name.** The contract check answers `navigation: "main"` and
  `navigationOrder` with what replaced them, so `cos ext check` and an install say what to write.
  A definition stored before this (an organisation's own extension) is still read: its list is in
  no menu until its manifest names a place.
- **`schema.objects`** gives `place` (`{ key, order }` or null). It still gives `navigation`
  (`main` now means "has a place") and `navigationOrder` (the place's order), derived, so a client
  compiled against the API before this reads what it read (ADR 0417).
