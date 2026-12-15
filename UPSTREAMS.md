# Upstreams

Code and designs we take from other projects. Vendored code records the exact upstream commit it
tracks; to pick up upstream changes, review the diff since that commit and port deliberately.

| Upstream | License | What we take | Vendored? | Tracks commit |
| --- | --- | --- | --- | --- |
| [cloudflare/cloudflare-os](https://github.com/cloudflare/cloudflare-os) | Apache-2.0 | Gatekeeper interface, `gatekeeper-kit`, `mcp-shared`, the MCP, Slack, email, ZoomInfo and web search gatekeepers, and the logger and configurator authoring API they need (stage 6; the Google and Microsoft gatekeepers were vendored too, until stage 73 step 8 replaced them with our own calendar gatekeepers); release bundle tooling pattern (stage 8) | Yes, see below | `a3ba4746b58f1ef8e2252f8bac6b6377099202f0` (vendored 2026-11-04; `e51bda9cb946973c63e58a5c14af3883fc0ee83d` was reviewed for stage 0) |
| [shadcn/ui](https://ui.shadcn.com) | MIT | Components in `packages/ui/src/components` and `src/hooks`, generated with the `shadcn` CLI (4.23.0, new-york, neutral) | Generated copies | n/a (registry, 2026-11-04) |
| [emilkowalski/skills](https://github.com/emilkowalski/skills) | MIT | The `animate` agent skill (`skills/animate/SKILL.md` and the `RECIPES.md` it references), copied unchanged to `.claude/skills/animate/` with the repository's `LICENSE`. The landing page (`apps/marketing`) follows it for all motion | Yes, unchanged | `c8a79627b59d72d764d6ab6f2c87c09a48169833` (copied 2026-11-05) |
| [Lucide](https://lucide.dev) | ISC | Icons, as npm dependencies: `lucide-react` in `packages/ui` and the web blocks, `lucide-react-native` (with `react-native-svg`, MIT) in `blocks/native-base`. The screens app draws the native blocks' icons with `lucide-react` | No (dependency) | n/a |
| [Fontsource](https://fontsource.org) | OFL-1.1 (fonts), MIT (packages) | Poppins for the landing page, as an npm dependency (`@fontsource/poppins` 5.3.0). Only the latin subset and four weights are used, self-hosted from the site | No (dependency) | n/a |
| [borghei/Claude-Skills](https://github.com/borghei/Claude-Skills) | MIT with the Commons Clause (the skill may not be sold) | The `landing-page-generator` agent skill (`marketing/landing-page-generator`: `SKILL.md`, `references/`, `scripts/`, `assets/`), copied unchanged to `.claude/skills/landing-page-generator/` with the repository's `LICENSE`. All work on the landing page (`apps/marketing`) follows it and runs its three checks | Yes, unchanged | `25bf86b89c6c1e63f433a5b65e8cfcb6cf0b7ad3` (copied 2026-11-21) |
| [conorbronsdon/avoid-ai-writing](https://github.com/conorbronsdon/avoid-ai-writing) | MIT | The `avoid-ai-writing` agent skill (`skills/avoid-ai-writing`: `SKILL.md`, `references/patterns.md`, `scripts/`, `detector/`, `examples/`, `agents/`), copied unchanged to `.claude/skills/avoid-ai-writing/` with the repository's `LICENSE`. One local addition: a `package.json` there marking its scripts CommonJS, because this repository's packages are ES modules. Every word a person reads (screens, messages, sites, docs for customers) passes it (U41 in `docs/ui-rules.md`) | Yes, unchanged | `8a588e8bbe310d9efa57002c861068df9924babf` (copied 2026-12-08) |
| [cloudflare/agents](https://github.com/cloudflare/agents) (`agents` 0.33.0 on npm) | MIT | The browser side of its voice protocol, vendored into `packages/agent-voice/src/vendor/` when stage 72 step 6 removed the Agents SDK from the repository: `client.ts` (`VoiceClient`), `types.ts` and `errors.ts` from `packages/agents/src/voice/`, taken from the published package's source maps, with upstream's `LICENSE`. `types.ts` and `errors.ts` are unchanged. Local changes in `client.ts`: no default transport (PartySocket is not taken; the caller passes its own), the browser diagnostics replaced by a quiet stand-in, imports naming their files, and four `?? 0` / `?.` changes for our stricter type checks. The server side is our own (`packages/agent-voice/src/call.ts`), speaking the same wire; the SDK's `SentenceChunker` is ported in `src/sentences.ts` | Yes, modified | `agents@0.33.0` (vendored 2026-12-15) |

## Vendored from cloudflare-os

All at `a3ba4746b58f1ef8e2252f8bac6b6377099202f0`, copied by `scripts/vendor-gatekeepers.mjs`.
Each package's `UPSTREAM.md` has the full detail and the procedure for pulling upstream changes.
Every package carries upstream's `LICENSE` and a `NOTICE`. Vendored source files that differ from
upstream start with a `// Vendored from cloudflare/cloudflare-os@… Modified locally` comment.

| Package | Upstream path | Taken |
| --- | --- | --- |
| [`@composable-os/gatekeeper-interface`](packages/gatekeeper-interface/UPSTREAM.md) | `packages/workshop-shared/src/gatekeeper.ts`, `scripts/assert-workerd.ts` | Those two files only, unchanged |
| [`@composable-os/gatekeeper-observability`](packages/gatekeeper-observability/UPSTREAM.md) | `packages/observability` | The logger and observability context, unchanged |
| [`@composable-os/gatekeeper-configurator-ui`](packages/gatekeeper-configurator-ui/UPSTREAM.md) | `packages/configurator-ui` | The authoring API (`src/index.ts`, `src/runtime/options.ts`), unchanged |
| [`@composable-os/gatekeeper-kit`](packages/gatekeeper-kit/UPSTREAM.md) | `packages/gatekeeper-kit` | All of `src`, `__tests__` and docs |
| [`@composable-os/mcp-shared`](packages/mcp-shared/UPSTREAM.md) | `packages/mcp-shared` | All of `src`, `__tests__` and docs |
| [`@composable-os/gatekeeper-mcp`](packages/gatekeeper-mcp/UPSTREAM.md) (Worker `cos-gatekeeper-mcp`) | `packages/gatekeeper-mcp` | All of `src`, `__tests__` and README |
| [`@composable-os/gatekeeper-slack`](packages/gatekeeper-slack/UPSTREAM.md) (Worker `cos-gatekeeper-slack`) | `packages/gatekeeper-slack` | All of `src` (tests included) and README |
| [`@composable-os/gatekeeper-email`](packages/gatekeeper-email/UPSTREAM.md) (no Worker: a module of the connections process, stage 73) | `packages/gatekeeper-email` | The types and the configurator in `src`; the Worker deleted, the README, mailbox rules and parser ours. Inbound mail only, through SES |
| [`@composable-os/gatekeeper-zoominfo`](packages/gatekeeper-zoominfo/UPSTREAM.md) (Worker `cos-gatekeeper-zoominfo`) | `packages/gatekeeper-zoominfo` | All of `src` and README |
| [`@composable-os/gatekeeper-websearch`](packages/gatekeeper-websearch/UPSTREAM.md) (Worker `cos-gatekeeper-websearch`) | `packages/gatekeeper-websearch` | All of `src`, `__tests__`, README and AGENTS.md |

Local changes, in summary:

- **Renames.** Package scopes `@gadgets/*` → `@composable-os/*` (`workshop-shared/gatekeeper` →
  `gatekeeper-interface/gatekeeper`, `observability` → `gatekeeper-observability`,
  `configurator-ui` → `gatekeeper-configurator-ui`); Worker names `gatekeeper-*` →
  `cos-gatekeeper-*`. (Before the first rename, ADR 0190, these were `@crm/*` and `crm-gatekeeper-*`;
  Stage 9 changed the scope and Worker prefix in the vendored sources mechanically, nothing else.
  Stage 20 (ADR 0400) renamed the scope and the Worker prefix again, to `@composable-os/*` and
  `cos-gatekeeper-*` (a release names them for the product, e.g. `crm-gatekeeper-*`), again
  mechanically. The vendored packages keep their Apache-2.0 `LICENSE` and `NOTICE`.)
- **Replaced with our own files:** every `package.json` and `tsconfig*.json` (they extend
  `@composable-os/config/tsconfig.vendored.json`: strict, without our extra checks, so vendored files stay
  identical to upstream), the Workers' `wrangler.jsonc` (upstream generates it from
  `cloudflare.config.ts`; ours is hand-kept, internal-only and without account IDs), and their
  `worker-configuration.d.ts` (regenerated by `scripts/gatekeeper-worker-types.mjs`, a port of
  upstream's post-processing).
- **Removed:** Vite+ task files (`vite.config.ts`), `cloudflare.config.ts`, Slack's
  `deploy-inputs.json`, mcp-shared's
  `worker-configuration.d.ts`. Not taken: the rest of `workshop-shared`, observability's error
  reporting, metrics and tracing, configurator-ui's runtime and build, and `@gadgets/scripts`
  (except `assert-workerd.ts`).
- **Configurator frames:** we don't vendor upstream's configurator-ui runtime. The CRM renders the
  configurator specs (`src/configurator/*-configurator-ui.tsx`, unchanged) natively with its own
  shadcn runtime (`apps/app/src/components/integrations/configurator`) and drives each gatekeeper's
  `ui` capability through the server. The frames the vendored sources still import,
  `packages/gatekeeper-{mcp,slack,email,zoominfo}/src/generated/*.txt`,
  are generated and git-ignored: `scripts/gatekeeper-configurator-frames.mjs` writes a tiny
  document naming each spec, run by those packages' `typecheck`, `test` and `build` and by
  `scripts/dev-setup.mjs`.
- **Tests:** upstream's suites run unchanged (Node and workerd). The gatekeeper Workers pin `vite` 7.3.6 for their tests because Vite 8
  does not lower capnweb-validate's decorators, and each has an added workerd smoke test of its
  vendor entrypoint. Email and ZoomInfo have no upstream tests.
- **Sync check:** `pnpm upstream:check` (`scripts/upstream-sync-check.mjs`) fetches upstream's
  latest `main` and reports, per vendored package, the files and commits since the recorded
  commit. CI runs it weekly as the informational `upstream-check` job.
- **Lint:** Biome skips the vendored `src`, `__tests__` and `testing` directories so upstream diffs
  stay portable. Our own files in those packages are linted.

## Our own gatekeepers (not vendored)

Written for this CRM on the vendored `gatekeeper-kit` and `gatekeeper-interface` (stage 6a,
ADR 0114). They have no `UPSTREAM.md`, are linted normally, and use no capnweb-validate decorators.

| Package | Worker | What it does |
| --- | --- | --- |
| [`@composable-os/gatekeeper-email-send`](packages/gatekeeper-email-send/README.md) | none: a module of the connections process (stage 73) | Sends email through Amazon SES (`email.send`, `email.internal`, and the host's `email.signin`, ADR 0456) |
| [`@composable-os/gatekeeper-text`](packages/gatekeeper-text/README.md) | none: a module of the connections process (stage 73) | Sends the host's texts and checking codes through the business's own text provider (`text.send`, `text.routine`, ADR 0672) |
| [`@composable-os/gatekeeper-slack-post`](packages/gatekeeper-slack-post/README.md) | `cos-gatekeeper-slack-post` | Posts to Slack and sends DMs as the bot of the same Slack app as the vendored read-only gatekeeper (`slack.post`, `slack.dm`, and `slack.dm.member`, auto-approvable for DMs to workspace members) |
| [`@composable-os/gatekeeper-webhook`](packages/gatekeeper-webhook/README.md) | none: a module of the connections process (stage 73) | Receives signed webhooks and delivers typed events (ADR 0113) |
| [`@composable-os/gatekeeper-payments`](packages/gatekeeper-payments/README.md) | none: a module of the connections process (stage 73) | Takes payments on Stripe's (or the fake provider's) hosted page, verifies its webhooks and refunds through approval (`payments.refund`, ADR 0429) |
| [`@composable-os/gatekeeper-google`](packages/gatekeeper-google/README.md) | none: a module of the connections process (stage 73 step 8) | Reads a staff member's Google calendar for sync, by OAuth. Our own; it replaced the vendored Google Workspace gatekeeper, whose other services were not ported (ADR 1310 decision 29) |
| [`@composable-os/gatekeeper-microsoft`](packages/gatekeeper-microsoft/README.md) | none: a module of the connections process (stage 73 step 8) | Reads a staff member's Outlook calendar for sync, by OAuth. Our own; it replaced the vendored Microsoft 365 gatekeeper, whose other services were not ported (ADR 1310 decision 29) |

## Ported, not vendored: release tooling (stage 8)

`scripts/release/manifest-lib.ts`, `build-release.ts` and `packages/release` follow Cloudflare OS's
`scripts/release` (`manifest-lib.ts`, `hash-lib.ts`, the golden-file test, candidate → promote) as
reviewed at `a3ba4746b58f1ef8e2252f8bac6b6377099202f0`. Nothing is copied: the code is ours, and
differs where ADR 0160 says (one tarball on GitHub Releases instead of an R2 mirror, several ESM
modules per Worker, explicit resources and secret sources, no router).

## Proposed upstream changes

Found in the Cloudflare cost audit (`docs/research/cloudflare-cost-audit.md`, section 5). They can
only be fixed inside vendored code, so we propose them upstream instead of patching locally:

V1 to V3 and the Google and Microsoft rows of V4 are withdrawn (2026-12-15): stage 73 step 8
replaced the vendored Google and Microsoft gatekeepers with our own read-only calendar gatekeepers,
and their other services were not ported. They are kept below as the record of what was proposed.

- **V1, Gmail watch label filter** (`gatekeeper-google/src/google-api.ts`, `watch()`): send
  `labelIds: ["INBOX"]` with `labelFilterBehavior: "include"` in the `users.watch` body, so reads,
  label changes and drafts stop triggering pushes (300–1,000 a mailbox a day today), and skip the
  second `getProfile` when the history is empty. Our sync does not depend on it: catch-up and
  ingest dedupe make extra pushes harmless, only wasteful.
- **V2, token caching in hook drivers** (`gatekeeper-google/src/gmail-hooks.ts`, `chat-hooks.ts`):
  wrap the drivers' access-token fetches in `AccessTokenCache`, as the facets already do, saving
  about three DO requests a sync. Our own gatekeepers (`gatekeeper-slack-post`) cache tokens per
  facet already.
- **V3, delete feeds for mail and calendar sync** (found in stage 6a): the sessions expose no way
  to learn what was deleted. Proposed: on `GmailScopedSession`, a `listChanges(sinceHistoryId)`
  over Gmail `users.history.list` returning `messageAdded` and `messageDeleted` ids plus the next
  history id (the hook driver already tracks history ids); on the Outlook session, a
  `listChanges(deltaToken)` over Graph `messages/delta` returning changed ids and `@removed` ids;
  the same for Outlook Calendar (`events/delta`) and Google Calendar (`events.list` with
  `syncToken`, which returns cancelled items). Until then the CRM reconciles deletes by listing
  windows (ADR 0112), which is complete but slower (hours, not seconds).

- **V4, erasure inside gatekeeper storage** (found in the erase-completeness audit, ADR 0320 and ADR 0019
  amendment). Each bound resource is a Durable Object facet of the connection's `IntegrationHost`,
  with its own storage that only the vendored gatekeeper code can read. Some of it can hold mail
  to or from a person after a CRM erase, and no gatekeeper offers a way to remove it:

  | Where | What it holds | Retention today |
  | --- | --- | --- |
  | `gatekeeper-email-send` journal (`core_connection_action`, since stage 73) | a queued send: sender, recipients, subject, body | until settled; a settled row keeps only its class and copy key, never the message |
  | `gatekeeper-email-send` `history:` (`core_connection_state`, since stage 73) | recipients and subject of each sent or rejected email | the last 200 entries, no age limit |
  | `mcp-shared` `ActionStore` (`mcp_actions`) | MCP tool call arguments and results | the last 100 settled actions, no age limit |
  | `gatekeeper-microsoft` journals (`retainApplied: true`) | applied Outlook, Calendar and SharePoint actions (mail args) | 30 days after apply (`RETAINED_ACTION_TTL_MS`, housekeeping in `binding.ts`) |
  | `gatekeeper-google` Gmail store (`gmail.ts`, `gmail-state.ts`) | pending actions, CRM-created draft state (recipients), forward sources and uploaded attachment chunks | actions until decided; files pruned when unreferenced (50 MiB cap); draft state until the draft is deleted; sent receipts (message ids only) kept |
  | `KvTtlCache` entries (`gatekeeper-kit/src/cache.ts`), e.g. Outlook `wroteTo:<address>` | a correspondent's address in the key | stale entries are not swept, only overwritten or dropped by `invalidateAll()` |

  Proposed: a `redact(match: (text: string) => boolean)` on `ActionJournal` (rewrite a matching
  record's action payload to a tombstone, keeping its id, state and fence so no decision is lost
  or replayed), a `redact(terms)` on `mcp-shared`'s `ActionStore` (args and result to
  `{"erased":true}`), a bounded `forget(terms)` on the email-send history, a `sweepExpired()` on
  `KvTtlCache`, and one facet RPC, `eraseSubject({ terms, names })`, that a gatekeeper implements
  over all of these. The host would call it on every facet before an erase commits, failing the
  erase if one cannot be reached, as it does for assistant conversations.

  Our own `gatekeeper-email-send` now scrubs one store for one kind of mail (stage 44 step 8,
  ADR 0646): an erased acceptance's copy, by the host's own agreements queue only
  (`scrubAgreementCopy`): its journal records go and its history lines lose their recipients and
  subject. Other sends stay as the table says.

  Until then (our side): the host stores nothing from mail itself (sync state holds cursors, and
  its error text has mail addresses replaced, `syncErrorText` in `apps/runner`); the mirrored
  outbound actions in the database (`core_pending_action`) are redacted by erase; and the windows above are
  documented in ADR 0019's amendment. Disconnecting a connection deletes all of its facets and
  their storage (`IntegrationHost.disconnect`), which is the complete remedy an admin can apply
  today when an erasure request must reach these stores.

## Local changes to vendored code

- `packages/ui` shadcn components: the CLI resolved the `cn` helper to a bare `"cn"` package; imports
  were changed to `@composable-os/ui/lib/utils`. Files are formatted by Biome. `noDocumentCookie` and
  `useExhaustiveDependencies` are switched off for these files (biome.json) to stay close to
  upstream. The theme in `src/styles/globals.css` is the standard neutral theme plus a `--success`
  colour. `select.tsx` has two local changes (2026-11-30, ADR 0424 as amended): a `none` prop
  on `Select`, the words for no choice, listed first and giving `""` (Radix refuses an empty item
  value), and `max-sm:min-h-11 pointer-coarse:min-h-11` on the trigger and the items (44px targets
  on a phone, U10). A third (2026-12-11): `max-w-full` on the trigger and `min-w-0` on its value, so
  a trigger stretched across a narrow box (the program builder's week select on a 320 px phone)
  stays inside it and its value is cut short rather than running past the edge. Keep all three
  when the component is regenerated. `field`, `item`, `empty`, `toggle` and
  `toggle-group` were added from the registry on 2026-11-30 (CLI 4.23.0, `shadcn view`): `field.tsx`
  compares with `===` and keys its error list by message (Biome), `toggle.tsx` has the same 44px
  classes as the select, and `useSemanticElements` is off for these files (`role="group"` on
  `Field`, `role="list"` on `ItemGroup`, as upstream). Local additions, 2026-11-30 (issue #577,
  step 4): `button.tsx` has a `size="inline"` (a button that reads as words in a sentence; stage 96
  step 9: its corners are the brand's, `rounded-[var(--button-radius,var(--radius-md))]`, not
  `rounded-md`) and
  `item.tsx` an `ItemButton` (a whole row that is pressed, 44px on a phone), `sheet.tsx` a `size` on
  `SheetContent` (`wide`, 480px at a desk; 2026-12-10, the design's Sheet size), `table.tsx` a
  `scroll={false}` (no scrolling container, for a table in a scroller of its own) and `alert.tsx` a
  `warning` variant; `picker.tsx`,
  `empty-state.tsx` and `hooks/use-forget-on-leave.ts` are ours, not the registry's. Stage 95 step 8:
  `field.tsx`'s `FieldContent` keeps the column's gap over a description that an error follows, and
  `tabs.tsx`'s line trigger given `p-0` or `px-0` has no padding round its words. Stage 96 step 2:
  `Field` gives its control an id (`useFieldId`), which its `FieldLabel` points at and an `Input`,
  `Textarea` or `SelectTrigger` in it takes when given none; an `Input` or `Textarea` given a
  `value` drops its `defaultValue` (a screen's sample under a controlled field); a `RadioGroup`
  ends that naming for what it holds (`WithoutFieldId`), so a choice's `FieldLabel` labels the
  item it wraps. Keep them when the components are regenerated.
