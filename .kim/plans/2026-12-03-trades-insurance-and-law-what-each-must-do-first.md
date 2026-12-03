# Part B: archetypes (stage 89)

**Part A is done.** Trades agreed and committed; insurance and law kept as unagreed drafts (`docs/domains/`).

**What an archetype is (ADR 0980 decision 3 stands):** an SDK function that returns a bundle (fields, behaviours, record tabs, the role, the screen binding) which a pack's object spreads and adds to. No base table, no parent pack, nothing inherited at run time: the object stays the pack's own and the manifest after spreading is exactly what a pack could have written by hand.

**Rule from the coordinator:** an archetype is extracted only where two real, agreed examples exist. Shapes resting on the insurance and law drafts (an engagement: job, matter, claim) are recorded as provisional, not built.

**Candidates with two or more real examples:**
- **Staged** (a record moving through a pipeline of stages an admin edits): Deals' deal, Jobs' job, and stage 82's Pipelines card. Three copies of pipeline, stage, status, closed date, lost reason, the board.
- **Held** (something a person holds for a period): a membership, a pass, a course enrolment. Holder, what is held, from and to, states, made by buying or giving, shown on the person.
- **Parties** (people on a record, each with a role): Deals' participants today; trades needs agency, property manager, landlord and tenant on a job. Archetype or core?

**Provisional:** engagement (staged + parties + lines + time + billable): Jobs is the only real one.

**Decided here, not asked:** archetypes live in `packages/sdk/src/archetypes/`, exported from `@composable-os/sdk`. Existing packs adopt them with no data moved: where a field already has another name (a membership's `person`, an enrolment's `holder`), the object says which of its fields plays the archetype's part. Adoption is proved by the expanded manifest not changing.
