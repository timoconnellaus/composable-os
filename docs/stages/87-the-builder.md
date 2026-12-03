# Stage 87: The builder

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Product, Host,
Working copy, Extension proposal, Eject, Extension check, Model role, Client, Registry), ADR
[1090](../adr/1090-the-builder.md) (the decisions this stage builds, accepted); ADRs
[0340](../adr/0340-one-assistant-thread-per-user.md) (the Assistant's agent),
[0041](../adr/0041-extension-authoring-and-proposals.md) (authoring and proposals),
[0022](../adr/0022-approval-queue-and-simulation.md) and
[0032](../adr/0032-mcp-sessions-and-approval-mechanics.md) (recorded calls, simulation, replay),
[0024](../adr/0024-schema-reconciler.md) (nothing dropped), [0009](../adr/0009-model-roles.md) and
[1003](../adr/1003-deepseek-flash-on-workers-ai-and-a-fleets-model-roles.md) (model roles),
[0611](../adr/0611-one-host-a-database-per-client.md), [0614](../adr/0614-clientdb-finished.md),
[0615](../adr/0615-every-entry-decides-the-client.md), [0618](../adr/0618-the-operators-commands-for-a-host-of-many-clients.md)
and [0619](../adr/0619-hostnames-and-cos-front.md) (a host of many clients),
[1002](../adr/1002-products-built-once-added-to-or-bespoke.md) (products and additions),
[1080](../adr/1080-slices-object-roles-and-words-in-files.md) (slices, roles, words),
[0960](../adr/0960-screens-as-published-versions-and-one-desktop-app.md) (screens as versions) and
[1020](../adr/1020-rules-automations-a-business-edits-and-pipelines.md) (rules, automations,
pipelines); stages [66](66-one-host-many-clients.md), [75](75-screen-versions.md),
[77](77-admin-screens.md), [81](81-products.md), [82](82-rules-automations-pipelines.md) and
[86](86-slices-and-roles.md); the plans `.kim/plans/2026-12-01-a-builder-chat-for-each-customer.md`
and `.kim/plans/2026-12-01-designing-the-builder.md` and their mockups in `.kim/mockups/`
(`the-builder.html`, `starting-a-product.html`, `publishing.html`, `the-builder-on-a-phone.html`);
code: `apps/app/src/server/assistant/agent.ts`, `apps/app/src/server/assistant/mcp-client.ts`,
`packages/core/src/operations/extension-authoring.ts`, `packages/core/src/operations/extension.ts`,
`packages/core/src/extensions/install.ts`, `packages/core/src/approvals/`,
`packages/core/src/ai/roles.ts`, `packages/core/src/ai/usage.ts`, `packages/core/src/product.ts`,
`products/src/product.ts`, `products/src/check.ts`, `packages/db/src/registry.ts` (`clientPacks`),
`packages/db/src/sql-export.ts`, `apps/client-db/`, `apps/operator/`,
`packages/extension-check/src/node/test.ts`.

Status: **spec agreed (owner, 2026-12-02).** The owner's decisions are those of his two interviews
of 2026-12-01 and his answer of 2026-12-02 (invited businesses only), recorded in ADR 1090. He asked
for the build to start at once. What the interviews left open is decided below, under "Decided by
this spec, open to override". Build may start.

## Goal

The owner runs a small software consultancy. The operator adds it to the shared host and sends him
his sign-in link. It opens on one question: "What does your business do?" He picks CRM. The builder
fills the screen: chat on the left, his app on the right.

He types: "I need Projects. Each belongs to a client organisation, has a budget, a status and a lead
from my team." Under the reply, a short checklist: a new record, Project, with five fields; linked
to Organisation; a board by status; Projects in the menu after Sales; checks passed. On the right,
Projects is in the menu, outlined as new, with three made-up projects on a board. He points at a
project's page and says "show what's left of the budget". A panel appears.

He presses Publish. The dialog lists four changes in plain words, each with Undo. It says the
checks passed, and that his live data gets the new Project record, empty; the three made-up
projects stay in the preview. He publishes. Everyone in his business sees Projects the next time
they open a page. If it was wrong, History goes back.

Behind that, nothing standard changed: no shipped pack, no block's code, no product's definition.
The consultancy has a product of its own, made in the app, checked as ours are.

## What exists today (from the code, `main` at 2026-12-02)

### The Assistant

- **One thread per person** (ADR 0340): `AssistantAgent` (`apps/app/src/server/assistant/agent.ts`),
  a Durable Object on the Agents SDK, named `user:<userId>` (`threadName`). On a host of many clients
  the ASSISTANT wrapper names it `<client>:<proof>:<name>` and the object checks the name
  (`ClientObject`, ADR 0615's table). Its storage is agent-core's SQLite message store; chat frames
  go over a hibernatable WebSocket; `POST /api/assistant/turn` runs a turn over HTTP.
- **A turn's tools** are an in-process MCP client of our own server (`mcp-client.ts`,
  `connectAssistantMcp`), acting as actor `assistant` for the signed-in person, with origin
  `{ surface: "assistant", sessionId: <thread> }`. A write the gate sends to review becomes a
  pending action in that session's change set, and the session's own reads see it simulated
  (ADRs 0022, 0032). Writes count against `MCP_WRITE_RATE_LIMIT`.
- **Page context** (page, record, selection) rides with each turn in the tail block, never in the
  cached prefix (ADR 0340 item 7, ADR 0341).
- **Model roles** (`packages/core/src/ai/roles.ts`): code asks for a role. `build` is a role
  (ADR 0009; used for extension summaries, ADR 0041, and by `dashboard.ts` and `automation.ts`).
  The Assistant uses `assistant.core` and `assistant.subagent` (ADR 0351). A fleet sets its
  `AI_MODEL_ROLES` with `--model-roles`; a client cannot set its own (ADR 1003).

### Extension authoring

- **The working copy** is each extension's directory in the client's `ExtensionWorkspace` Durable
  Object (runner, one per client), its own git repository (ADR 0041).
  `packages/core/src/operations/extension-authoring.ts` has `extension.read`, `extension.write`,
  `extension.eject`, `extension.apply`, `extension.propose`, `extension.proposal`,
  `extension.approve` and `extension.reject`; `extension.ts` has `extension.list`, `extension.get`,
  `extension.check`, `extension.install`, `extension.rollback`, `extension.disable`,
  `extension.enable` and `extension.dropHidden`.
- **`extension.apply` is `alwaysReview`:** the gate turns `auto` into `review` for every actor, so
  a proposal always waits for a person who approves it from a diff, the host-computed impact and an
  AI summary written by role `build`. Approval refuses if the installed commit moved since the
  proposal (`baseCommit`).
- **What is installed is in the client's database:** `core_extensions` (the commit, the manifest,
  the status), `core_extension_versions` (every commit installed, for rollback),
  `core_extension_objects` and the reconciler's state (migration `0020_extensions.sql`). The code is
  the commit in the workspace. So a second database installed from the same workspace holds a
  different install of the same code.
