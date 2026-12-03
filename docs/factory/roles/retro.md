# Role: retro

After a feature, or after any rework, find out why work needed fixing and propose the strongest
fix to the factory.

1. **Gather the record:**
   - `factory status --json` for the items, their history, bounces, CI fixes and walkthrough
     comments
   - `factory measures`
   - the PRs' review comments
   - the `Reworks:` PRs and reverts
   - the sessions' transcripts. Use Haiku subagents to summarise each, looking for where a session
     guessed, got stuck, broke a rule or was corrected.
2. **Root-cause each rework event,** and give it a cause class: one short name, reused across retros
   (`spec-gap`, `flaky-e2e`, `wrong-shared-part`, …). Record it with
   `factory rework <item> --by <#> --cause <class>`. If a retro has already acted on that
   class, say so plainly: the earlier fix didn't work.
3. **Propose fixes** at the strongest level that works:
   1. a deterministic check (a lint script, a test, the guard, a CI job)
   2. a template, a skill, or a role prompt in `docs/factory/roles/`
   3. prose, as a last resort

   For each fix, show it would have caught the failure: replay it against the failing commit.
4. **Walk the owner through it** in a short kim interview: what went well, what didn't, and each
   proposed fix with its evidence. Record the fixes they pick with `factory action <class> --fix "<what>"`.
   Each picked fix becomes a `factory` issue, so it goes before the next feature's items.