- **The checks.** `extension.check` runs in the runner what `cos ext check` runs locally: the same
  `@composable-os/extension-check` functions for source (allowed imports, compile, type check) and
  `checkEvaluated` in core for the manifest (contract, formulas, automations, a dry-run reconcile).
  `cos ext test` (`packages/extension-check/src/node/test.ts`) spawns Vitest under Node, after
  refusing a tool or automation that no test names. Nothing on the host can run it.
- **Shipped packs cannot be edited.** Writing, checking or proposing an extension whose id is a
  shipped one is refused unless it was ejected (`extension.eject`), which makes it a runtime
  extension that releases no longer update.
- **A runtime extension ships no screen of its own.** `install.ts` refuses a runtime extension's
  `screens` (only a shipped pack's blocks are built into the admin, `s.$pack.$screen.tsx`). What it
  gets is declared: the generic list and record page (`apps/app/src/routes/_app/x/$object/`), the
  view types its object declares (ADR 1051: a board by state, stage or a board field), record tabs
  and panels as view specs (ADR 0058, `extension-ui.ts`), dashboards, typed settings
  (`extensionSettings.*`) and its tools as buttons.

### Products, additions and the registry

- **Products are code** (stage 81 steps 1 to 4, built): `products/src/product.ts` (`Product`:
  `id`, `label`, `packs`, `retired`, `menu`, `words`, empty), `products/gym/product.ts`,
  `products/crm/product.ts`, `checkProduct` (`products/src/check.ts`), `products/released.json`.
  The hosted product's packs are listed in `hosts/composable/`.
- **A client is a product plus additions:** `COS_PRODUCT` (required at `cos client add --product`),
  `COS_ADDITIONS` (only wider) and `COS_ORG_EXTENSIONS` are registry settings; `clientPacks`
  (`packages/db/src/registry.ts`) derives the packs; `currentProduct()`
  (`packages/core/src/product.ts`) reads the client scope's product. Only the operator writes the
  registry (ADR 0611): no operation, extension or assistant reaches it.
- **A bespoke product** (one that takes away or renames) is in its client's repository, checked
  there, and delivered pinned by hash (ADR 1002 decision 5). Its delivery on the shared host is
  stage 81 steps 6 and 7, not built. Stage 79 step 13 (a client's own words) was withdrawn.
- **Stage 86** (agreed; its step 1 is being built) adds `role` to every object, slices to a
  product's menu, and `Product.glossary` with message files in place of `words`.

### Screens, rules and automations

- **Stage 75** (screen versions): step 2 (the browser-only build) is built; step 3, the version
  store, is open as PR #538; the pointer, serving and preview (steps 4 to 6) are not built. It is a
  client's own web app.
- **Stage 77** (an organisation's own admin screens): nothing built. It decides screens as records
  of regions and fills, custom blocks written as JSX and run on the host in the organisation's
  sandbox, drawn with our components, and an edit mode where a person selects a block or a region
  and asks the assistant (steps 2, 4, 9 and 10).
- **Stage 82**: step 1 (measures) is built. Rules, the Pipelines pack and the automations a
  business edits (steps 2 to 10) are not. What a business can change today is in existing
  operations: `settings.update`, `extensionSettings.update`, `record.create`/`update`/`delete`/
  `restore` on its packs' objects (plans, classes, posts), `view.*`, `dashboard.*`, `journey.*`
  (`create`, `update`, `publish`, `goLive`), `automation.enable` and `automation.updateSettings`.
- **Sample data** exists for the CRM only: `sample.install` and `sample.remove`
  (`operations/setup.ts`, rows marked "(sample)", human admins only), and the demo gym
  (`demo.step`, test environments only).

### A database per client, and copying one

- **On the shared host** each client's records are in a `ClientDb` Durable Object (ADRs 0611, 0612,
  0614), opened by client on every request. A single-client deployment (local development, e2e,
  self-hosted) is on D1.
- **Copying.** There is no clone. ADR 0614 built export and import as SQL
  (`@composable-os/db/sql-export`: `exportDatabase(db, { hold })`, `importDatabase(db, parts,
  { expectedSchema })`), over any `D1Database`, a part a call. The export holds the client's
  database still while it runs (`clientDbHold`: writes refused, reads go on, five minutes by
  default). `ClientDb` also has bookmarks and restore within 30 days (`bookmark`, `restore`,
  `restoreClientDb`), on Cloudflare only: local workerd refuses point-in-time recovery.
- **Every other store** a client reaches (files under `clients/<client>/`, key-value, the search
  index's namespace, queues stamped with the client, Durable Objects named by it) is kept apart by
  a wrapper at one seam (ADR 0615), and module state by a client scope (ADR 0617).
- **Outbound effects all go through gatekeepers** (email, payments, webhooks, Slack, text), called
  by the runner for the client.

### Making a client and inviting its owner

- **`cos client add <id> --product <p> --admin <email> --admin-token-sha256 <hex>`** (ADR 0618,
  "The first client's day one") writes the registry row paused, makes the database, attaches the
  staff hostname (`<id>-admin.<domain>`) and, with `--desk`, the desk hostname (ADR 0619). The
  owner of the platform makes the setup token on his own machine and sends the link himself; the
  first account is made only for that address.
- **The fleet workflow** (`.github/workflows/fleet-operate.yml`) runs the same commands from GitHub.

### Model usage

- **`core_ai_usage`** (migration 0260; `packages/core/src/ai/usage.ts`) adds up tokens per day,
  role and provider in the client's database, on a hosted deployment. Nothing is billed and there is
  no limit per client.
- **Agents have spend budgets** (`operations/agent.ts`: a job's `spendUsd`, paused at the limit,
  `agent.allowSpend`), priced from the role's model at peak rates.
- Stage 66 step 10 (usage per client, `cos client usage`) is not built.

## Decided by the owner (2026-12-01 and 2026-12-02)

ADR 1090 is the record. In short:

1. For the business's owner and admins only (`extensions:manage`).
2. A full-screen Build page, from a Build link every admin always has, outside the menu.
3. Chat left, the real app right on a copy of the business's data; History, Changes and Publish at
   the top; a plain checklist under each reply.
4. View as Owner, Staff or Customer, on desktop or phone; new things outlined; the copy refreshable.
5. Never modify what is standard; build anything new. The builder is for the app's design only:
   records, fields, screens, views and dashboards, the menu, words and packs. Running the business
   (prices, classes, the timetable, settings, records, and stage 82's rules, automations and
   pipelines) stays on the normal screens and the in-app Assistant (owner, 2026-12-02, amending
   "configure anything standard").
6. Start from a product or from nothing; choose packs, lay out the menu, set the words. A changed
   menu or words is a product of its own.
7. One shared draft per business.
8. Approval is the Publish button. Anyone with builder access publishes.
9. The publish dialog: changes in plain words, Undo on each, the checks, what happens to live data.
   History goes back.
10. The only gate is the checks our own builds pass: `cos ext check`, `cos ext test`, the screen
    lint. A failure is fixed in the chat before Publish is enabled.
11. The business never sees files; the operator can.
12. Point at something in the preview and talk about it.
13. The full builder on a phone, Chat and Preview as two tabs.
14. Sample rows only in the copy.
15. Model cost included, up to a monthly limit.
16. Invited businesses only: the operator creates the client and invites its owner.
17. Not now: promoting a business's addition into a shared product.
18. The first test: the owner's consultancy, from CRM, through the builder alone.

## The design

### Part A: the draft, a list of changes

**A change** is one recorded step, kept in the client's own database in order:

| Kind | What it records | Applied to the copy by | Replayed on live by | Undone once live by |
| --- | --- | --- | --- | --- |
| `start` | the product the business starts from (`crm`, `gym`, `blank`) | installing that product's packs on the copy | the same, on live | not undone: offered only before the first publish |
| `operation` | a builder tool's name, input and result | running the operation in the draft scope | running it again as the person publishing | its declared reverse (Part F) |
| `extension` | an extension id and the commit in its working copy | `installExtension` in the draft scope | `extension.apply` with that commit, as reviewed | applying the commit before it; a new extension is disabled |
| `product` | a version of the business's own product (packs, menu, words) | the copy reading that version | publishing it | the version before |
| `screen` | (step 8) a screen record or custom block | as stage 77 saves it | as stage 77 publishes it | the screen's version before |

Each change has a plain-words line written by the builder ("New record: Project, linked to
Organisation"), a kind label (Record, Screen, Menu, Words, Packs), who asked for it, when,
and the changes it depends on.

**Dependencies.** A change depends on an earlier one when it mentions something the earlier one
made: a record, an object, a field, an extension, a place. This is how the approval queue records
them (ADR 0032). Undo removes a change and every change that depends on it; the dialog says so
first ("Undo this and the 2 changes that use it?").

**Ids.** A record made on the copy has the copy's id. At Publish, each change's result gives the id
live made, and later inputs that name the copy's id are rewritten to live's, as applying pending
actions does with provisional ids.

**What is never a change:** sample rows (Part D) and anything a person does by hand in the
preview. The copy is a sandbox; only what the builder records is the draft.

**One draft per business.** It starts with the first change and ends at Publish or Discard. Every
admin sees it, its changes and its chat.

**The tables** (migration 1730, step 1):

- `core_build_draft`: one row while a draft exists: when it started, the copy's state and when it
  was filled, the copy's starting bookmark, the checks' state for the current list, and the publish
  lock.
- `core_build_change`: one row a change: `seq`, `kind`, the operation or extension and commit or
  product version, `input` and `result` (JSON), `words`, `label`, `asked_by`, `made_at`,
  `depends_on`, `state` (`draft`, `published`, `undone`, `failed`), the error, the `version_id` it
  was published in, and the reverse recorded when it was published.
- `core_build_version`: one row a published version: its number, who published, when, its changes,
  and the business's product as it then stood (its starting product, additions, its own product
  when it has one).

Erase: the rows name users (`asked_by`, published by) and hold inputs that may name a person. They
join erase's redaction the way `core_audit` does, and the step that adds them adds the test.

### Part B: the builder agent and the Build page

**`BuilderAgent`.** A Durable Object on the Agents SDK in cos-app, one per client, named
`<client>:<proof>:build` by its wrapper and checked as `ClientObject` (a new row in ADR 0615's
table, with its test). It reuses agent-core: the message store, the turn's assembly and its cached
prefix, compaction. It holds **one chat per business**, shared by its admins; each message shows who
wrote it. It runs one turn at a time; a message sent while a turn runs waits, and the chat says who
is building.

**A turn** acts as the admin whose message it answers: an in-process MCP client of our own server
(as the Assistant's), actor `assistant`, origin `{ surface: "build", sessionId: <draft> }`, the
admin's permissions, model role `build`. Every call it makes runs in the draft scope (Part C). In a
draft scope the gate never queues: the copy has no approval queue, and Publish is the review. A
`deny` still applies.

**Its tools:**
- the operations marked as builder tools (Part F), each recording a change when it succeeds;
- extension authoring (`extension.read`, `extension.write`, `extension.check`) and `build.extension`,
  which commits the working copy, checks it, records an `extension` change and installs it on the
  copy (in place of `extension.propose`);
- `build.sample`, for sample rows;
- the product operations (Part E);
- reads: every read the admin may make, on the copy.

Never its tools: `extension.eject`, `extension.propose`, `extension.approve`, any outbound
operation, anything identity, approval policy or billing, and `build.publish`.

**The checklist under a reply** is the changes the turn recorded, each line its words, plus the
checks' state, as `the-builder.html` draws it. No code is shown.

**The Assistant hands off.** When asked to change the setup, the Assistant answers with a link to
Build carrying the request, which Build sends as the first message.

**The Build page.** `/build` in the admin, full screen, outside the app's frame, as
`the-builder.html` draws it: the top bar (Build, the business's name and what it started from, the
draft pill with its count, History, Changes with the count, Back to the app, Publish), the chat on
the left, the preview on the right. The **Build link** is in the frame's top bar for anyone with
`extensions:manage`, drawn by the frame and not by the product's menu, so no menu removes it. It is
an editor (screen standards), built from the shared parts.

**On a phone** (`the-builder-on-a-phone.html`): the same page with Chat and Preview as two tabs
under the top bar, and Publish in it. A turn's "See it in the preview" switches tab.

### Part C: the preview copy

**The copy is a second database.** On the shared host, a second `ClientDb` object for the client,
named apart from its live one, opened only by the host's own wrapper. It is filled from live with
`exportDatabase` and `importDatabase` (ADR 0614), under the existing hold, so live is still while it
is read. A bookmark is taken when it is filled. On a single-client deployment, a second D1 database,
`DRAFT_DB`, filled by the same code; with no hold there, an import that fails its checks is tried
again.

**The draft scope.** A request on the client's preview hostname (`<id>-preview.<domain>`, served by
cos-app as the staff hostname is), carrying a preview ticket, runs in the client's scope with the
copy as its database. Every kept-apart store's wrapper (ADR 0615) gives the draft its own prefix:
files written under `clients/<client>/draft/`, reading live files where the draft has none;
key-value and the search namespace likewise; live-update rooms with the draft in their topic.
Durable Objects that hold a client's work (the Assistant, agent jobs) are not opened from a draft
scope.

**Nothing sends from a draft.** The runner refuses every gatekeeper call made in a draft scope and
records it; the preview shows "would have sent: a welcome email to …" where it happened. Scheduled
work (crons, the minute's due publishes, reminders) never visits a copy, because it is not a client
in the registry. An automation that fires on a write in the copy runs, and its outbound steps are
refused as above.

**The preview tickets.** `build.preview` (admins with `extensions:manage`) mints a short ticket for
one viewer: **Owner** (the admin themselves, on the copy), **Staff** or **Customer** (a sample staff
member and a sample customer, made on the copy when it is filled, marked sample). The ticket signs
the frame in on the preview hostname, as the live ticket of stage 83 does, for 15 minutes,
refreshed while the page is open. Customer opens the customer pages the host serves for the business
(stage 84's hosted pages, My account); a business with none sees "Nothing your customers see yet".

**The preview frame** shows the real app in a frame on the preview hostname, at desktop width or a
phone's, chosen above it. **New things are outlined**: the page reads `build.draft` for what the
draft made (places, objects, fields, views, panels, records) and outlines each by its name until it
is published.

**Refresh** fills a new copy from live and replays the draft's changes and sample rows onto it. A
change that no longer applies (its record was deleted on live) is marked failed with the reason,
and the chat says so. **Undo** restores the copy to its starting bookmark and replays what is left;
where restore is not available (local workerd), it fills a new copy. **Discard** ends the draft and
throws the copy away, as Publish does.

**Before step 2,** with no copy, a change is checked by a dry run of its operation (the
simulation of ADR 0032) and applied only at Publish; the Build page shows the chat and the list,
and no preview.

### Part D: sample rows

`build.sample({ object, rows })` makes up to 20 rows of any object on the copy, each marked sample
and listed in the draft apart from the changes. The model uses it so a new record or board has
something to show ("three made-up projects"). It is refused outside a draft scope. The publish
dialog says the sample rows stay in the preview.

### Part E: a business's own product

**Starting.** When a business has published nothing, Build opens on `starting-a-product.html`: "What
does your business do?", a sentence box, and CRM, Gym or Nothing. A sentence goes to the builder,
which picks one and says so; a choice records a `start` change. Nothing is the new product `blank`
(`products/blank/product.ts`): no pack, with Today, People, Organisations and Settings.

**The operator makes invited businesses on `blank`**, so live shows people and organisations until
the first publish. A client made on another product (the first gym) is never offered the start: its
product stays, and the builder adds to it.

**Packs.** `build.addPack` adds a pack the host's release offers (the hosted product's list). A pack
installs on the copy at once. A business's own product may stop listing a pack: it is retired as
ADR 1002 decision 7 says, kept installed and updated, its data kept, out of the menu.

**Additions or a product of its own.** A business whose changes only add (packs, its own extensions
in the places they suggest) stays on its product, and the product's later releases reach it as they
reach every client of it. Its first change to the menu or the words (`build.setMenu`,
`build.setWords`) makes it a product of its own: a copy of its product at that moment, in the
`Product` shape, which follows nothing after. The builder says so in the chat the first time.

**The menu and words** are stage 86's: slices, places and tabs, and the glossary. `build.setMenu`
takes a whole menu and `build.setWords` the glossary terms; the model edits from the current one.
`checkProduct` runs on every change and at Publish; a product that fails it is not recorded, and the
model is told why.

**Where it lives.** Each `product` change is a version of the business's product in
`core_build_change`, and the published one is in `core_build_version`. The registry is not written.
The host reads a client's product as: its published own product, else the product its published
build started from, else the registry's `COS_PRODUCT`; and its packs as `clientPacks` of the
registry plus the published build's packs. `currentProduct()`, `places.mine` and the runner's
install of shipped packs read it through the client scope's cache (ADR 0617), refreshed at Publish.

**Never standard.** No operation writes `products/*`, a pack's code or a block: those are code in
the release. A business's own product is the business's. The builder never ejects.

### Part F: the builder's tools and their reverses

**An operation is a builder tool** when its definition says so and says how its change is undone
once live (`build: { reverse }` on `defineOperation`):

- `record`: the reverse is computed from the change (a made record is deleted to the Trash; an
  update sets the fields it changed back to the values it replaced; a delete restores it);
- `setting`: the earlier value, recorded at publish;
- the name of a reverse operation (`journey.update` reversing itself with the earlier document).

The builder changes the app's design only (owner, 2026-12-02). Step 1's builder tools are
`view.create`/`update`/`delete` and `dashboard.create`/`update`/`delete`, labelled Screen. Step 3
adds extensions and step 5 the product (packs, menu, words). `settings.update`,
`extensionSettings.update`, `record.*`, `journey.*` and `automation.*` are not builder tools: they
are running the business, on the normal screens and through the Assistant, which keeps them. A
person still makes their own saved views and dashboards in the app as before. A test lists every
builder tool with its reverse, and fails on an outbound one or on a running-the-business one.

### Part G: Publish and History

**The dialog** is `publishing.html`: "Publish N changes?", who gets them and when, the list (kind,
words, Undo), the checks ("Checks passed: the extension check, its tests, and the screen rules"),
and what happens to live data, worked out from the replay on the fresh copy: new records' tables
empty, fields added, fields hidden with their data kept, how many records each change touches,
sample rows staying in the preview. Publish is enabled only when the checks have passed for exactly
this list.

**`build.publish`** (human only, `extensions:manage`, audience staff, risk `extension`) takes the
last change it publishes, so a change made while the dialog was open waits in the draft. It:
1. takes the publish lock (refused while a turn runs, and the reverse);
2. refreshes the copy, replays the whole draft onto it and runs the checks (Part H), so what is
   published is known to apply to today's live data;
3. replays each change on live, in order, as the person publishing, with
   `origin: { surface: "build", change, askedBy }` in its audit, rewriting ids as Part A says;
   an `extension` change calls `extension.apply` through the pipeline as reviewed (ADR 0041's
   note);
4. records the version, each change's reverse, and the product as it now stands; refreshes the
   client's cached product; ends the draft and throws the copy away.

A change that fails on live stops there. What applied is a published version, and the rest stays
in a new draft with the reason, which the chat reports.

**History** lists the published versions: number, who, when, the changes. **Go back to version N**
makes a draft of the reverses of every change published after N, newest first, which the person
sees in the publish dialog ("Going back undoes these 6 changes") and publishes. It needs an empty
draft, or asks to discard the current one. Going back never drops a table or a field: an extension
goes to its earlier commit and a field that commit lacks is hidden with its data (ADR 0024). Data
people wrote since stays.

### Part H: the checks

- **`cos ext check`** is `extension.check`, run on every `extension` change and again at Publish.
- **`cos ext test`** and **the screen lint** (`scripts/check-shared-parts.mjs`, the block lint, the
  display lint) run in a **checks sandbox**: a Cloudflare Sandbox container, built for each release
  from the repository's own checkout and its dependencies, with no network. `build.check` sends
  the extensions' files at their commits and gets back pass or fail with the issues. Run at every
  `extension` change in the background and at Publish.
- **`checkProduct`** on every `product` change and at Publish.
- A failure goes to the chat as the issues, for the model to fix; Publish stays disabled.
- Until step 4 is built, Publish runs `extension.check` and `checkProduct`, and the dialog says the
  tests did not run.

### Part I: point at something

A 📍 button over the preview turns on pointing. The frame outlines what can be pointed at, by the
names the page already knows: the place and tab, a list's object and view, a record's object and
id, a field, a record tab or panel, a pack block, and (from stage 77 step 4) a region. Clicking one
puts a chip in the message box ("Projects board · column Active"). The names go with the next
message in the turn's tail, as the Assistant's page context does (ADR 0340 item 7). The frame and
the page talk by `postMessage` between the two known origins only.

### Part J: the monthly limit

- **Counted** from `core_ai_usage` rows of role `build` in the calendar month (UTC), priced at the
  role's model's peak rates, as agent budgets are.
- **Set** by the operator per client, a registry setting `COS_BUILD_MONTHLY_USD` (`cos client
  setting set`), over a default in the host definition. A business cannot raise it.
- **Default** US$20 a month (owner, 2026-12-02): the host definition's `buildMonthlyUsd`.
- **At 80%** the builder says so once. **At the limit** it takes no turn: "The builder has used this
  month's allowance. It starts again on 1 January." The draft, the preview, Undo, Publish and
  History keep working.
- `build.usage` (admins) answers this month's use and the limit, shown in Build's menu.

### Part K: invites

The operator's commands, as built (ADR 0618): `cos client add <id> --product blank --name <name>
--admin <email> --admin-token-sha256 <hex>`, and the fleet workflow's `client-add`. New in this
stage: `cos client add` attaches the preview hostname beside the staff and desk hostnames (an
existing client is given one by the same command step 2 adds for it), and the first admin's
sign-in lands on Build while the business has published nothing. `COS_BUILD_MONTHLY_USD` joins the
settings `cos client setting set` accepts. Nothing else is set by hand.

### Part L: what the operator sees

The business sees no files. The operator reads a business's extension files with `extension.read`
under a support grant (ADR 0212), and the draft's changes, inputs and results the same way.
`cos client export` carries the database and files but not the extension workspace (a Durable
Object of the runner that the operator's Worker does not bind); step 3 adds the workspace to it, so
a leaving business takes its own extensions' source.

### Part M: customisation happens only in the builder

The owner, 2026-12-02 (plan `.kim/plans/2026-12-01-the-builder-is-where-all-customisation-happens.md`):
the builder is where the app's design changes, and nowhere else in the app does. Step 10 removes
what else could:

- **Plugins** (stage 17 W7, ADR 0347) are withdrawn. Only part was built: the
  `packages/agent-plugins` package and the Assistant's plugin install and update cards. Both go,
  with their tests and docs. Saved code and A2UI producers ship only in packs.
- **Extension authoring is the builder's alone.** `extension.read`, `extension.write`,
  `extension.eject`, `extension.propose` and the proposal operations are no longer exposed over MCP
  or offered to the Assistant; the builder (step 3) and the operator's commands call them. The
  extension proposals on Settings → Installed features go; the builder's Changes, Publish and
  History replace them. A developer's client repo (`cos ext check`, `cos deploy`) is outside the app
  and unchanged.
- **What stays:** a person's own routines (one person's, not the business's setup), the
  Assistant's work through operations, shipped agent profiles, and every screen for running the
  business. Asked to change the app's design, the Assistant hands the request to Build.

## Out of scope

- Self-serve sign-up on composableos.dev (a later stage, once the builder works).
- Promoting a business's addition into a product for everyone.
- A business's own web app or site built in the builder (stages 55 and 75).
- Editing a shipped pack, a block's code or a product in `products/`.
- Charging for model use beyond the included limit.
- A draft per admin, scheduled publishing, or approval by a second person.
- Running the business in the builder: prices, classes, the timetable, settings, records, and
  stage 82's rules, automations and pipelines. They stay on their screens and in the Assistant.

## Acceptance criteria

**Step 1, the draft, Publish and History, and the Build page.**
1. Migration 1730 adds `core_build_draft`, `core_build_change` and `core_build_version`; erase
   redacts them (a test).
2. `BuilderAgent` exists per client, named and checked as ADR 0615's table says (its row added, the
   two-client test covers it); one chat per business, one turn at a time, role `build`.
3. A turn records an `operation` change for each builder tool that succeeds, with its words and
   label, and the checklist under the reply shows them. Before step 2, a change is checked by a dry
   run and applied only at Publish.
4. Every builder tool declares its reverse; a test lists them all and fails on an outbound one. The
   builder cannot call `extension.eject`, `extension.propose`, `extension.approve`,
   `build.publish`, or an identity, policy or billing operation (a test calls each and is refused).
5. Two admins see one draft: a change asked for by one shows in the other's list and chat (a test
   with two users).
6. Undo removes a change and those that depend on it, after saying which.
7. `build.publish` is human only; it replays the list on live as the publisher, records a version
   with each change's reverse, and ends the draft. A change failing on live stops the publish there
   and the rest stays in the draft with the reason (a test).
8. History lists versions; going back makes a draft of the reverses, shown in the dialog, and
   publishing it puts back the earlier values (a test over a view and a dashboard).
9. The Build link is in the frame for `extensions:manage` only and no product's menu can remove
   it; `/build` is full screen; the Assistant hands a design request to Build and keeps running-the-business requests (prices,
   settings, records, rules) itself.

**Step 2, the preview copy.**
1. A draft fills a copy from live (a second `ClientDb`, or `DRAFT_DB` on a single-client
   deployment); a test proves a write on the copy never reaches live, and one on live never reaches
   the copy until Refresh.
2. Requests on the preview hostname with a ticket run in the draft scope; without one they are
   refused; a ticket for one client is refused on another's.
3. Files, key-value, search and live rooms in a draft scope are the draft's own (a test per store).
4. Every gatekeeper call from a draft scope is refused and shown as "would have sent" (a test with
   an automation that sends an email).
5. Owner, Staff and Customer each open the preview as their viewer; desktop and phone widths work;
   new things are outlined.
6. Refresh rebuilds the copy and replays the draft; Undo restores the bookmark and replays the rest.
7. `build.sample` writes only on the copy and is never replayed (a test publishes and finds no
   sample on live).
8. Publish refreshes and replays on the copy before it touches live.
9. On a phone, Chat and Preview are two tabs with Publish in the top bar (`@phone`).
10. The step records how long the copy holds live writes for the demo gym and a database of
    50 MB, in ADR 1091.

**Step 3, extensions through the builder.**
1. The builder writes a new extension (records, fields, relations to core and other packs' objects,
   views, record panels, dashboards, tools and automations in code, with their tests), checks it,
   and records an `extension` change that installs on the copy.
2. A new object declares its role (once stage 86 step 1 is in, its check refuses one without).
3. Writing an extension whose id is shipped is refused; the builder has no eject.
4. Publish applies each extension with `extension.apply` without queuing it; the same call from the
   Assistant or MCP still waits for a person (a test each way).
5. A field removed in a later change is hidden on publish, never dropped; going back reinstalls the
   earlier commit and keeps the data.
6. A check that fails puts its issues in the chat, and Publish stays disabled until it passes.
7. The extension and automation evals run again, driving the builder (`build.extension`) instead of
   MCP authoring.

**Step 4, the checks sandbox.**
1. A container image is built for each release from the checkout; `cos ext test` and the screen
   lint run there on the extension's files with no network.
2. An extension with a tool no test names, or a failing test, cannot be published; the chat says
   which.
3. The dialog's checks line names the three checks, each passed.

**Step 5, starting a product, packs, menu and words.**
1. `products/blank` exists and passes `checkProduct`; `cos client add --product blank` works.
2. A business that has published nothing opens on the start screen; CRM, Gym, Nothing and a
   sentence each start a draft; a business made on another product never sees it.
3. Adding a pack installs it on the copy and, at Publish, on live; a pack its own product drops is
   kept installed with its data.
4. A business that only adds follows its product's next release (a test with a changed product).
   Its first menu or words change makes a product of its own; the chat says so.
5. `checkProduct` refuses a bad menu as a change and again at Publish.
6. `currentProduct()`, `places.mine` and the install of shipped packs read the published build; the
   registry is never written by an operation (a test).
7. No operation writes a shipped pack, a block, or a product in `products/` (a test over the
   registry of operations).

**Step 6, point at something.**
1. Pointing outlines what can be pointed at and puts its names in a chip; the names reach the turn's
   tail.
2. Messages between the frame and Build are accepted only from the two known origins.

**Step 7, the monthly limit.**
1. `build.usage` answers the month's use and limit; the operator's setting changes it; a business
   cannot.
2. At 80% the builder says so once; at the limit it takes no turn, and Publish, Undo, History and
   the preview still work (a test).

**Step 8, a business's own screens.**
1. The builder makes a screen of the business's own and custom blocks for it, as stage 77 stores
   them, recorded as `screen` changes and drawn in the preview.
2. The screen lint passes in the checks sandbox before Publish.

**Step 9, docs, e2e and the first business.**
1. The capability's overview (`packages/core/src/build/docs/overview.md`) is written; the docs site
   is generated; `CONTEXT.md` and `docs/architecture.md` describe the builder; `SITE.md` is checked.
2. One e2e journey: an admin starts from CRM, adds a record through the builder, sees it in the
   preview, publishes, and finds it in the app; then goes back.
3. **The owner's consultancy**, made on the staging fleet on `blank` and set up from CRM through the
   builder alone: Projects linked to organisations with a budget, a status and a lead, a board by
   status, a budget panel, and Projects in the menu after Sales; published, used, and one change
   gone back. No file, command or setting outside Build was needed.

**Step 10, customisation only in the builder.**
1. `packages/agent-plugins` and the plugin cards are gone; nothing imports them; ADR 0347 has a dated
   note saying it is withdrawn.
2. No extension authoring operation is exposed over MCP or offered to the Assistant (a test lists
   them and checks both); the builder and the operator still reach them.
3. Settings → Installed features shows installed extensions without proposals; there is no other
   place in the app that writes or proposes an extension.
4. A person's routines, the Assistant's operations and the running-the-business screens are
   unchanged (their tests pass).

**Step 11, export and import carry the extension workspace.**
1. `cos client export` carries the client's extension workspace, and `cos client import` brings it
   back.

## Dependencies

- **Stage 86 step 1** (roles, slices, the glossary): before step 5, which writes menus as slices
  and words as the glossary. Step 3 declares roles once it is in.
- **Stage 77 steps 9 and 10** (custom blocks drawn, edit mode): before step 8. Pointing at a region
  follows stage 77 step 4.
- **Stage 82**: its rules, automations and pipelines are running the business and are not builder
  tools; nothing here waits for it.
- **Stage 66**: built as far as this needs (the registry, `ClientDb`, the operator's commands,
  hostnames). Step 10 (usage) is not needed: the limit counts from the client's own usage rows.
- **Stage 75** is a client's own web app and is not needed.
- **Containers on the fleet's account** (the Workers Paid plan) before step 4 runs on staging.

## Migrations and numbers

Block **CR** in [`parallel-work.md`](../parallel-work.md): migrations 1730 to 1749, ADRs 1090 to
1099. ADR 1090 is written (the owner's decisions and this spec's). ADR **1091**, the draft scope and
the copy as built (step 2), and ADR **1092**, the checks sandbox as built (step 4). Migration 1730
is step 1's; a later step that needs one takes the next.

## Suggested build order

| # | Step | Where |
| --- | --- | --- |
| 1 | The draft, Publish and History, and the Build page | `packages/db`, `packages/core` (`build.*`, `defineOperation`'s `build`), `apps/app` (`BuilderAgent`, `/build`, the frame's link) |
| 2 | The preview copy | `packages/db` (`ClientDb`, the copy), `apps/client-db`, `apps/app` and `apps/runner` (the draft scope, the wrappers, the gatekeeper refusal), `apps/front`, `cos client add` |
| 3 | Extensions through the builder | `packages/core` (`build.extension`, `extension.apply`), the runner's workspace, the `write-extension` skill as the builder's instructions |
| 4 | The checks sandbox | a container image in the release, `packages/release`, `apps/runner` (`build.check`) |
| 5 | Starting a product, packs, menu and words | `products/blank`, `packages/core/src/product.ts`, `packages/db/src/registry.ts`, the runner's install, `apps/app` (the start screen) |
| 6 | Point at something | `apps/app` (the preview frame, the page's names) |
| 7 | The monthly limit | `packages/core` (`build.usage`), the registry's settings, `hosts/` |
| 8 | A business's own screens | as stage 77 builds them |
| 9 | Docs, e2e and the first business | docs, `apps/app/e2e`, the staging fleet |
| 10 | Customisation only in the builder | `packages/agent-plugins` (removed), `packages/core` (MCP exposure of `extension-authoring.ts`), `apps/app` (cards, Settings → Installed features) |
| 11 | Export and import carry the extension workspace | `apps/runner` (the workspace's export and import), `ClientObject`'s admission (ADR 0615), `cos client export` / `import` |

Step 1 first: the draft, Publish and History, with views and dashboards as its first changes. Step 2 next. Then
steps 3, 6 and 7 beside one another, step 5 once stage 86 step 1 is in, and step 4 after step 3.
Step 10 beside any of them. Step 8 when stage 77 is ready. Step 9 last. Step 11 was step 3's
seventh criterion, split out when step 3 was built: carrying the workspace means letting the
export and import reach the extension workspace while ADR 0615's admission holds the client as
moving or paused, a security-sensitive change to that admission that gets its own PR and review.
It needs step 3 and can be built beside any later step.

## Decided by this spec, open to override

- **The draft is a list of recorded changes**, applied to a copy as they are made and replayed on
  live at Publish. It gives the plain-words list, Undo on each change and one shared draft without
  anything new to explain, and it is the approval queue's shape.
- **Sample rows are not changes**, made by `build.sample` only, so nothing made up can reach live.
- **A `BuilderAgent` per business, apart from the Assistant,** with one chat its admins share. The
  owner allowed one agent for both; two keep the Assistant's thread per person (ADR 0340) and the
  draft's chat per business each simple. They share agent-core.
- **The builder acts as the admin whose message it answers,** with actor `assistant` and origin
  surface `build`; in a draft scope nothing is queued. Live changes are made by the person who
  publishes, with the change and who asked for it in the audit.
- **A builder tool must declare its reverse,** so History can always go back; an operation without
  one is not offered.
- **The copy is a second `ClientDb`, filled by ADR 0614's export and import under its hold.** If
  step 2 measures the hold at more than two seconds for a typical business, the copy is taken
  inside the object instead (one read of every table in a single synchronous pass, then written to
  the copy in parts), with the same result.
- **The preview has its own hostname per client**, served only by our app, so the draft scope is
  chosen by the address and never by a cookie on the live one (ADR 0619's rule holds: no client
  code on the fleet's domain).
- **Nothing sends from a draft**, enforced where everything leaves: the gatekeepers.
- **Undo uses the copy's bookmark**, falling back to a new copy where point-in-time recovery is not
  available.
- **Publish replays on a fresh copy first, then on live; a failure on live stops there** rather than
  rolling live back. A rollback would pause the business (ADR 0614's restore discards every write
  after the bookmark); stopping leaves an honest version and the rest in the draft.
- **Going back is a new draft of reverses**, shown and published like any other, never a silent
  restore.
- **A business's own product is versioned data in its own database,** in the `Product` shape,
  checked by `checkProduct`; the registry stays the operator's.
- **The start is offered only while nothing is published, and invited businesses start on
  `blank`.** Changing the starting product later would take things away.
- **`cos ext test` and the screen lint run in a Cloudflare Sandbox container;** extension code is
  still compiled and run where it is today. The plan said the model builds in a Cloudflare sandbox,
  never on the host; the code already compiles extensions in the runner under Worker Loader with no
  network (ADR 0043), so only what needs Node moves to the container.
- **Custom screens wait for stage 77.** Until then a business's own records get the generic list
  and record page shaped by their role (stage 86), boards by status (ADR 1051), record panels and
  dashboards. That covers the first test.
- **Pointing sends names the page already knows,** not coordinates or a screenshot.
- **The monthly limit is the operator's registry setting over a host default,** counted from the
  client's own usage rows, so it needs nothing from stage 66 step 10.
- **The phone layout arrives with the preview** (step 2); step 1's page is the chat alone and works
  at a phone's width.

## Risks

- **A copy holds live writes still** while it is filled. Measured in step 2, with the fallback above.
- **A copy is a second set of the business's personal data.** It is opened only through the preview
  hostname with a ticket, never sends, and is thrown away at Publish and Discard. A draft left for
  30 days is discarded, its admins told a week before.
- **Replay on live meets data the copy did not have.** Publish replays on a fresh copy first; a
  failure on live stops and says why.
- **An operation without a reverse.** Not a builder tool until it has one; the test lists them.
- **Model cost.** The limit, the role's model chosen by the fleet, and the cached prefix.
- **Containers need the Paid plan** on the fleet's account. Until step 4 runs, Publish says the
  tests did not run.
- **The builder becomes the way around a check.** It has no tool the admin lacks, every call goes
  through the gate and the host's checks, and Publish runs the same checks as our own builds.

## Status

Spec agreed (owner, 2026-12-02). Each build step changes its own line here (CONTRIBUTING.md, Working
in parallel).

- **Step 1** — built — PR #628 — The draft, Publish and History, and the Build page: migration
  1730 (the draft, its changes, versions; erase redacts them), builder tools (`build` on
  `defineOperation` with a reverse), `build.*` (dry-run check, Undo, Discard, Publish as the
  publisher, History and going back), `BuilderAgent` (`BUILDER`, one chat per business, role
  `build`), `/build` and the frame's Build link, the Assistant's hand-off. The builder is for design
  only (owner, 2026-12-02): its builder tools are the shared screens (`view.*`, `dashboard.*`),
  never settings, records, journeys or automations; a change to something another draft change
  makes is checked at Publish until step 2's copy.

- **Step 2** — built — PR #636 — The preview copy: a second ClientDb per draft (`draft:<id>`,
  filled from a snapshot taken in one pass inside live's object: the demo gym's live calls wait
  1.1 s, 2.8 to 5.2 s held under the export before; `DRAFT_DB` on a single client), the draft scope
  (every store the draft's own, every gatekeeper refused and listed as would have sent), the preview
  hostname and its ticket, the copy's sample viewers, `build.preview`, `build.refresh`,
  `build.sample` and `build.wouldHaveSent`, each change applied to the copy, Undo, Refresh and
  Publish replaying the draft on a new copy, the Build page's preview frame and the phone's tabs;
  migrations 1735, 1737 and registry 1736, ADR 1091

- **Step 3** — built — PR #643 — Extensions through the builder: `build.extension` (commits the
  working copy, checks it on the copy, records an `extension` change that installs there; a failed
  check is a failed change that keeps Publish disabled until a passing commit replaces it), the
  builder's authoring tools (`extension.read`/`write`/`check`, `build.extension`; never eject,
  propose or approve; a shipped id refused), a change that uses an extension's objects checked
  after it on the copy, Publish applying with `extension.apply` unqueued (from the Assistant or MCP
  it still waits), going back reinstalling the earlier commit or disabling a new extension, the
  publish dialog's lines for what live gets (a new record empty, a removed field hidden with its
  data kept), and the extension and automation evals driving the builder (their real runs are
  still to be made). Criterion 2 waits for stage 86 step 1; criterion 7 of the spec as agreed is
  step 11.

- **Step 4** — built — PR #665 — The checks sandbox: `apps/checks` (a Node server running `cos
  ext test` and the screen lint on an extension's files, its image built from the checkout, and
  cos-checks, the Worker holding it as a container with no network, one per client), the runner's
  `runChecks` over `CHECKS_SANDBOX` (kept apart per client) or `COS_CHECKS_URL` in development,
  `build.extension` failing a change whose tests or screen rules fail and saying which, Publish
  running it again, the dialog naming the three checks, and release.yml building and testing the
  image for each release; no migration, ADR 1092. On a deployment (the second PR): cos-checks a
  fleet Worker, its image pushed to the fleet account's registry for each release, the deploy
  engine making its container application and the runner's binding on install and upgrade, and
  the runner logging a check's time from a cold container (docs/deploying.md)

- **Step 5** — not built — needs: step 2, stage 86 step 1 — Starting a product, packs, menu and
  words

- **Step 6** — built — PR #642 — Point at something: the app's pages mark their parts with the
  names they know (`pointAt`: the place and tab, a list's object and view, a board's column, a
  record, a field, a record tab or panel, a pack block, a dashboard and its widgets); the 📍 Point
  toggle over the preview, the frame outlining them and sending a click's names to Build only;
  chips in the message box, sent as `pointed` with the message into the turn's tail and kept over
  the message in the chat

- **Step 7** — built — PR #630 — The monthly limit: `COS_BUILD_MONTHLY_USD` (operator) over the host's `buildMonthlyUsd` (US$20), `build.usage`, the turn refused at the limit and the notice at 80%, Build's menu; no migration

- **Step 8** — not built — needs: step 4, stage 77 step 9, stage 77 step 10 — A business's own
  screens

- **Step 9** — not built — needs: step 3, step 4, step 5, step 6, step 7 — Docs, e2e and the first
  business

- **Step 10** — built — PR #632 — Customisation only in the builder: plugins removed, extension
  authoring the builder's alone (`EXTENSION_AUTHORING_OPERATIONS` not on MCP), the proposals view
  gone, the authoring evals waiting for step 3; the plugin leftovers in PR #637 (migration
  1740: an agent started by a pack's code is started by `extension`)

- **Step 11** — built — PR #653 — Export and import carry the extension workspace: `cos client
  export` takes each extension's git repository, working copy and flags (`workspace` in the
  manifest, `workspace/` in the folder) while the client is moving, and `cos client import` brings
  them into the new client while it is paused, through the runner's `WorkspaceTransfer` entry,
  which only the operator's Worker binds; ADR 0615's admission amended (transfer methods admitted
  on a proof of the one transfer; an import only into a client never served, registry migration
  1738 `first_served_at`) and ADR 0618; `cos install --import` does not load it

## Questions for the owner

None open. His decisions are in ADR 1090; what they left open is decided above and open to
override.
