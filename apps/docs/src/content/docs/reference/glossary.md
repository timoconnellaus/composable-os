---
title: "Glossary"
description: "The words Composable OS uses, from CONTEXT.md."
editUrl: false
---

The words used in the code, the docs and the UI, read from [CONTEXT.md](https://github.com/timoconnellaus/composable-os/blob/main/CONTEXT.md). _Avoid_ names words not to use for the term.

Use these words exactly, in code, docs and UI copy. Add to this file when a new term earns its place.

### Composable OS

(the **platform**)

The platform: a trusted host on Cloudflare that products are composed on (ADR 0400). It is the
host, the SDK and contract, the gatekeepers, the release and install machinery and, from stage 23,
the typed client. Packages and local development name Workers and resources with its local prefix
`cos` (`cos-app`, `cos-runner`, `cos-records`); packages are `@composable-os/*`, and the installer
is `create-composable-os` (its command is `cos`). Site: composableos.dev.
_Avoid_: framework, engine

### Product

What one kind of business runs, built once in code (stage 81, ADR 1002, as built): "the gym
product" is one definition, `products/<id>/product.ts` (`defineProduct`, `@composable-os/products`),
and every client of that kind runs it. It holds its **packs**, its **menu** (stage 79's places,
tabs, each role's menu, record tabs and Settings by place, ADR 1000) and its **words** (a
glossary of the platform's terms, ADR 1400); stage 91
(ADR 1160) adds its **product setup**, the switchable parts it turns on (`features`), the order of
its objects' bindings (`bindings`), a demo dataset and **scenarios**; its staff `theme` (ADR 1041 as
amended 2026-12-11: a mode of the library's Brand, `Gym` or `Tradies`, never a client's own brand)
is what its staff app wears on the web and the phone; `build: false` (ADR 1420) turns **Build** off
for its businesses, as the gym does. `gym` and `crm` ship, each
held by `checkProduct` to every pack the release carries; a pack a product drops is **retired**,
never silently removed (`products/released.json`). A client names its product once
(`COS_PRODUCT`, `cos client add --product`) and its **additions** apart; the host derives its
packs and its menu, and nothing else of the product is copied onto the client, so a change to a
product reaches every client of it at the next release. A single-client host takes its host's
`defaultProduct` (`crm` for the CRM). A client that needs something taken away or renamed is
**bespoke**, with a product of its own. What is deployed is the **host**, not a product (before
stage 81 a "product" was the deployment's names, now the **host definition**). Nothing in the data
model knows about products: packs stay general and never know which product they are in.
_Avoid_: preset (its menu), template, plan, edition; product, for what is deployed

### Addition

(stage 81, ADR 1002)

What one client has beyond its product: a pack the release carries and the product does not list
(with what it requires), a switchable part of one of its packs (`<pack>:<part>`), or the client's
own extensions (`COS_ORG_EXTENSIONS`). Held in the registry as `COS_ADDITIONS`
(`cos client add --add`, `cos client setting set <client> COS_ADDITIONS …`). Additions only add: there is no setting
that removes, renames or reorders anything of the product, one already in the product or not
carried is refused, and an addition is never taken away (only wider). What it offers is placed
by `places.mine` where it suggests. A client with additions is still a client of its product.
_Avoid_: customisation, override, extra

### Bespoke

(stage 81, ADR 1002)

A client whose product cannot be a shipped product plus additions (something taken away, renamed
or reordered): it has a product of its own in its own client repository, `menu` in its
`product.ts` (`defineClientProduct`, started by `cos product copy gym`), checked by `cos deploy`
(`checkBespokeProduct`) and pinned by hash beside its own extensions (`COS_PRODUCT_DEFINITION`).
Built on the client's own account (step 6); on the shared host it is stage 81 step 7, not built.
The registry row's `tier` (`standard` or `bespoke`) records which a client is.
_Avoid_: custom product, fork

### Host definition

What a **host** is deployed as (stage 81, ADR 1002): `hosts/<id>/host.ts` (`defineHost`,
`HostDefinition`) names its Workers and resources (`crm-app`), the repository its releases come
from, its billing page and the name people read. `crm` and `composable` (the host a
host of many clients is installed as) are hosts. A build picks one with `COS_HOST`, the
installer with `--host`. Called the product's definition before stage 81; the id written into
published releases and deployment state is still called `product` there.
_Avoid_: product, for what is deployed

### Catalogue

The products a host is built with, by id, and each one's demo (stage 92 Part A, ADR 1180): a
`catalogue.ts` exporting `products` and `demos`, a build input as the host is. A build picks one
with `COS_PRODUCTS` (unset: the platform's own, `products/catalogue.ts`); the host's runtime
reads it (`@composable-os/products/built`), and a host whose default product is not in it is not
built. `cos` never reads it: it reads the products of the release it works against (the client
kit's `products.json`).
_Avoid_: registry (the fleet's registry of clients), product list

### CRM

The first product on Composable OS: an AI-native CRM that runs in your own Cloudflare account,
defined in `hosts/crm/host.ts`. Its name is "CRM", and "the CRM" is fine as the product's name
in prose; the platform's screens and mail name a product only through its label
(`productName`). A deployment of it is named for it (`crm-app`, `crm-runner`, database `crm`).
The operations API inside extension code is the platform's, not the CRM's: `codemode:ops`,
`ctx.ops` and the `rec_*` views.

### Fixture

(stage 92 Part D, ADR 1180)

The product and host the platform keeps for itself and tests through: `products/fixture` (label
"Fixture") and `hosts/fixture` (names `fixture-*`, default product `fixture`). `hosts/active.ts`
points at it, so a build, local development and the e2e suite run it; it is not sold and never
deployed. A test that needs a second product defines a variant with an id `fixture-<name>`
(`fixture-b`, in `products/test/catalogue.ts`).
_Avoid_: test product, demo product

### Product repository

(stage 92 Part C, ADR 1180)

A repository of a group of products deployed together, built like a client repository: it pins a
platform version (`platform.json`), holds its products (`products/catalogue.ts`, `products/<id>/`,
`products/released.json`) and its one host (`hosts/<id>/host.ts`), checks them with
`cos product check`, tests them with `cos product test` and builds its host's release with
`cos release build`, from the platform's source at the commit the pinned release names. The
release names its platform (the manifest's `platform`). `Composable-OS/crm` (public) and
`Composable-OS/products` (private, the fleet's) are the two.
_Avoid_: product repo for one product, products monorepo

### Hosted product

(stage 66; the owner's decision of 2026-11-27)

The neutral product a host of many clients is installed as, defined in
`hosts/composable/host.ts`: id `composable`, label "Composable OS", so its deployment is
`composable-app`, `composable-runner`, `composable-operator` and so on. It offers every built pack;
each client has its product's packs and its additions (`COS_PRODUCT`, which `cos client add`
requires, and `COS_ADDITIONS`; stage 81), never the whole catalogue. Every client sees the label "Composable OS" today:
the label is one for the whole host until a client's own is held in the registry (PR #552). The
app's screens, the host's mail, its errors and its dashboards' descriptions do not say "CRM"; the
model-facing instructions still do (docs/deploying.md lists them). A release carries its bundle
beside the CRM's.
_Avoid_: the CRM (for a fleet), hosted CRM (stage 10)

### Deployment

One installed copy of a product (today, the CRM) in one organisation's Cloudflare account. It holds
one org's data and is the isolation boundary. There is no tenant id in the data model.
_Avoid_: tenant, instance (except "Cloudflare OS instance" when quoting upstream)

### Target

Where a deployment runs. There is one: **AWS** (ADR 1310, 2026-12-14): a Node host on an EC2 box
with Postgres beside it, S3 for files and a Lambda function as the sandbox. The staging fleet runs
there since stage 70; the Cloudflare fleets (Workers, Neon), frozen at their release, are shut
down by stage 97, and the single-client install on Cloudflare goes with stage 97 step 4. ADR 1100's
second target is reversed. Operations, packs and extensions never ask where they run.
_Avoid_: platform (that is Composable OS), cloud, backend, provider (a provider is a model's or a
payment's)

### Box

(stage 70, ADR 1310)

The one EC2 instance a fleet's processes run on, a t4g.small in Sydney with 2 GiB of swap,
staging's and live's side by side, each fleet on its own Docker network `cos-<name>` with its own
Postgres. `cos` reaches it only through SSM Run Command; only CloudFront reaches each fleet's web
port. Its infrastructure is the private repository's module, which tells `cos` what it made in
the **deployment contract** (`/<name>/deployment`).
_Avoid_: server, instance (in prose), VM

### Operator process

(stage 70 step 4)

The host image run on the box (`operator prepare|preflight|migrate|clients|op`), the only
process that writes the registry and makes or changes a client's schema, in place of the
operator's Worker of the Cloudflare fleet. For `cos client` it runs in a session container that takes one statement
per SSM command and ends after a minute idle.
_Avoid_: migration job, operator Worker (the Cloudflare one)

### Host

The trusted code of one deployment: the app (staff UI, `/mcp`, the operations registry and
approval pipeline and, from stage 23, the HTTP surface), the runner and the gatekeepers. Client
apps and extension code reach it only through operations. Since stage 68 (ADR 1311) it is one Node
image run as **processes** by **role**, with the runner called in process; before, it was the app
Worker, the runner Worker and the gatekeeper Workers, and the gatekeepers stay Workers until stage
73.

### Role

(of a process; stage 68, ADR 1311)

What one process of the host runs, from `COS_ROLE`: `web` (HTTP: pages, the API, `/mcp`, a
client's own web domain), `worker` (the **schedules**, the **jobs** and the **workflow engine**) or
`all` (both, for local development and the tests). `connections` is reserved for stage 73. Both
roles hold the runner's code and call it as a function.
_Avoid_: service, server (for one role), Worker (for the Node host)

### Job

(the queue's; stage 68, ADR 1311)

A row in `core_jobs` in the client's own schema: background work of one kind (`automation-event`,
`routine-delivery`, `workflow-slice`), with its payload, due time, attempts, claim and state
(waiting, done or **dead**). It is enqueued in the batch of the change that causes it, so it exists
exactly when that change committed; the `worker` claims it, runs it, and retries it by its kind's
rules. A job that fails its last retry is **dead**: kept 30 days with its last error, shown to the
operator, run by nobody. A **one-off wake-up** is a job with a key: setting it again replaces it.
Not the Jobs pack's **Job** (a piece of trade work) or an assistant's **job** (an agent).
_Avoid_: message, task, queue item

### Schedule

and **firing** (stage 68, ADR 1311)

A schedule is an entry in the host's list in code (a name, a cron expression in UTC, a handler):
the runner's minute tick, the app's ten-minute steps and its daily maintenance. Each minute the
`worker` fires what is due for each client it serves; a firing is the row keyed by schedule and
minute that keeps it from running twice. "The minute cron" in older text is the minute schedule.
_Avoid_: cron trigger (that was Cloudflare's)

### Notice

(stage 68, ADR 1311)

A Postgres `NOTIFY` a process sends and another hears on its one listening connection: a hint with
an id as its payload, never the data, delivered only if the transaction that sent it commits. A
commit that enqueued jobs sends one on `cos_jobs` naming its **job scope**; the minute tick catches
up anything a lost notice missed.
_Avoid_: event (that is an automation's), message

### Job scope

(stage 68, ADR 1311)

The schema a job is in, as the `worker` names it: a client's id, `single` for a single-client
deployment, or `<scope>~draft` for a builder's draft over its preview copy. A scope that is not
served (paused, moving, behind) runs nothing; its jobs wait.

### Workflow engine

(stage 68, ADR 1311)

The host's own durable runs over three tables in the client's schema: an instance, its named
steps' stored outcomes, and the events sent to it. `run` is replayed from the top in **slices**
(jobs), each step's outcome returned on replay, so a step that finished runs once; a sleep or a
wait ends the slice and sets a wake-up. `AutomationWorkflow` runs on it, in the shape it had on
Cloudflare Workflows.

### Org

The organisation that owns a deployment. Its users, settings and policy live in that deployment.

### Core object

/ **base record**

A built-in record type with core tables and migrations: **Person**, **Organisation**, **Activity**,
**Task**. They were the CRM's core objects and are now every product's **base records** (ADR
0400): a record type every product has. "Core object" is the word in code and in the earlier
documents; "base record" is the word when talking about products. Stage 25 adds **Order**.
_Avoid_: Contact (use Person), Company/Account (use Organisation)

### Affiliation

A Person's link to an Organisation: title/role, start, end, `current`. One per person is primary.
Ending one and starting another is a **job change**.
_Avoid_: employment, membership

### Timeline-worthy field

A field flagged `track: "timeline"`, whose changes post a `system` Activity on the record.

### Saved view

A stored view of one object's records: a name and an object view spec (table, board, calendar or
gallery). Personal, or **shared** with the org (everyone sees it; its owner and admins change it).

### Board

A view that groups records into columns by a single-select field, with a count and an optional
sum per column. Moving a card runs the object's update operation.
_Avoid_: kanban (in code and copy; fine as a synonym in prose)

### Dashboard

A title, filters and widgets on a grid. Personal or shared; the shipped **Overview** lives in
code, and extensions can ship read-only dashboards (Deals' **Sales overview** and **Pipeline
health**). Dashboards are at `/dashboards`. The page at `/` is **Today**
(stage 79, ADR 1000), for every account; no dashboard is "Home" any more.

### Widget

One tile on a dashboard: KPI, bar, line, donut, funnel, table, leaderboard or markdown. Data
widgets run read-only SQL over `rec_*` views with named params bound from the dashboard's filters. A
date range ("today", "this month") is the business's, from its midnight in the organisation's time
zone.

### Click-through

A widget's filter template: clicking a segment, KPI or row opens the matching records as a
filtered list, exactly the records the widget counted.

### Relative value

A filter value that resolves when the list runs: `{ "$relative": "me" }`, `"today"`,
`"startOfMonth"`, `"startOfQuarter"` and so on. Saved views such as "My open deals" use them so
they stay right for whoever opens them, whenever.

### Record tab / record panel

A section or side-panel card that an extension declares on another object's record page: a view
spec filtered to the records related to the one shown. A record tab is a section of the tab its
**Settings sections**
Settings in three parts (stage 79 step 11, ADR 1000 decision 7): **Your business** (the set-up of
what the business runs on, grouped like the menu: each place's packs' settings and set-up lists,
and core's own rules such as General, Agreements, Checklists and Order settings), **People and
access** (users and roles, approval policy, devices, connected apps, support access) and
**Platform** (for admins: Installed features, Automations, Trash, System status, AI, storage,
updates). A person's own preferences are in the account menu.
_Avoid_: Extensions (it is Installed features, in Platform), the settings grid

### Tab key

names; a panel that names a tab key is a section of that tab instead of a card.



### Trash

Soft-deleted records (people, organisations, activities and tasks), listed by `trash.list` and
restorable for 30 days before they are purged.

### Purge

The scheduled hard delete of records that have been in Trash for more than 30 days. It runs daily
as an `automation` (`trash.purge`) and is audited like any operation. It removes deleted people,
organisations, activities and tasks, with their links and search entries. Live activities and
tasks linked to a purged record stay and lose only that link.

### Read counts

Successful reads by non-human actors (MCP, assistant, extension, automation), counted per hour,
actor, user, caller and operation in `core_audit_read_counts` instead of one audit row each
(`audit.readCounts`). Failed or refused reads still get an audit row (ADR 0090).

### Audit retention

How long write audits are kept: forever by default, or 1, 2 or 7 years (human admins only,
`audit.setRetention`). The daily cron's `audit.purge` deletes older audit rows through **purge
markers** (`core_audit_purges`), the only way past the append-only triggers besides erase.

### Compaction

30 days after a pending action was decided or expired, its input, preview and simulated records
are replaced by a `summary` (records touched by action, sizes); who decided what, and when, stays.

### Merge

Folding a duplicate record into a **survivor**: chosen field values, combined emails/phones/domains
and tags, the duplicate's affiliations, activity and task links moved over, and every extension
relation field that pointed at the duplicate re-pointed at the survivor (ADR 0247). The merged-away
record goes to Trash with a `merged_into_id` pointer and can be restored.
_Avoid_: dedupe (that is finding duplicates), combine

### Duplicate rule

A plain rule in code that says two records may be the same, with a reason sentence ("Same name and
same organisation: Acme"). People: same email (creation and import only), same name and
organisation, same name and email domain, same phone number, same name only. Organisations: same
domain, same name. There is no score; a pair can match several rules and all are shown (ADR 0247).
_Avoid_: match score, similarity, confidence

### Name key

A person's or organisation's name normalised by fixed code (`name_key`): lower case, diacritics
gone, "Family, Given" reordered, middle initials and legal forms dropped. Every write that sets a
name writes it, so duplicate rules are indexed lookups. Two records with equal keys have the same
name for every duplicate rule.

### Duplicate pair

Two records the scan found by at least one duplicate rule (`core_duplicate_pair`), `open`,
`dismissed` ("Not duplicates", never suggested again) or `merged`. Pairs that share a record show
as one group on the Duplicates page, with a proposed survivor: more activities, then the older.

### Erase

An admin-only hard delete for GDPR requests (`person.erase`, `organisation.erase`). Unlike a purge
it also **redacts** the audit log: content that mentions the record becomes `"[erased]"` (ADR 0019).
Activities and tasks only about the record are deleted; shared ones are scrubbed of its emails,
phone numbers and id, and the search index is purged of it. Pending actions that touch or mention
it are redacted, and rejected if still waiting. In-app assistant threads that referenced it
are redacted too (ADR 0019 amendment). It also reaches sync, extension data, run history,
notifications, events and synced email bodies, and puts a person's addresses on the
**erased-address list** (ADR 0320). A subscription the Person pays for or holds ends when the
period already paid for ends, nothing refunded and nothing more charged, as when a member deletes
their own account (ADR 0533). Their copy from the booking system goes too, and its refs and
addresses are **suppressed** so no later list brings them back (ADR 0926).

### Erased-address list

`core_erased_address`: SHA-256 hashes of erased people's email addresses (never the addresses).
Sync drops a listed address from everything it ingests: participants, links, suggestions,
signatures and the sender's own words. An admin removes an entry with `erasure.allowAddress` when
the person comes back by consent.
_Avoid_: blocklist, suppression list (that is email sending)

### Erase log

One R2 object per erase (and per allowed address) holding only hashes of the erased ids and
addresses, outside the restorable database. `erasure.reapply` reads it after a database restore and erases
again whatever came back.
_Avoid_: purge (that is retention), delete (that is soft)

### Activity

One entry on a record's timeline: a note, email, call, meeting or system event, or a chat message
in a **Conversation** (stage 36).

### Inbox

(stage 36)

The shared list of **Conversations** a business answers from: everyone on staff who holds
`inbox:read` (admins, members, viewers) reads it, admins and members work it, pack-role accounts
see none of it (ADR 0740).
_Avoid_: the notification list (that is the bell's), the leads list, help desk

### Conversation

(stage 36)

One exchange with one person on one channel (email or chat; texts later), with its status (open,
waiting on them, closed), who has it, what it is about and its reply times: `core_conversation`, a
core record. An email from an address that matches no Person is an **unknown sender**'s
conversation until staff link it to one. It is the support request; there is no other (ADR 0740).
_Avoid_: ticket, case, thread (that is the assistant's chat), assistant conversation

### Message

One email or chat message in a **Conversation**, in or out: an Activity of type `email` or `chat`
that points at its conversation and sits on the person's timeline. Only the host writes one.
_Avoid_: notification (that is a notice to staff)

### Note

(on a conversation)

A staff-only `note` Activity on a **Conversation**, never sent and never shown to the person; it may
mention staff, who are told. Not on the person's timeline.

### Private chat

(stage 159, ADRs 1070 and 2194)

What one person and one staff account say to each other, open while that account looks after the
person: a **Conversation** of the kind `direct`. Nobody else reads it, by any door. An admin may open
one for a day, for a reason both people see. The person's chat with the business is another kind,
`app`, which staff answer in the Inbox.
_Avoid_: coach chat, direct message, **private conversation** (an inbox one only admins and whoever
has it see)

### Private conversation

A **Conversation** only admins and whoever has it see, with its messages and notes, in every read
path; it leaves search, the `rec_*` views, embeddings and summaries for everyone. Anyone working the
inbox may mark one; an admin or whoever has it unmarks it (ADR 0740).
_Avoid_: private activity (that is one synced email or meeting only its mailbox's owner sees)

### Saved reply

(stage 36)

Ready words for a reply in the **Inbox**: a staff member's own (theirs alone, an admin included) or
shared by the whole inbox (written by admins, `inbox:manage`), with the channels it fits. Its words
hold only fixed slots (`{{person.firstName}}`, `{{staff.firstName}}`, `{{business.name}}`), which the
host fills for one conversation; never a free merge field. Written only by a person; archived ones
are kept and no longer offered (ADR 0749).
_Avoid_: template (stage 13's email templates, and a note kind's template), canned response, macro

### Inbox category

One of an admin's list of names a **Conversation** is filed under (bookings, payments, an injury),
set in Settings → Your business → Inbox settings; the inbox filters by it (ADR 0749).
_Avoid_: tag (that is a record's), note kind, label

### Note level

Who may read a note (stage 56, ADR 0830): `staff` (every staff account, the default and every
note before stage 56), `carers` (its author, the staff who look after its one Person, admins and
holders of `notes:clients`) or `sensitive` (its author, admins and holders of `notes:sensitive`;
listed locked, each opening with `note.open` audited). Levels 2 and 3 are in no `rec_*` view, no
search, embedding or summary, and no AI actor reads them with any grant. Only a note has one.
_Avoid_: private (a synced email's `private_to`, its owner's only), confidential, clinical

### Note kind

The business's kinds of note (stage 56, ADR 0833): Note, Session note, Sensitive, From the client
and its own, kept in Settings → Your business → Notes by `notes:manage`. Each has a template (labelled sections a
person fills in, which make the note's body), the level a note of it starts at and the lowest it
may ever have, whether **record files** may be attached to its notes (only From the client by
default), and later its retention and whether it is evidence. A retired kind is no longer offered
and keeps its notes. Every note has one; a note written without one is a Note, which stays `staff`.
_Avoid_: type (an activity's type: note, email, call), category, template (a kind's part)

### Record file

A photo (JPEG, PNG or WebP, at most 10 MB) or a PDF (at most 20 MB) attached to a note (stage 56,
ADR 0834) or to a pack's record through a file field (a review comment's picture, stage 105), typed from its bytes, kept privately in R2 under `files/` with a picture's location,
camera and other metadata removed, and served only to its note's or record's readers at that moment (the one
not-found to anyone else; serves of a level 2 or 3 note's file audited). Never in the media
library. An upload waits for its note or record for a day, then is purged; at most 20 a note; a
storage cap a human admin sets. It goes when its note is purged from the Trash, its record is
erased or dropped, or its Person is erased. No AI reads its bytes, but an agent on a test
environment reads a picture whose field allows it (`file.read`).
_Avoid_: attachment (an email's), media (the library's), document (a customer's Documents section
lists shared notes and their files)

### Member's file

A photo or a private file somebody adds from the member's app (stage 150, ADR 2100): `mfl_…`, in a
store of its own beside the **record files**. It is *shared* (whoever may read its record), *private*
(the person, their guardian and the staff its field names, every opening recorded) or a *profile*
picture (the person, their guardian and staff), chosen when it is sent and never changed. A picture is
made again from its pixels in two sizes, and nothing that arrived is kept (ADR 2101). Its **address**
is one person's, for five minutes, and works only with their session (ADR 2102). A shared one that
somebody asks to have **taken down** is hidden from everyone until staff check it.
_Avoid_: attachment, media (the library's), upload (the act, not the thing), record file (staff's)

### Looks after

A staff account that looks after a Person (stage 56, ADR 0831): it reads their `carers` notes
while the row is live. Set on the Person's page with `carer.set` by a person with `people:link`,
never worked out from bookings; ended with `carer.end`, effective on the next read.
_Avoid_: assigned, owner (a record's owner field), coach (the fixed role)

### Operation

One thing a user or AI can do, defined once in the operations registry with zod input/output, a
model-facing description, a permission and a risk class. It is exposed as a server function, an MCP
tool and a host module and, from stage 23, over HTTP (each is a **surface**). From stage 22 it also
declares its **audiences**.
_Avoid_: endpoint, action (an "action" is a gatekeeper term, below)

### Permission

What an operation requires of the caller's role: `records:read`, `records:write`, `records:erase`,
`audit:read`, `users:manage`, `policy:manage`, `extensions:manage`, `settings:manage`. Viewers have read; members read and write; admins all.

### Field registry

Per-object field definitions (name, type, filterable, sortable, `track`). Filters, sorts and
timeline tracking are validated against it.

### Risk class

How dangerous an operation is: `read`, `write`, `bulk-write`, `destructive`, `schema`, `extension`,
`outbound`.

### Actor

Who initiated an operation: `human`, `assistant` (in-app AI), `mcp` (an external MCP client),
`automation`, `extension` (extension code through `codemode:ops`).

### Approval pipeline

Gate → policy adjudicator → human queue, configured per org. It decides whether an operation applies
automatically, is denied, or waits.

### Floor

Deploy-time (env `APPROVAL_FLOOR`) rules the per-org policy can never loosen.

### Slice

A part of the business a product groups its places into (ADR 1080, stage 86): for a gym Classes,
Programs, Members, Events, Shop, Online, Team and Website. A product's `menu.slices` lists each
with its places (at most five), `landing` names the place before them (Today) and `across` the
places that serve every slice (People, Payments, Reports, Settings); every place is in exactly one
of them, and settings are filed by slice. Staff do not see slices: their menu is the side menu. A
page's name for tests and tools starts with its slice (ADR 1331). The host gives each person their slices (`places.mine`).
_Avoid_: section, module, area (a line of the side menu), app (a slice is not installed; packs are)

### Side menu

(ADR 2700)

The staff app's one menu, down the side of every page. A product that wrote none gets a plain one,
an area for each of its places. It has areas, each with its pages (`menu.sideMenu`), rearranges what the
places hold and opens nothing more. An **area** is one line of it (Classes, Money); a **page** is
one line under an area, and shows tabs where it holds several things. A **view** is one way of
seeing a page made of several lists, a button under the page's name. **Settings** is one entry at
its foot with a menu of its own. **Add** lists what the role adds every day. The **foot bar** is the
phone's row of up to five places along the bottom, the last of them **Menu**, which holds everything.
_Avoid_: section, module, slice (what the places are grouped into)

### Element name

(ADR 1331, stage 105)

What an element that means something is called on the screen, written as `data-cos="kind:key"`:
`screen:<slice>/<place>` (the page, from the menu place), `form:`, `dialog:`, `list:` or `record:`
and the object (`dialog:bookings.series.new`, `record:bookings.series/<id>`),
`field:<object>.<field>`, `action:<operation>`, `row:<object>/<id>`, `block:<block folder>`, and
`part:<screen>.<element>` for a hand-written screen's own element. Names are written from the
metadata a screen draws (the slice shell, the record form, the made-by-hand dialog, the list and
its rows, the record page, an operation's button, a pack's block), never typed by hand where
metadata gives one (`named`, `packages/ui/src/lib/cos-name.ts`). An element's full name is its
**chain**, from the screen down (`screen:classes/weeklyClasses › dialog:bookings.series.new ›
field:bookings.series.staffMember`). A review comment carries it, and the end-to-end specs find
elements by it (`byName`, `apps/app/e2e/names.ts`). They ship in every build; renaming an object,
field or operation renames its elements.
_Avoid_: test id, data-testid (`pnpm lint` refuses a new one)

### Preset

The org's approval policy: Cautious, Balanced (default) or Autonomous. Changed by human admins only.

### Pending action

One operation call the gate routed to review, recorded instead of applied: operation, input, the
agent's reason, actor, user, origin, risk class, a diff preview, the simulated result and its
dependencies. It is `pending` until a person approves it (`applied`, or `failed` if the record
changed or vanished meanwhile) or rejects it (`rejected`), or until it is `skipped` because
something it depends on did not apply, or `expired` (after 7 days by default).
_Avoid_: draft, proposal, request

### Change set

The pending actions a person reviews together. By default one per MCP session; Claude can open a
titled one with `changeset.begin` and finish it with `changeset.commit`. It is approved or
rejected whole or item by item in the **Approvals inbox** (`/approvals`).
_Avoid_: batch (that is a `*Many` operation), transaction

### Pending-change badge

The badge on a record's header and list row while a pending action would change it. Its popover
lists the actions and links to their change set. The record itself still shows real data.

### Provisional ID

The id a pending create gives its record (`per_pending_…`) so later pending actions in the same
session can refer to it, e.g. log an activity on a person not yet approved. Approval binds it to
the real id; it never reaches other sessions or the UI.

### Connected app

An MCP client (Claude Desktop, claude.ai, Claude Code, …) a user authorized over OAuth, with the
scopes they granted (`read`, `write`, `admin`). It is also the MCP session that pending actions
belong to. Users revoke their own in Settings → People and access → Connected apps; admins can revoke anyone's.
_Avoid_: integration (that is a gatekeeper), token, client (when you mean the authorization)

### Policy adjudicator

The optional AI reviewer (model role `review`) that judges each pending action the gate routed to
review against the org's **written policy**: `approve`, `deny` or `escalate`, with a confidence
and a reason (ADR 0031, ADR 0204). Its mode is `off`, `shadow` or `active`. In active mode an
`approve` at or above the confidence threshold is applied as the original actor and attributed to
the adjudicator (`decided_by = adjudicator`); everything else, a `deny` included, stays for a
person. It never approves what the **floor** or an always-reviewed operation (extension installs)
routed to review, nor outbound, schema or extension changes. Its **verdicts** are shown to human
approvers only, never to the actor, and every one is stored (`core_adjudication`) and audited
(`adjudicator.verdict`). Its **reviewer** is the LLM (model role `review`) or Jev through the
**Judge** (placement `adjudicator.policy`), Jev by default while the judge has a key (ADR 0204,
ADR 0230, ADR 0233).
_Avoid_: adjudicator alone in UI copy, AI approver

### Shadow mode

The adjudicator's first mode once switched on: it judges and records verdicts, and approvers see
them next to each item in the Approvals inbox, but it never acts. The **agreement rate** (how its
approve and deny verdicts match people's decisions, with a verdict × decision confusion matrix, by
day or week) shows whether to trust it. Only an admin switches it to active, and only from shadow.

### Written policy

The org's plain-language rules the policy adjudicator judges by: what may be approved, what must be
denied, what needs a person. Only human admins edit it (`adjudicator.setPolicy`, audited). Each
save is a new version with a SHA-256 hash; every verdict records the version it used. For the Jev
reviewer it is a list of **policy rules**: one per line, split and numbered by code (`policyRules`),
a section heading qualifying the rules beneath it ("Never: Delete any record"), at most 60. Jev
never sees the agent's reason, so a rule that allows a change only on what the reason says is
never met (ADR 0233).
_Avoid_: prompt, rules file

### Extension

A unit of customisation written as code against the SDK contract: one `defineExtension` manifest
and its files (objects, fields, views, automations, tools; `defineObject`, `defineDashboard`,
`defineAutomation`, `defineTool`). The unit of the contract (ADR 0023). A **shipped extension**
ships with the platform as part of a **pack** (`packs/<id>/`, stage 24; an org's
own extensions in its client repo are shipped extensions of its product). A **runtime extension**
is written by the builder in a deployment, published there and stored in the extension workspace
(ADR 1090).
_Avoid_: package (that means a pnpm workspace package), plugin, app

### Extension workspace

Extension source as rows in the client's schema (stage 68 step 3, migration 1750): versions (a
version is a set of files with a message and an author), one working copy per extension, and the
build and summary caches. Approval reviews a diff, and rollback reinstalls an earlier version. It
runs no code: the executor does. Before stage 68 it was an `@cloudflare/computer` Durable Object
with a git repository per extension.

### Executor

What runs extension code, from the runner (and from workflow steps). Each run gets its code from
the **Sandbox port**'s `get` with a **stable loader id**, and its context arrives as arguments.
_Avoid_: sandbox host (for the DO)

### Sandbox port

and **local sandbox** (stages 68 and 69, ADR 1311)

Where pack, extension and Code Mode code runs (`SANDBOX`, `@composable-os/db/sandbox`), in the
Worker Loader's shape: code by a stable key, throwaway code, and the type checker.
`@composable-os/sandbox` implements it: a deployment's is each client's own Lambda function (the
**sandbox function**, `<prefix>-<client>`), whose runs call back on the host process's **door**
with a token for that run alone; the local sandbox runs the same entry in child processes on a
developer's machine, allowed only in development and tests and never a boundary. Every run of
client code is a fresh process, so no run sees what another left.

### Proved pack

and **in the host** (ADR 2600)

A shipped pack the release lists as safe to run in the host process, from the code compiled into the
release. It runs **in the host** where the deployment names it in `COS_IN_HOST_PACKS`, under the same
permissions, and in the sandbox everywhere else. An extension written by a business or its AI never
does.
_Avoid_: trusted extension, native pack

### Unit

(ADR 2601)

Several operations a pack in the host saves together, with `ctx.together`: all are kept or none is.
Each still has its own checks and audit row. It is short, because the client's other saves wait for
it.
_Avoid_: transaction (in what a pack author reads), batch (one operation's own writes)

### Sandbox function

(stage 69, ADR 1315)

A client's own Lambda function on a fleet, `<functionPrefix>-<client>`, where its pack code,
extension code, saved producers and Code Mode scripts run, a new process per run. It sits in the
sandbox subnets with no route out and no name resolution, and reaches only its fleet's doors.
`cos client add` makes it and `cos client remove` deletes it; `cos fleet upgrade` publishes a new
version of each client's. One per client is the isolation: no other client's run is sent to it.
_Avoid_: lambda (in prose), worker, tenant function

### Door

(stage 69, ADR 1315)

The second listener of a host process that runs code (web and worker), on the box's private
address, the only place a sandbox function or the checks function can reach. It answers a key's
code, a run's host calls and a check run's files and answer, and only for the token of a run in
progress in that process; the token ends with the run.
_Avoid_: callback, proxy, gateway

### Checks function

(stage 69 step 8, ADR 1315)

A fleet's Lambda function built from the checks image, where a business's extension tests and the
screen lint run: one invocation per check run, in the sandbox subnets, exiting after each. See
**Checks sandbox**.

### Boundary check

(`cos fleet check`, stage 69 step 7)

The proof, on a deployed fleet, of the sandbox's security statement: from inside a client's
sandbox function and the checks function nothing is reachable but the door, the door answers only
the run's own token, the host role can invoke only its own fleet's functions and change none, and
the conformance suite gives its recorded results. Run after an install, an upgrade, a new client
or a change to the module's network or roles.

### Stable loader id

The deterministic sandbox key (the Worker Loader's id before stage 68) of code that runs more than once. For a tool it hashes the
extension id, commit, host-module set, SDK and runtime hash, contract version and compatibility
settings. The same inputs always mean the same code. Only throwaway code (Code Mode scripts) runs
without one, through `load()`.

### Extension object

A record type declared by an extension. It is stored in `x_<extension>_*` tables, which the host
reconciles from the declaration.

### Extension principal

The identity an extension's code acts as: `extension:<id>`, a `core_user` row of kind `extension`
that never signs in. Its calls go through the gate as actor `extension`, limited to the extension's
declared permissions (objects it may read or write, operations, host modules). Those permissions
are approved like OAuth scopes: a version that asks for more (**widening**) is shown as such on its
proposal and always waits for an admin.

### Working copy

An extension's files in the extension workspace as they are now, including edits not yet
committed. `extension.write` changes it; `extension.check` checks it; `build.extension` commits it
and records it in the builder's draft (stage 87 step 3), and `extension.propose` (the operator's)
commits it for approval. Nothing in a working copy is live. Authoring is the builder's alone: the
authoring operations are not exposed over MCP or offered to the Assistant (stage 87 step 10, ADR
1090).
_Avoid_: draft (in the approval sense), branch

### Extension proposal

A committed version of an extension waiting for approval: one pending action (`extension.apply`)
in the proposer's change set, with the diff from the installed version, the host-computed impact
(schema changes, permissions requested or widened, host modules, tools, triggers), the check
result and an AI-written summary. Approving it installs that commit. The app no longer shows or
makes one: the builder's Publish is the review (ADR 1090); `extension.propose` stays for the
operator.

### Build

(stage 87 step 1: ADR 1090)

The full-screen page (`/build`) where a business's owner and admins (`extensions:manage`) change
how their app is designed (its screens; later its records, menu and words) by talking to the
**builder**: one chat per business, kept as rows in its schema (stage 72 step 3, ADR 1313), that
its admins share, one turn at a time, on model role `build`. The frame draws the Build link, so no product's menu can remove it; a product may turn Build off
whole (`build: false`, ADR 1420, as the gym does), and then the host refuses the link, the page,
the chat and every `build.*` operation, while saved views and dashboards stay. Running the business (prices,
settings, records, automations) is not the builder's: that is the app's screens and the Assistant.
_Avoid_: designer, studio, setup (Setup is the first-visit wizard)

### Draft

(of the builder)

The business's one list of **changes** waiting to publish. A change is one call of a **builder
tool** (an operation that declares how its change is undone once live: `build` on
`defineOperation`), recorded with plain words, its kind, who asked for it and what it uses; checked
by a dry run when it is made; applied to live data only at **Publish**, which replays the list as
the person publishing and records a **version** with each change's **reverse**. History goes back
by publishing a draft of reverses.
_Avoid_: change set (the approval queue's), working copy (an extension's files), pending action

### Eject

Taking over a shipped extension as a runtime one: `extension.eject` copies its source into its
working copy, and once a proposal for it is approved it is a runtime extension that new releases no
longer update. Without ejecting, a shipped extension can only be **extended** (fields on its
objects, views and tools from another extension), never modified.
_Avoid_: fork

### Code Mode

The MCP `code` tool: a short ES module the client model writes runs in a throwaway sandbox as the
connected user (actor `mcp`), calling operations through `codemode:ops` under the same gate and
simulation as the other tools. It needs write permission, runs one script per user at a time, and
is rate limited.

### Extension tool

A function an extension declares with `defineTool`. It is an operation named `x.<extension>.<tool>`
and runs in the sandbox.

### Formula field

An extension field computed from other fields of the same record by a small typed expression
(`coalesce(budget, 0) - coalesce(spent, 0)`). It is parsed and type-checked by `extension.check`,
compiled to SQL in the `rec_*` view, so it can be filtered and sorted, and it is never written. No
cross-record rollups.

### Deal

A potential sale (`deals.deal`, from the shipped Deals extension) moving through a pipeline: value
in the base currency, stage, probability, owner, organisation, expected close, and a won/lost date
set automatically. **Deal participants** are the people on it, each with a role.
_Avoid_: opportunity

### Lead

Inbound interest (`leads.lead`, from the shipped Leads extension, which requires Deals): a
lightweight item linked to a real person, a real organisation or both, with a lead status, a source
and an owner. A lead never holds copies of the person's or organisation's details.
_Avoid_: prospect, a "lead" person record

### Lead status

Where a lead is: new, contacted, qualified, unqualified (with a reason) or converted. Admins can
add, rename and reorder statuses and sources under Settings → Platform → Installed features. Converted is set only by
conversion.

### Conversion

Turning a lead into a deal with `leads.convert`: a deal on the lead's organisation and owner, with
the lead's person as a participant and each record linked to the other. Nothing is copied. Safe to
run again after a failure; a converted lead cannot be converted again.

### Lifecycle stage

Where a person is in their relationship with you (subscriber, lead, marketing qualified, sales
qualified, opportunity, customer, evangelist, other), from the opt-in shipped `lifecycle` extension.
Conversion moves a person to opportunity; nothing else moves it automatically.

### Assignment rule

A core rule per object with an owner field (person, organisation, leads, deals): ordered conditions
on the record or a record it links to, and a method (round-robin among chosen users, or one user).
The first enabled rule that matches owns a record created without an owner. Rules run on create and
when someone chooses Assign by rules, never on update.

### Fallback owner

The owner an object's records get when no assignment rule matches. "No owner" is allowed.

### Pipeline

An ordered set of stages deals move through ("New business", "Renewals"). Pipelines and their
stages are records, edited under Settings or by AI through record operations.

### Pipeline stage

One step of a pipeline: its order, its type (`open`, `won` or `lost`), a default probability and
its **stage rules**. In code and UI copy "stage" means this when talking about deals; the build
roadmap's stages are a different word (see **Stage** below).

### Stage rule

A field a stage requires before a record may enter it (Proposal needs a value and an expected close
date; Lost needs a lost reason). The host enforces it in the record operations for every actor and
refuses a move with an error naming the missing fields. A stage rule may require a **host fact**: a
read-only field only the host (or a person's own tool of the declaring pack) sets, such as a job's
`acceptedAt`, so nobody moves a job into Accepted by hand; the stages it gates are an admin's to
change, in person (ADR 0750).

### Stage behaviour

The contract's declarative `stages` key (ADR 0100): it makes an extension object move through stage
records with stage rules, probability, status, a closed date, stage history and "Moved to" posts.
Deals uses it; AI-written extensions can too.

### Archetype

A shape an object takes from the SDK (ADR 1140, stage 89): a function returning fields, behaviours,
record tabs, views, the object role and the screen binding, which a pack's object adopts and only
adds to (`adopt`). The first are **staged** (a record moving through pipelines of stages), **held**
(something a person holds for a period) and **scheduled** (a booked time staff work). Nothing is
inherited at run time and there is no base table; the object carries a mark naming its archetype.
Not a parent pack (ADR 0980). Wording: an object *takes* or *adopts* an archetype.
_Avoid_: base class, template, inheritance

### Party

A person or organisation on a record in a role the record's object declares (a job's tenant, a
deal's decision maker): the core record `core_party` (ADR 1141). Being a party gives no access to
the record.
_Avoid_: participant (Deals' old object), contact (a person's details)

### Domain brief

What one kind of business needs, written before it is built (`docs/domains/`): who uses it, its
words, objects and roles, journeys, and each need met by a pack, the platform, the product or
nothing yet (a gap).

### Stage history

One row per stage a record has been in, with entered and left times (`rec_stage_history`). It powers
time in stage and velocity. State-driven objects have the same in `rec_state_history`; both are
the transition engine's one history table.

### State machine

(`states`)

The contract's declarative `states` key (ADR 0425): a select field whose options are the states,
an initial state, and the allowed **moves**. Each move says who may make it, the fields it
requires and whether it is final. The set is fixed in code, where stages are records an admin
edits.

### Move

One allowed change of state, from one state to another. A write that makes a move not declared, or
makes one as someone the move does not list, is refused.

### Mover

Who makes a move: `staff` (everyone who calls an operation today), `customer` (stage 22) or
`host`.

### Window

(on a move)

When a customer may make a move or a create, worked out from fields of the record or the record a
relation points to: from a moment until another, each a datetime less whole local days and then
minutes (booking opens 7 days before a class, closes at its start). Checked by the transition
engine against the host's clock; staff and the host are not bound (ADR 0503). A **staff-only**
rule is a boolean that, while true, refuses a customer the move or the create.

### Requested move

A move a caller asks for by name (`cancel`), which the host resolves to one of the states listed
for it by who is asking and the time: a member's cancel is on time or late by the host's clock
(ADR 0503). A request is never stored.

### Host move

A move only platform code can make (an order becomes paid when the payment provider confirms it).
No person, MCP client, extension or import can make one, because no operation passes on who is
moving.

### Transition engine

The one place in the host that decides whether a record's move is allowed, which fields it
requires and who may make it, and writes its history with the write (ADR 0425). `stages` and
`states` are two declarations it runs.
_Avoid_: workflow, state hook

### Base currency

The deployment's one currency (Settings → Your business → General). Currency fields without their own currency
show in it. Changing it relabels amounts; there is no FX.

### Seed record

A record an extension declares to be created once when its object is installed (the default
pipelines and stages), with a deterministic id. A pack seeds only what it cannot work without, in
neutral words; anything named for a kind of business is a product's **setup** (ADR 1160).

### Product setup

The set-up records and settings a business starts with, listed in its product
(`products/<id>/setup.ts`, stage 91, ADR 1160): **setup entries** of three kinds
(`record`, `settings`, `call`), each run once per client as an operation call by the host after
its packs install, recorded by key in the client's ledger (`core_product_setup`). An untouched
copy follows the product's later changes; an edited one is left. A business is **new** on its
product when nothing was installed before its first install, and **running** otherwise (a release
added setup later, it was moved onto the product, it was imported). An **upgrade entry**
(`upgrade: true`) is a new entry that also reaches running businesses. Not a **starter** (stage 82: a rule,
automation or pipeline the product ships), and not a **seed record**.
_Avoid_: template, preset (stage 79's menu)

### Scenario

A test in `products/<id>/scenarios/` that walks one day of a kind of business through operations
across its packs, as the people who do it, in workerd (stage 91 step 7). It starts from the
product harness (`productHost`, `@composable-os/products/testing`): a host with the product's
packs and setup, and an admin, a member of staff, a holder of each pack role and customers. Every
product has one, unless it is on `SCENARIOS_PENDING`. Not a **journey** (stage 53's automatic
messages), and not an e2e test (which drives screens).

### Quarantine

What happens to an extension after 3 consecutive failed runs: it is disabled (status
`quarantined`, with the reason), admins see it on Settings → Platform → Installed features, and its last-known-good
version is offered for rollback. Enabling it again resets the failure counter. Failures that are
the caller's (invalid input, unknown tool) do not count.

### Last-known-good

The most recent installed version (commit) of an extension that completed a run without failing.

### Automation

Extension code declared with `defineAutomation`: a **trigger**, optional declarative conditions,
declared **steps** (with intents: what they read, write, notify and wait for) and a `run` handler
shaped like a Cloudflare Workflow. The host renders its plain-English **summary** and **step
diagram** from the declarations, never from AI. Enabled, disabled (an admin's choice), waiting (it
runs **only with** an extension that is not installed and on) or paused (a safety rail tripped).
Id `<extension>.<key>`, e.g. `deals.wonOnboarding`.
_Avoid_: workflow (that is the Cloudflare primitive a run executes on), rule, flow

### Only with

An automation's `onlyWith: ["<extension>"]` (ADR 0812): the other extensions it needs, when the
rest of its own extension does not. The extension installs without them; the automation waits,
starting no run and listed as waiting, until every one is installed and on; then, if it names an
object of theirs that does not exist, it is listed as broken. Reviews' "after the Nth class" runs
only with Bookings.
_Avoid_: optional dependency, companion pack; `requires` is the whole extension's need

### Trigger

What starts an automation's runs: a record event (`created`, `updated`, `deleted`, `restored`), a
field change (from / to), a `schedule` (cron in the automation timezone), `dateRelative` (N days
before or after a date field, daily; or some minutes before or after a datetime field, checked every
minute, ADR 0570), `manual` (a record button or bulk action) or
`approvalDecided`, a `webhook` (a verified delivery to an endpoint, optionally of given event types)
or a `syncEvent` (email/calendar sync wrote, changed or removed an activity linked to a known
person or organisation; the activity is the trigger record).

### Connection binding

A person's consent that an automation uses a connection: the automation declares named
connections it needs (`connections: [{ id, gatekeeper, purpose }]`) and someone binds each to a
connection they own (or, an admin, to an org connection). Steps then act through it as the
connection's owner. Recorded with who and when; revoking it, disconnecting or expiring the
connection, or deactivating its owner pauses the automation and tells the admins. An automation
with an unbound connection is "Waiting for connections".
_Avoid_: grant (that is a gatekeeper's resource access), run-as user

### Run

One execution of an automation, on a Cloudflare Workflow whose id derives from the run's
idempotency key, so a duplicate event never runs twice. Statuses: queued, running, waiting (a
sleep or wait), review (paused on a pending action), completed, failed, cancelled, expired,
skipped. Kept 30 days (failures 90). Each `step.do` runs in a Dynamic Worker as actor `automation`.

### Test mode

A dry run of an automation against a chosen record through the simulation overlay: nothing is
written, waits are skipped and shown, and it reports the writes, notifications and approvals the
real run would produce.

### Cascade

Automation-caused changes triggering further automations. Events carry the cascade depth and chain;
depth is capped at 3 (deeper events are dropped and logged) and an automation never retriggers
itself on the same record within one cascade (cycle detection).

### Kill switch

An org setting that pauses every automation at once: no new runs start and running ones stop at
their next step. Only a human admin can engage or release it.
_Avoid_: emergency stop, pause all

### Notification

A typed message to one user in the in-app notification centre (the bell and its list, not the
shared **Inbox**), with a link
to a record, approval, automation or run, read or unread. Sent with `notification.send` by
automations, approvals and the system. Its type routes it to email or Slack per the recipient's
preferences (cos-runner's minute cron delivers them, ADR 0172).
_Avoid_: alert, message (when you mean the stored notification)

### Notification preference

A person's choice, per notification type, of whether a notice also reaches them by email or Slack
DM (in-app is always on), and whether they get the daily digest in the app (on by default) and by
email (off by default).

### Daily digest

Once a day, from the admin's digest hour in the automation timezone, one summary per person:
changes others (including the assistant and automations) made to records they own or are assigned
in the last 24 hours, their tasks due today or overdue, the approvals waiting (for people who can
approve) and their unread notices. It arrives as an in-app `digest` notification when there is
news, and by email when they asked for it, at most once a day, optionally opening with a labelled
AI overview (ADR 0206). Activities are never part of it.
_Avoid_: daily summary, newsletter

### Channel route

An admin rule that posts a short message with a link to a Slack channel when a record of an object
is created, updated, deleted or has a field change (e.g. deal won → #sales); activities are never
routed. Dormant since stage 73 step 9 deleted the Slack gatekeepers (ADR 1310 decision 29): with no
Slack connection there is nothing to post through, and the same holds for a person's Slack choice.

### Escalation

An unread "Approvals waiting" notice sent again by email or Slack after the admin's delay; an
escalation is never escalated.

### Host module

A `codemode:*` import that extension code can call, backed by trusted host code. Examples:
`codemode:ops` (operations), `codemode:ai` (model roles), `codemode:<gatekeeper>`.

### Gatekeeper

The code that mediates all access to one external service: a module of the **connections
process**, on our own gatekeeper interface (stage 73, ADR 1314). It handles the account (OAuth or
a key), exposes a capability API per resource, journals actions and answers the provider's
requests. The term comes from Cloudflare OS, whose gatekeepers were Workers. The ones that ship:
Google Calendar, Outlook calendar, inbound and outbound email, inbound webhooks, payments, text
messages, and the fake provider in development.
_Avoid_: connector, integration (when you mean the code)

### Integration

The user-facing name for a connected gatekeeper ("Google Calendar integration").

### Connection

One connected gatekeeper account: **personal** (a user's own; only that user's actors may use it)
or **org** (set up by an admin, e.g. a shared inbox or the business's payments; everyone's actors
use it). It has an owner, a sharing level, a status (connecting, active, expired, error,
disconnected) and its bound **resources** (a mailbox, a calendar, a webhook endpoint), each served
by its gatekeeper. Settings → Platform → Integrations manages them.
_Avoid_: connected app (that is an MCP client), account (the provider's side)

### Integration host

The Durable Object in cos-runner, one per connection, that implemented the Workshop side of the
gatekeeper interface until stage 73 step 9 deleted it: the **connections process** took its place
(ADR 1314). The connections process's per-connection part (`ConnectionHost`) does what it did: owns
the connection's account and hooks, runs the connect handoff, decides outbound actions and
observations, and runs sync.

### Connections process

The process on the box that alone holds the key to connections' credentials (`CONNECTIONS_KEY`) and
so alone calls providers with them (ADR 1310 decision 17). Web and worker reach it with a local call
over a Unix socket; it keeps each connection's state, sealed credentials, action journal and inbound
events as rows in the client's schema, takes one Postgres advisory lock per connection for each
call, and runs each gatekeeper as a module of our own interface, not a Worker. A provider's request
at `/gatekeeper/<vendor>/*` passes through web to it unchanged.
_Avoid_: connections service, integration worker

### Received mail

Mail sent to a mailbox at the deployment's own domain (`<name>@<domain>`, the `email` gatekeeper):
Amazon SES receives it into the deployment's bucket, and the connections process hands it to the
host's ingest as a synced mailbox's mail (stage 73 step 6). Only on a host of one business.
_Avoid_: email routing (that was Cloudflare's), inbound hook

### Sharing level

How much a connection's synced mail and meetings disclose to the CRM, chosen by its owner: *full*
(subject, participants, time and content), *metadata* (subject, participants and time) or *none*
(don't sync). Writing into the shared CRM is the point of disclosure. A synced activity can also be
marked **private** afterwards (only its owner sees it).

### Outbound action

A side effect a gatekeeper submits (send an email, send a text, refund a payment). It is
gated as risk `outbound` by its **action kind** (`email.send`, `payments.refund`); under Balanced it
waits in the Approvals inbox unless the gatekeeper marks the kind auto-approvable and an admin
enabled it. Approving it makes the gatekeeper apply it, in order per resource.
_Avoid_: operation (an outbound action is not in the registry)

### Accounting contract

The typed session an accounting gatekeeper serves (`AccountingSession`, ADR 0880): read the
books' accounts, tax rates, lock date and contacts; post a contact, a summary, a transfer, an
invoice, a credit note, a payment or a refund, each with the host's **reference** (`cos:…`) so it
is found again and never written twice; void only a document the host posted, always approved by
a person. No delete, no edit of a posted entry. It is a library the connections process serves
(ADR 1660), and each accounting system passes its **conformance suite**. The only system so far
is the fake books (`accounting-fake`), for development and tests, so on a released host
**accounting sync** has no books to choose yet.
The connection is **the host's alone** (ADR 0881): only the host's own call (`callAsHost`,
purpose `accounting`) reaches it, never a person, an AI, Code Mode or an extension
(`accounting_host_only`).
_Avoid_: connector, sync adapter

### Accounting sync

The host sending its own money to a business's books (stage 61): through one **accounting
connection** a human admin chose (the books), from a **start date** on, to the accounts and tax
rates a person with `accounting:manage` chose in the **mapping** (each category, tax code, fees,
the clearing account, the payout bank account, each recorded-payment kind, rounding, refunds and
the invoice default). Each entry waits in the host's **outbox** (`core_accounting_post`) with its
fixed reference until it is sent once; a person approves each day until fourteen days are approved.
_Avoid_: export, integration (it is core, not a pack or a generic integration)

### Accounting outbox

The entries waiting to go to the books (`core_accounting_post`, ADR 0882), each queued once by its
reference with the **mapping**'s keys where the books' refs go, and sent by the host's runner on
the minute cron. An entry is **claimed** before it is sent and recorded after; an **uncertain
outcome** (an answer lost, a run that stopped) is looked up by its reference before anything is
sent again; a refusal **holds** it with its reason for a person (who may **retry** or **skip** it,
with why), a transient one retries on a schedule. An entry that **depends on** another (a payment
on its invoice) waits for it. Nothing is dated inside the books' **lock date** or sent from before
the **start date**. While approval is on, a day's entries **await approval** until a person
approves the day. An entry the host knows was **applied** is never sent again, only looked up; a
person's details travel in its `detail` alone, so an erase clears them there. A reference is
unique per set of books: after a **change of books** the old books' unsent entries are skipped
and nothing already sent is posted again.
_Avoid_: queue (the automation events' outbox is **Outbox**), job, sync log

### Booking system contract

The typed session a booking system's data is read through (`BookingSystemSession`, in
`packages/booking-system`, ADR 0920): read the site, its people, membership types,
memberships and passes, class types, classes, bookings, staff, one person's past visits, and the
hints the system sent. Read only: no write of any kind and no outbound action, so nothing is
journalled or approved. Every answer is copied into the contract's shape, so nothing else about a
person leaves it. It is served from **loaded files** (the **file source**: a people file and
optionally a timetable a business exported, mapped by column and dry run first), which passes the
contract's **conformance suite**. No gatekeeper serves it since stage 73 step 9 deleted the
booking-system gatekeeper and its fake (ADR 1310 decision 29): a system read through its API would
be a gatekeeper of the connections process again.
_Avoid_: connector, sync adapter, import

### Booking system

An outside system where a business's members book classes and hold memberships, kept beside the
new system for a while. Its data reaches the host only through the **booking system contract**,
read only. _Avoid_: provider (that is payments'), source

### List (booking system)

One loaded file of one kind from the booking system: `members` (people with their memberships and
passes) or `timetable` (classes, their bookings and their coaches), with the date it was exported.
A load **replaces** the list of its kind. A list is as old as its file: a `members` list past the
**largest age** (31 days by default) is "too old to count", and the holders of
`bookingSystem:manage` are told once 3 days before and once when it happens. _Avoid_: import, sync

### Loading a list

A person with `bookingSystem:manage`, never an AI, uploads a file exported from the booking system:
`outside.file.preview` (the **dry run**) maps its columns (the saved **mapping** for a file of the
same shape, else a suggestion from the headers; **value maps** turn the export's own words for a
status, a kind or a plan into the contract's) and says, writing nothing, what the load would do
against the current list and which rows are refused and why; `outside.file.load` does exactly that
or, if anything changed since (the file, the copy, an erase), refuses (the dry run's
**fingerprint**). The file is read by its content and never kept: the browser sends it again for
the load (ADR 0923). It is never queued for approval (`neverQueued`: refused where approval would
apply), and an erase, link or other load between its plan and its write fails it. A mapping holds
no person: a value-map word that is a name, an address or an
id in the file is refused. _Avoid_: import (an import makes records that stay), upload (nothing is
stored)

### Outside person

, **outside membership**, **outside class**, **outside booking**, **outside staff**

The host's copies of what the booking system's current lists say (`core_outside_*`, ADR 0922), read
only through `outside.*` and in no `rec_*` view. Each carries the list it came from and so its age.
An outside person is kept only while they are a member, hold a live pass, are booked in the
timetable, or are staff-linked. _Avoid_: synced member, imported member (an import makes records
that stay)

### Outside suppression

`core_outside_suppressed`: keyed hashes (the deployment's salt, as the consent register's
suppression list) of an erased Person's addresses (but one someone else holds) and of the refs of
the outside rows linked to them (never of a row linked to nobody, which may be a family member's),
never the values. A row linked to another Person or a staff account is never removed for them,
at the erase or at a later load (one rule, `keptByLink`). Every load keeps nothing they name, a link by hand refuses them, the erase log carries
them so a restore gets them back, `erasure.allowAddress` lifts an address with that erase's refs,
and a person with `bookingSystem:manage` lifts a reused ref (`outside.suppression.lift`). A lost
salt is refused, loudly (ADR 0926). Not the erased-address list (that is the Person's own
addresses, for mail too) and not the contact suppression list (that is sending).

### Removing a list

`outside.lists.remove` (a person with `bookingSystem:manage`, never an AI): the current list of a
kind, or both (what disconnecting the booking system means for a list), stops counting at once and
its rows are deleted in bounded passes, only ever rows of no current list; a copy bigger than one
call's is finished by the daily maintenance (or `finish: true`). The settings, the lists' log,
suppressions, unlink decisions and the timeline stay (ADR 0926).
_Avoid_: disconnect (there is no connection), purge

### Linked (by address)

An outside person matched to exactly one live Person holding the same (folded) address, or an
outside coach to one staff account: not a merge, and not proof that the Person is them. Nothing on
the Person changes. Several candidates, or several outside people on one address, wait in **To
match** for a person with `bookingSystem:manage` to link by hand (`outside.link`, with why), which
is kept across loads by ref. A merge moves links to the survivor; a purge drops them; an erase
removes the outside rows. _Avoid_: merged, synced

### Suggested contact

An external address the org has exchanged mail with at least twice that matches no person,
shown grouped by domain in the Suggested contacts inbox for one-click add. Nothing is created
automatically. The inbox also lists suggested **job changes** from mail (a bounce, a new signature,
a new domain), applied with `person.changeJob` on confirmation.

### Integration event

An inbound event for automations: a verified webhook delivery (typed, e.g. `invoice.paid`) or a sync
event (`email.received`, `meeting.updated`). Kept 90 days; cos-runner's minute cron turns them
into `webhook` and `syncEvent` triggers and marks them consumed.

### Outbox

(automation events)

Where an operation's automation events were written in the same batch as its change, sent to the
queue after commit and deleted (ADR 0171). Since stage 68 the events are **jobs** in that batch,
and the outbox table is gone (migration 1758).

### Principal

The authenticated caller of a request: `{ userId, email, name, roles }`, resolved by the identity
adapter for every route and server function. In the operation layer the principal is one of
these kinds, one per audience: `staff` (a user and their role), `customer` (a customer account and
its Person), `public` (no account), `device` (an enrolled device, ADR 0781) or `practitioner` (a
practitioner account and its own Person, stage 43, ADR 0581). A handler reads it as
`ctx.principal` (stage 22, ADR 0412).
_Avoid_: user (when you mean the caller of a request), session

### Identity adapter

The deploy-time choice of how a Principal is resolved: `better-auth`, the only one since stage 71
deleted `cloudflare-access`, selected by `IDENTITY_PROVIDER`. Implements `IdentityProvider`.

### Assistant

The in-app AI, named "Assistant" by default and renamed in Settings → Your business → General (`assistantName`;
never "Claude"). Each person has one, with one **thread**. Its front agent answers with the
`assistant.core` model role and acts as actor `assistant` for the signed-in person, as an MCP
client of our own MCP server (the same tools, gate, change sets and simulation as an external
client). It opens docked on any page, at `/assistant`, from "Ask AI" on records and "Ask about N
selected" on lists, and knows the page, record and selection (ADR 0030, ADR 0200, ADR 0340).
_Avoid_: Claude, chatbot, copilot

### Thread

A person's one chat with their assistant, which never resets: rows in the client's schema (its
messages, turns and small values, stage 72 step 3, ADR 1313), one writer at a time by the thread's
lock, plus one `core_assistant_thread` row. A **turn** is one message and
everything the assistant did to answer it. Older messages stay searchable (`thread.search`). "Your
chat" in the UI (ADR 0340).
_Avoid_: conversation (stage 7b had many per person; there is now one), session

### Prefix

and **tail**

What a turn sends the model, in two parts (ADR 0341). The prefix (instructions, tools, memory, the
"where we left off" note, then the messages since) is byte-stable across turns so the provider's
prompt cache keeps hitting; its hash is recorded per turn. The tail is what changes every turn
(pending memory lines, page context, display facts, the time), sent as a `<context>` block at the
start of the new user message and kept with that message afterwards. The person never sees it.

### Playout

What the person actually heard of a spoken reply: `spoken`, `partly_spoken` (with the words
`unsaid`) or `unspoken`, worked out from the milliseconds the browser played. The model is shown
only what was heard (ADR 0349).

### Dictation

The mic in the chat box: words stream into the box, a cleanup pass tidies them, and the message
is sent as if typed. Not **voice chat**, where the assistant talks back and messages show in
italics with a mic (ADR 0349).
_Avoid_: voice input

### Thread compaction

Folding a thread's older messages into a short "where we left off" note, keeping the last ~10
exchanges, when a cost model says it is cheaper, between 24k tokens and 80% of the model's window
(ADR 0341). The messages themselves stay, and stay searchable; the model just stops being sent
them. Different from **Compaction** of pending actions.

### Memory line

One thing the assistant remembers about the person, shown on "What your assistant remembers":
**personal**; a **shortcut** ("the pipeline" means …); the **writing style** section;
**conditional**, with a view-style filter, used only on matching records; or **team**, shared and
governed by a workspace setting (open, approval, restricted). A **pending** line was saved since the
last thread compaction and sits at the end of the context until it is folded in. A **proposed** line
waits to be read back and confirmed, or for a team line's approval. Written inline, checked by Jev,
never a fact about a customer: those go on the record as a proposed note (ADR 0342).
_Avoid_: note (that is on a record), fact

### Agent

Longer work the assistant hands off so the chat can carry on: a **job** in code, run a slice at
a time by the worker process, with a brief, records by id, the memory read at start and a **grant**. **Awaited**:
the reply waits for it, with no card, until a time limit. **Background**: a progress card, results
later. It stages what needs review and never asks; a person can stop it, not chat with it (ADR
0344).
_Avoid_: job or subagent in the UI, task (that is a CRM task), worker

### Grant

What one agent may do: operations, a target set, count caps and an expiry, never more than its
starter may do. Inside it an agent fills empty fields and adds notes and tasks without review;
changing a value is **staged** in the job's change set; anything else comes back as its own card.
_Avoid_: permission (a role's), scope (an MCP token's)

### Agent profile

A named kind of agent (researcher, drafter, importer, analyst, or a pack's): instructions, a
default grant, a budget and a model role.

### Second step

What a high-risk approval takes: the two-step button, or the exact phrase typed or said. Enforced
by the server. High risk is a destructive action, or an email to more than
`approvals.phraseThreshold.email` recipients (ADR 0345).

### Routine

A personal automation (`owner_user_id`, scope `personal`) that messages the person's thread: a
trigger, plain and Jev gates, and the step "message me in my chat". "My routines" in settings;
in chat the assistant offers the outcome and never says "routine" (ADR 0343). The
person turns it on from a **read-back** card with a **backtest** over the last 30 days. A delivered
message has an info dot with a **why panel**: what they asked, when, the trigger and the checks.
_Avoid_: reminder, alert, task

### Agent (UI) / job (code)

Longer work the assistant hands off: a job's row and its slices on the client's queue (keyed by
the job's id), awaited or in the background, with a brief, the records, read-only memory and a **grant**. It stages changes for
review and never chats. "Agents" in the UI; `job` in code and storage (ADR 0344). A CRM **Task** is
a to-do on a record, and a **job change** is a person's new employer: both unrelated.
_Avoid_: task, subagent (in UI copy), worker

### Agent profile

A named kind of agent (researcher, drafter, importer, analyst, or one from a pack): instructions,
a default grant, a budget and a model role, never a model.
_Avoid_: job profile, persona

### Grant

What one agent may do: operations, a target set (ids or a filter), count caps and an expiry. Never
wider than its starter (a user, routine or a pack's extension), and checked by Jev against the brief (ADR 0344).
Different from a **Support grant**.
_Avoid_: permission (that is a role's), scope

### A2UI producer

A saved Code Mode script, shipped in a pack, that queries the CRM and returns an A2UI card
from the versioned catalogue with no model call, run on a stable loader id (ADR 0346). It reads as
the viewer and can change nothing. An A2UI card is a rich message from that catalogue, stored with
a text fallback. A button on a card the model or a producer wrote runs as the assistant, so the
approval policy applies.
_Avoid_: widget (that is on a dashboard), template

### Connected assistant

A colleague's assistant, in the same workspace, that yours may exchange messages with under a
**contract**: numbered rules in plain English tagged Automatic, Asks you or Never, agreed by both
people. Every message is checked by Jev and logged (ADR 0348).
_Avoid_: agent-to-agent (in UI copy), connection (that is a gatekeeper account)

### Model role

A named AI job (`build`, `assistant.core`, `assistant.subagent`, `summarise`, `extract`, `classify`,
`embed`, `vision`, `review`, `transcribe`, `speak`, `dictation.cleanup`; ADR 0351) mapped to a
provider + model in the model registry. Code asks for a role, never a model.

### Model role registry

The core table (`packages/core/src/ai/roles.ts`) that resolves each model role to
`{ provider, model, params, fallback }` through three layers: shipped defaults (every text role on
Amazon Bedrock, the speech roles on AssemblyAI), deploy config (`AI_MODEL_ROLES`) and admin overrides (Settings → Platform → AI, stored in
`core_settings`, settings only). Each role declares the capabilities it needs (tool use, JSON
output, context size, vision, embeddings); the registry rejects a model that lacks one. "JSON
output" is met by JSON mode (`json_object`) or a JSON schema; no role sends a schema yet
(ADR 0192). Calls run through the AI SDK: Bedrock with the box's role, through a model's
**inference profile** (Australian first, else Sydney on demand, else the US profile), other
providers at their own URL (ADR 0150, stage 71). Provider keys are the operator's secrets, never
the database and never set from Settings (ADR 0151).
_Avoid_: model config, LLM settings

### Inference profile

How a Bedrock model is called: the Australian profile (`au.` ids, kept in Australia), the model
on demand in Sydney, or the US profile (`us.` ids, us-east-1). A catalogue entry names the ones its
model has and `bedrockRoute` picks in that order; Settings → AI shows each role's (stage 71).
_Avoid_: region (a profile may span several)

### Judge

The seam that asks typed questions about one piece of evidence (`state`) and gets answers with
probabilities, or "unavailable" with a reason: Choice (one label from a closed set), Noul (the
probability one condition holds) and Score (an ordered scale). Code holds every threshold and
decides what follows; an answer is a judgement, never permission, and each **placement** fails open
or closed by rule. Lives in `packages/core/src/judge/` and reaches operations as `ctx.judge`;
its provider is **Jev**. With no Jev key it is off, makes no network call, and nothing changes
(ADR 0230).
_Avoid_: reviewer (that is the adjudicator's), classifier, the `review` role

### Review

(stage 54; ADRs 0810, 1720)

A Person's rating and words about the business (`reviews.review`), theirs to write and nobody
else's to change. Its state is their consent: not to be shown, may be shown, or withdrawn. It is
shown only when it may be shown and a person published it, as written.
_Avoid_: testimonial (there is one record only), rating (a Forms answer kind)

### Review ask

An invitation to one Person to review (`reviews.ask`), with the moment it was made for. One live
per Person; a child is never asked.

### Private feedback

What an unhappy reviewer told the business privately: a restricted field of the review (ADR 0811),
read only by a person holding `reviews:feedback`, every read recorded.
_Avoid_: feedback (alone: Forms' submission kind)

### Reviewer

Who gives the policy adjudicator its verdict, behind the `PolicyReviewer` seam: the LLM reviewer
(model role `review`, through the `Reviewer` interface in `adjudicator/reviewers.ts`) or the Jev
reviewer, which asks the judge which rule stops the change and which allows it
(`judge/questions/adjudicator-policy.ts`). Unset, it is Jev whenever the judge has a key; when
Jev cannot answer, a person decides, never the LLM (ADR 0232, ADR 0233).
_Avoid_: judge (that is the Jev seam)

### Jev

TypeSafe AI's decision model, the judge's provider, pinned to one version in code
(`JEV_MODEL`). It never writes text or acts. Called directly with the operator's secret
`TYPESAFE_API_KEY` (ADR 0234; set from Settings no longer, stage 71). See
`docs/jev.md`.

### Placement

A named place in the code that asks the judge (`authoring.intent`, `adjudicator.policy`,
`summary.statements`, `outbound.message`, `sync.jobChange`, `widget.shape`, `eval.*`), with its own
questions, thresholds, timeout and fail mode (open: carry on and say it was not checked; closed:
the safe outcome, such as escalating). Code asks for a placement, never a model. A placement that
sends record content is off by default; a deployment turns it on with the `JUDGE_PLACEMENTS` var,
and admins switch placements in Settings → Platform → AI's Judge section (`judge.update`, human admins only;
ADR 0232), which also shows each placement's **judge spend**: calls and input tokens counted in
`core_judge_usage` by a statement in the batch the placement already writes (ADR 0234).
_Avoid_: check (too general), hook

### Labelled set

Hand-written cases for one judge question, each with the side of the threshold it should fall,
from which the threshold is set by `pnpm eval:calibrate` (three live runs per case, judged by the
median; `evals/judge/sets/`). A question cannot ship without a calibration record for its current
wording (`calibration.json`, ADR 0231), and CI replays the committed recordings.
_Avoid_: test set, golden set

### Model role preset

A named, ready deploy-config layer (`ROLE_PRESETS` in `roles.ts`) that one deployment chooses
with `create-composable-os --model-roles <name>`. It
becomes that deployment's `AI_MODEL_ROLES` and never changes the shipped defaults. The first is
`deepseek-flash`: every role but `embed` on DeepSeek V4.1 Flash with Bedrock fallbacks
(ADR 0192). A host of many clients chooses one for every client with
`cos fleet install --model-roles`.
_Avoid_: profile, model pack

### AI summary

Text written by the `summarise` role about a record, a meeting (meeting prep), a long activity
(one-liner) or a change set, cached in `core_ai_summary` by a hash of its inputs and the model:
it is stale as soon as anything it was built from changes. Always labelled "AI-generated" and only
generated on request (ADR 0153).

### Semantic search

Search by meaning: records' text embedded by the `embed` role into `core_vectors` (pgvector, in
the client's own schema, stage 71), re-embedded only
when the text's hash changes, merged with full-text results by rank (hybrid search). Powers Cmd-K's
"Related by meaning", Similar records and the assistant's retrieval (ADR 0154, ADR 0155).
_Avoid_: vector search (for the feature; `core_vectors` is the store)

### View spec

The JSON a view is made of, rendered by our components: a discriminated union of `table`, `board`,
`calendar`, `gallery` and `dashboard` (filters and widgets with read-only SQL over `rec_*` views
and a chart mapping). See ADR 0056 and ADR 0057.

### Release bundle

One versioned, reproducible `composable-os-crm-<version>.tar.gz` (for the CRM) holding every
Worker's modules, cos-app's static assets, the core migrations and the **release manifest**
(generated from the `wrangler.jsonc` files, with placeholders such as `$ACCOUNT_ID` and
`$D1_ID(crm)` for account-specific values). Published as a GitHub Release asset with SHA256SUMS
and a build attestation; `create-composable-os` installs it and the **self-updater** upgrades to it. See ADR 0053 and ADR 0160.
_Avoid_: build, artifact (for the bundle as a whole), package

### Channel

Which releases a deployment is offered: **stable** (`X.Y.Z` only) or **beta** (also `X.Y.Z-beta.N`).
Set in Settings → Platform → Updates. See ADR 0161.

### Location

(stage 64)

One place the business works from, inside the one organisation (ADR 0910): a gym's second studio,
in trades a branch or depot. A base record (`location`, `core_location`) with a name, a short name
for a badge, an address, its own time zone, whether the public is shown it, an optional drop-in
price, and `open` or `closed` (a person closes one; the last open one never). Never a tenant. The
public reads a public open location's name, short name, address and zone (ADR 0916), and its page:
phone, map link, photo, how to get there and what it has (ADR 2286).
_Avoid_: site (a site is a client app), branch (except in trades), the location hint

### Home location

(stage 168, ADR 2282)

The location a person belongs to: what a home-only plan works at, and whose prices they pay. Kept
by the host; without one it is the main location. A member calls it "Your location". It never moves
by itself. Not the location a phone is looking at, which only the phone keeps.
_Avoid_: home gym, home club, preferred location

### Where it works

(stage 168, ADR 2281)

Where a plan, a pass or a membership can be used: every location, its person's home location, or
the ones chosen (`worksAt`). Somewhere else reads "Not in your plan".
_Avoid_: covers, access level, coverage

### Different at a location

(stage 168, ADR 2280)

A setting or a field with a value of its own at one location, in place of the usual one
(`byLocation`, `core_location_value`). Without one, the location follows the usual value.
_Avoid_: override, location settings

### Opening hours

(stage 145, ADR 2050)

When a location is open: the weekly times people may be there. **Staffed hours** are the weekly
times someone is on. Both are kept for each location and answered by the host
(`openingHours.now`), with when each next changes. Not set says nothing; an empty list is never.
_Avoid_: open hours (when one member of staff takes appointments), usual hours (Rostering's word),
business hours

### Special day

(stage 145, ADRs 2050 and 2053)

A date on which a location's opening hours or staffed hours differ: other hours, closed, or the
usual ones. The next 12 months' public holidays are listed as special days on the usual hours. One
that stops the day's classes is the same thing as a **closure** on the timetable: making either
shows in both.
_Avoid_: exception (a person's day in Rostering), holiday (say public holiday)

### Area

(stage 99, planned)

A part of a location where things happen or stand: a gym's floor or studio room, a depot's yard. A
base record (`area`) inside one location, with a name and a capacity that is only a guide. Bookings'
classes and appointments are in an area, and an equipment item stands in one. Picking an area never
fills a class's capacity (ADR 1330).
_Avoid_: room (Bookings' word before stage 99), place (a menu section), zone (a time zone)

### Main location

The first location, made by migration 1390 from the organisation's name and zone. Its zone is the
organisation's (pay periods and the books) and changes only with it, in Settings → Your business → General. The
reconciler fills it into records that existed before their object became located.

### Located

An object whose records are each at one location, by a declaration (`located`, ADR 0911): a
required relation to one location (a room, a class), or `relation.field` reaching one (a booking's
`class.location`). With one open location the host fills it; a located record's empty zone is its
location's; a closed location takes no new located record. A pack never filters by location in
its own code. **Agree**: two paths of a record that must name the same location (a class's and its
room's), refused in the database for every writer (`location_mismatch`); a room's location changes
only together with every record that uses it (`location.relocate`).

### Location hint

Where a new install asks Cloudflare to create its R2 buckets (`oc` is Oceania),
chosen at the first install (`--location`, or `location` in a client's `product.ts`) and kept in
the deployment state. A preference Cloudflare follows best effort, sent only on create: never a
guarantee of where data is kept, and an existing install is never moved. Not a **jurisdiction**
(Cloudflare's hard limit, `eu`, `us` or `fedramp`), which is not offered. See ADR 0580.
_Avoid_: region, data residency (for the hint)

### Preflight

The check before an update, computed from the installed and target manifests and the database: runtime
extensions against the new extension contract, pending core migrations, gatekeeper changes and new
secrets or inputs. A **blocker** refuses the update and says what to do. See ADR 0164.

### Self-updater

Settings → Platform → Updates: a deployment updating itself from GitHub Releases with an optional scoped API
token (`COS_UPDATE_TOKEN`). It runs the same procedure as `cos upgrade`: once an admin confirms a backup of the database
was taken with its provider, pause automations, migrate (every pending migration in one
transaction), switch all Workers together, smoke-check, resume; **rollback** redeploys the previous
bundle, and the database is restored from that backup first when the update migrated it. See ADR 0054 and ADR 0164.

### Setup wizard

The first-run steps an admin sees after install (`/setup`): account, organisation, AI, approval policy,
connect or import, sample data. Skippable and resumable. **Sample data** is removed in one click. See
ADR 0167.

### Setup screen

A product's one screen in place of the setup wizard's steps (`setupScreen` in its `product.ts`; the
Gym's "Your gym"): the business's name, time zone, country and currency, which are the
organisation's general settings and nothing else. The time zone is required. See ADR 0167, amended
2026-12-22.
_Avoid_: wizard (the six steps), onboarding

### Get started

The short list Today shows an admin after a first setup on a setup screen: what a new business
usually does next ("Add a class"), each line opening where that is done. Nothing on it is
required, and Dismiss takes it off for good. The product lists the items; the host leaves out one
whose pack is not installed.
_Avoid_: checklist (a Daily checks or Rostering checklist), to-do, tasks

### Demo data

A business's worth of fictional records (the demo gym: members, a timetable with weeks of
attendance, programs, a shop, a roster, and, with no payments connected, memberships and orders
paid through a pretend payment provider the demo connects), loaded on a staging client or in local development from
Settings → Your business → General, as the admin who pressed Load, through the host's own
operations (`demo.step`, a part at a time), and removed by Clear (`demo.clear`), exactly what it
made. One dataset per **product**, keyed by its id, in the product's own folder
(`products/<id>/demo/`, written in `packages/demo-data`'s framework) and listed in the build's
**catalogue**: a client is offered
its product's only, and it runs on top of the product's setup, naming the set-up records setup
made (`{ $setup: key }`) rather than making its own (stage 91). A product with none fails the
product check unless it is on `DEMO_PENDING` (the CRM). Never on a live client.
_Avoid_: sample data (the setup wizard's six CRM records), seed data (the database seed for tests)

### Carried clock

A past instant an invocation runs at, and every call and tool run under it (ADR 1060): how demo
data's history happens on its days through the packs' own tools. Set by the demo job only, on a
host known not to be live; every audit row under it keeps the real time beside it.

### Stage

One unit of the build roadmap: an agreed spec in `docs/stages/` and a separate build session. A
feature's spec is written from its **PRD** and its agreed screens (ADR 2910).

### PRD

What people need to do in one feature or part of the application, and the words for it, in plain
business language, agreed with the owner before a screen is drawn (ADR 2910). It is private until the
owner says otherwise (`docs/prds/README.md`). It says
what and why; a **Stage**'s spec says how.
_Avoid_: requirements document, spec (a stage's)

### Epic

The GitHub issue for one feature or part of the application, from its PRD to its last retro. It
has eight lines ticked in order, one label says which stage it is at, and each piece of work is a
sub-issue (ADR 1950).

### Retro

The short look back that closes the PRD, the screens and the deployed back end of a feature. Its
result is a changed skill, rule or check, never a document (ADR 2910).

### Review

(of a build)

A finished pull request read by models that did not build it, looking for corners cut and promises
missed. Each **finding** is answered: fixed, wrong, or left to an issue (ADR 2910).
_Avoid_: retro (that changes the process)

### Hosted deployment

A deployment we run for a customer, with **Platform AI**. Stage 10's control plane, which
was to make one in a Workers for Platforms dispatch namespace (ADR 0210), was deleted by stage 92
step 8; a client is hosted on a fleet (**Client**).

### Client

(stage 66, spec agreed; ADRs 0610, 0611)

One business on a host that serves many: an id, hostnames, settings, secrets and a database of
its own. Nothing in its data holds its id. Its **tier** is **standard** (settings only, behind a
shared web app), **bespoke** (its own repository, web app and extensions, on the shared host) or
**own account** (a deployment of its own in its Cloudflare account).
_Avoid_: tenant, multi-tenant (in prose and UI copy)

### Client's database

(stage 67; ADR 1101)

A schema of its own in the fleet's Postgres database, `c_<client id>` (hyphens as underscores),
made from the baseline when the client is added. The host reaches the database through one pool
per process (still bound as `HYPERDRIVE`) and gives each client's environment a handle for its
schema alone
(`clientDatabase`, `@composable-os/db/postgres-fleet`): every unit of work sets the schema path
itself, and every write holds the client's lock. No table holds a client's id. A deployment with
one client has one schema, `host`. The handle (`CrmDb`) is the same for both.
_Avoid_: tenant database, ClientDb (stage 66's Durable Object, replaced by ADR 1101)

### Client export

(stage 66 step 2, ADR 0614; on Postgres since stage 67)

A client's schema written out in parts (`@composable-os/db/postgres-transfer`), each a table's rows
as Postgres wrote them, with the schema version, every migration recorded and the extension tables'
definitions, and imported only as a new client with no schema. The client is held still (served
nowhere) while it is exported. An import makes the schema from this code's baseline and the
recorded migrations, loads every part in a transaction of its own, then checks every foreign key
and every table's count, keeping nothing of the last part on any difference. What a move between hosts and the leaving promise rest
on. `cos client export` writes it beside the client's files and its extension workspace (each of
its own extensions' git repository; stage 87 step 11).
_Avoid_: dump, backup

### Registry

(stage 66; ADR 0613)

The host's own record of its clients: their hostnames, per-client settings and secrets. Only
the operator writes it; no operation, extension or assistant reaches it. The schema `registry` in
the fleet's Postgres database (`packages/db/postgres/registry.sql`), beside the clients' schemas,
read by `@composable-os/db/registry`: clients, their
verified hostnames (looked up exactly, never derived; one marked as each surface's address), their
settings by env name, their given secrets sealed under the host's key, and a version stamp every
write moves. Built in steps 3 and 6; written by the operator's commands since step 7 (ADR 0618,
`@composable-os/db/registry-writes`), which also record their own progress there
(`registry_operations`) so a re-run carries on. A client's environment never changes.

### Operator's Worker

(stage 66 step 7; ADR 0618; deleted in stage 70 step 4)

`cos-operator`: on the Cloudflare fleet, the one Worker that reached every client's schema and the
registry's for writing, through which `cos` added, updated, exported, imported and removed
clients. On AWS the **operator process** does this.

### Fleet deployment

, **fleet** (stage 66 step 7; ADR 0618; on AWS since stage 70)

A deployment of the host for many clients. Live and staging are two fleets, side by side on one
**box**, each with its own processes, Postgres, buckets, sandbox functions, roles and secrets
(SecureString parameters under `/<name>/secret/`, made once by `cos fleet install`). It is
installed as the **hosted product** (`--host composable`) and run with `cos fleet
install|upgrade|rollback|status|check` and `cos client`, each through SSM on the box. Its name
prefix is the host's id and the environment (`composable-staging`).
_Avoid_: tenant (stage 10's hosted CRM), cluster

### Fleet backups

(stage 70 step 9)

A fleet's Postgres write-ahead log archived by wal-g to its backup bucket within a minute, a base
backup nightly (both kept 14 days) and a nightly `pg_dump` (30 days), all in Sydney. A **restore**
rewinds the whole fleet's database to a named second, by the private repository's runbook, and is
the owner's decision: about 2¼ minutes onto a fresh box, 16 seconds on the box.
_Avoid_: export (that is one client's, **Client export**), snapshot

### Deployment contract

(stage 70; ADR 1310 decision 5)

What a fleet's AWS infrastructure must give `cos`, written by the private repository's OpenTofu
module as the SSM parameter `/<name>/deployment` (`<name>` the fleet's name prefix,
`composable-staging`): the box, its ports, the buckets, the sandbox and checks functions, the
distribution, the secrets' path, the image's repository and the log group. It has a number; a
release names the lowest it runs on and `cos` refuses a lower one, naming the change to make
(`docs/deploying-to-aws.md`, `deployment-contract.schema.json`).
_Avoid_: infra config, outputs (the module's own word for what it writes)

### Derived secret

(stage 66; ADR 0616)

A secret the host signs or encrypts with for itself, made for one client from the host's root key
(`COS_ROOT_KEY`) with HKDF, for one purpose and the client's secret generation, and stored
nowhere: the staff, customer and desk secrets, the support cookie's key and the client-address key
of a client on a host that serves many. A deployment imported as a client keeps its own instead
(stored sealed); a client that leaves takes its own. A single-client deployment keeps them as
Worker secrets.

### Given secret

(stage 66; ADR 0616)

A secret a client supplies that the host cannot derive (its own sign-in provider, Turnstile, judge
and AI keys), sealed in the registry to the host's public key (HPKE), so only the private key in
the host's environment (`COS_SECRETS_PRIVATE_KEY`) opens it; written only by the operator's
command, which can overwrite but never read, and opened only into that client's environment.

### Callback address

(stage 66; ADR 0616)

The one hostname of a host that serves many clients where every gatekeeper's OAuth redirects and
webhooks arrive (`COS_CALLBACK_HOSTNAME`), no client's. What a callback carries is checked by the
gatekeeper against what that client's connection stored, so it can only reach that connection.
Which client's gatekeeper is asked is named by the callback's state, with a MAC under that client's
own secret (`CALLBACK_STATE_SECRET`, ADR 1600); the name routes and authorises nothing.

### Fleet's domain

(stage 66; ADRs 0618, 0619)

The domain a fleet deployment's own hostnames are under (`composableos.app` for live): each
client's staff hostname (`<id>-admin.<domain>`, unless it has one on its own domain or its
product's), its desk hostname (`<id>-desk.<domain>`), its preview hostname (`<id>-preview.<domain>`) and the callback
address. Only our code is served under its registrable domain: it is not on the Public Suffix
List, so a client's web code never is (the owner's rule of 2026-11-27). One wildcard DNS record
(DNS only, on Cloudflare) and one wildcard certificate on the fleet's CloudFront distribution
serve them all, so nothing is attached per client.

### Product's domain

(stage 133; ADR 1820)

A domain we hold for one product (`gymproduct.example`), shared by that product's clients: each at
`<id>.<domain>`, with its TV at `<id>-desk.<domain>`, and nothing else there. Recorded in the
registry by `cos fleet product-domain set`; a product has one current domain, and keeps older ones
until its clients have moved off them. Every rule of the fleet's domain holds under it. A request
there is still matched to its client by the whole hostname, never by the id read out of it.
_Avoid_: tenant domain, shared domain

### Client's own domain

(stage 66 step 8; ADR 0619; on AWS, stage 70 step 7)

A client's web hostname, on a domain whose DNS the client holds (`www.gym-a.example`): a
**tenant** of the fleet's multi-tenant CloudFront distribution, with a certificate CloudFront
issues for that one name. `cos client hostname add` records it unverified and prints the client's
two records: a CNAME to the connection group's routing endpoint and a `_cos-client` TXT naming the
client. CloudFront makes the tenant only once the CNAME points at it, so `verify` makes it then,
puts the issued certificate on it, and marks the hostname verified once the TXT names the client.
The web process serves it with the front rules. A subdomain, never a bare domain. One client's
alone, and never under the fleet's registrable domain. Since stage 67 step 13 a client's staff and
desk hostnames may be on its own domain too (`admin.gym-a.example`, `desk.gym-a.example`), the
same way; the staff one is then the client's staff address. On the Cloudflare fleet it was a
Cloudflare for SaaS custom hostname served by cos-front.
_Avoid_: vanity domain, custom domain (that is a Workers Custom Domain)

### Front rules

(stage 66 step 8; ADR 0619)

How the web process answers a request for a client's own domain (`frontFetch`): the hostname
looked up exactly in the registry, every header that could name a client removed, and the request
handed to that client's **web target** with the client fixed by the registry, never by the
request. Its one target today is a holding page; stage 75 step 5 adds the client's published
version. Before stage 68 this was **cos-front**, a Worker of the fleet; it and `apps/front` are
deleted.
_Avoid_: cos-front (for the web process's rules)

### Same-origin write

(stage 66 step 8; ADR 0619)

On a host of many clients, every state-changing request is refused unless it comes from the exact
origin it is sent to (by `Origin`, or `Sec-Fetch-Site` when that is withheld), so a page on a
sibling client's hostname can change nothing; token calls, customer-facing calls from the client's
own web address or allowed origins, and gatekeeper callbacks are the exceptions. With only
`__Host-` cookies read, this is what stands in for a Public Suffix listing.

### Sender domain

(stage 66; ADR 0616)

A domain a client of a host that serves many clients sends its email from, held in the registry
for that client alone (none under or over another client's), and used only once the operator has
verified it: onboarded to Email Sending in the deployment's account (on AWS, an SES identity in
Sydney), and the client's. The email-send gatekeeper refuses a sender on any other domain. Verifying one gives the client its
built-in mail, `no-reply@` that domain (ADR 0991).
_Avoid_: allowed sender domains (that is a single-client deployment's list)

### First admin

(stage 66 step 9; ADR 0618, "The first client's day one")

The person who makes a deployment's first account, and so is its admin. On a single-client
deployment, whoever signs up first. On a host of many clients only the address the operator named
(`cos client add --admin`, `cos client first-admin`), with the **setup link**: a token the owner
makes on his own machine (`cos client first-admin-token`), in the link's fragment, only its SHA-256
given to the operator's command and kept in the registry's `COS_FIRST_ADMIN`; by password, before
it expires; with none named, nobody.
_Avoid_: owner (a person on a record), first user (an installed pack's principal is a user too)

### Client setting

(stage 66; ADRs 0613, 0618)

A deploy-time setting held in the registry for one client by its env name (`CLIENT_SETTINGS`): set
at `cos client add`, and on a running client only the few `cos client setting` changes, each
checked (additions only ever wider). The client's **name** (`COS_CLIENT_NAME`, which was
`COS_PRODUCT_LABEL`) is one: the name its screens and mail give the product. Its packs are not one:
the client's environment derives `COS_PACKS` from `COS_PRODUCT` and `COS_ADDITIONS`. An addition
is a pack, or a switchable part of one of its packs as `<pack>:<part>` (stage 91 step 4).

### Client's environment

(stage 66; ADR 0613)

What an entry of a host that serves many clients hands everything below it: an object shaped
like the Worker's `env` for one client, with `DB` that client's database, its settings from the
registry, its derived and given secrets, its addresses from its verified hostnames, the operator's
shared values, and each shared binding through a wrapper that reaches only that client's part.
What has no wrapper or value yet, the host's own names and keys, and anything unlisted are left
out (`ENV_NAMES`). It is frozen, and handed out only for a client that is
served: active, of the deployment's environment (`COS_HOST_ENVIRONMENT`), its schema not behind;
otherwise the answer is a refusal with its reason and no environment. On a single-client
deployment it is the real `env` itself. `@composable-os/db/client-environment`. Every entry of
the app and the runner decides the client first and runs on its environment (step 4, ADR 0615):
the hostname, a message's **client stamp**, a Workflow's id and params, a Durable Object's name,
a minted entrypoint's props, or `callAs` from the app to the runner; code below an entry that is
handed no `env` reads it with `requestEnv()`.
_Avoid_: tenant context

### Client scope

(stage 66; ADR 0617)

Which client the code of a host that serves many clients runs for: the database that client's
requests reach and its stamp (`<environment>:<client>`), held by an AsyncLocalStorage, set by each entry once it has decided the
client (and by `invoke` where none did). What core keeps between requests is kept per scope
(`clientState`), and code outside every scope is refused. A single-client deployment has none:
its module-level values are as they always were.
_Avoid_: tenant context

### Client stamp

(stage 66; ADR 0615)

What a wrapper of a many-client host puts beside what one client sends into a shared binding, so
the other side acts as that client: `{ cosClient, body }` on a queue message, `{ cosClient,
params }` and the id `<client>_<id>` on a Workflow instance, the name `<client>:<proof>:<name>`
of a Durable Object (the proof the host's, of the client, its secret generation and the name). The
sender cannot choose it, and the consumer refuses what has none.
_Avoid_: tenant tag

### Fan-out

(stage 66; ADR 0615; deleted in stage 68)

How a many-client host on Workers ran a cron: one message per client served on the Worker's own
fan-out queue (`CLIENT_FANOUT`). On the Node host the `worker`'s minute tick visits each client
served itself.

### Parking

(stage 66; ADR 0615; deleted in stage 68)

What a many-client host on Workers did with a queue message for a client it did not serve for a
while: it waited on a parking queue (`CLIENT_PARKING`), counted by a ledger per client. On the Node
host that client's **jobs** wait in its own schema and run once it is served again.

### Plan

Free, Team, Business or Enterprise (ADR 0211). Said alone, "plan" means this hosted plan; what a
company's customers subscribe to is a **subscription plan** (or, in the Memberships pack, a
membership plan). Its limits reach a hosted deployment as
**entitlements**: one `core_entitlements` row the deployment enforces
(users, records, **Platform AI**: models we pay for, as opposed to the operator's keys or MCP).
A self-hosted deployment has no entitlements and no limits.

### Platform AI

The AI a hosted deployment's plan pays for (ADR 0213 and its amendment): since stage 71, the
Amazon Bedrock calls the fleet makes for a client, counted in its `core_ai_usage` (`billed`) and
gated by its `platformAi` entitlement. A provider the operator keyed is never blocked by it. The
shared Cloudflare gateway it once ran through is gone.
_Avoid_: built-in AI, credits

### Paused / suspended

Hosted lifecycle states. *Paused*: an idle Free deployment whose crons are stopped; the next visit
wakes it. *Suspended*: traffic stopped for billing or pending deletion; data kept.

### Support grant

Time-limited access for our staff to a hosted deployment, requested in the admin console and
approved by the customer's admin in Settings → People and access → Support access (ADR 0212). It acts through a
dedicated **support user**, never as the customer.
_Avoid_: impersonation

### Rollout

A new release reaching hosted deployments in **waves**: the **canary** cohort, 10%, then all
(ADR 0215).

## Products, customers and client apps (stages 20 to 28)

These terms come from the platform's design (ADRs 0400 to 0405). Most name things stages 21 to 28
build; the entries say which.

### Primitive

Something products are composed from, provided by the platform: an object with fields, a
behaviour, an automation, a view, a dashboard, a gatekeeper capability, or a base record type.

### Behaviour

A declarative rule set an object opts into in its manifest, enforced by the host in the same batch
as the write, for every actor (ADR 0404): `stages` (the **stage behaviour**) and `states` (the
**state machine**), which exist and share the **transition engine**; `capacity` (places, holds
and claims, ADRs 0430 to 0433) and `sellable` (prices, sale rules and what a paid line grants,
ADR 0435), which exist; `publishable` (a working copy and published versions, ADR 0446), whose
half without a public exists; `recurring` (a series that makes dated records, weekly or every N weeks, months or years, ADRs 0500 and 0860), capacity **claimants**
(ADR 0501, with waitlists, ADR 0520) and declared uniqueness (ADR 0502), which exist since stage
31; `allowance` (ADR 0493), which exists since stage 32b; `staffed` (a shift and its time claim,
ADR 0621), which exists since stage 45; `circle` (records people make for each other, ADR 2090),
which exists since stage 149; `counted` and `tally` (what a person did, and what it counts towards,
ADR 2440), which exist since stage 184.
_Avoid_: hook, trigger (a trigger starts an automation), plugin

### Circle

(stage 149, ADR 2090)

One extension's records that customers make for each other to read: posts, the comments and likes
on them, and the groups, reports, blocks and pauses that decide who reads what. A person **takes
part** in one when they hold a live plan or pass (where the business asks for it) and are not a
child. Community is a circle. A post may be **pinned** (kept on top until a day) or **waiting**
(written for later, and nobody's until then). A group in one may have a **group chat**
(stage 159, ADR 2190): its messages have the readers of a post in that group. A child is never in a
group: their parent is, for them (ADR 2191).
_Avoid_: feed (the screen that lists one), forum, audience (who may call an operation)

### Shown

(stage 156, ADR 2160)

A person is shown to others by their picture and short name ("Priya N"), only where they said yes:
on class lists, on challenge boards, in shout-outs. **Who's going** is the people on a class who said
yes, never everyone booked. Nobody under 18 is shown.
_Avoid_: public, attendees, roster (staff's list of everyone booked)

### Challenge

(stage 184, ADR 2440)

Something a business runs from a day to a day, with a target or as many as people can: 20 classes in
8 weeks. Someone who joins has an **entry**. Their **count** is worked out by the host each time from
what other packs say they did, and kept nowhere. The **board** is the people in it who said yes, in
places or in **bands** ("20 or more").
_Avoid_: leaderboard, competition, streak, points

### Pack

A shipped extension plus its headless client hooks, versioned and released by the platform, turned
on per product: Deals, Leads, Ticketing, Content (stage 24, ADR 0401). One folder, `packs/<id>/`:
the extension (`index.ts` and its files), `client/` (headless hooks) and `blocks/` (screens). A
release carries every pack; a product lists the packs its deployments install (`packs` in its
`product.ts`, `COS_PACKS` on the host), and a deployment has none of a pack it does not install
(ADR 0420 as amended).
_Avoid_: module, plugin (plugins were withdrawn, ADR 0347), app

### Term

and **glossary** (stage 78 step 10, ADR 1400)

A **term** is a word that depends on the kind of business, named once by the platform with a
neutral word: `business`, `customer`, `staffmember`, `class`, `session`, `pass` (`TERMS`,
`@composable-os/sdk/messages`). A general pack's label or message refers to it
(`{term:customer}`, `{term:customers}`, `{Term:customer}` with a capital) and never spells the
word out. A product's **glossary** (`Product.glossary`) gives its own words for the terms it says
differently, for one and for other: the Gym says "member", "coach" and "gym". The host fills a
reference when it reads a label for the product the request runs under (`currentGlossary`); what
is stored keeps the reference, so nothing of the words is kept per client. What extension code writes
(a notice, an email, a seed's record) is filled as it is written. A page or an app is told the words
once (`setGlossary`), and the assistant is told them. `pnpm lint` refuses a trade's own word in a
shared module (`scripts/check-industry-words.mjs`). A product gives words and never a new
term. A business that needs other words has its own product (**bespoke**), with a glossary of its
own.
_Avoid_: label override, translation (another language is another message file), dictionary

### General pack

and **domain pack**

The two tiers of packs (stage 78, ADR 0980). A **general pack** is one a business of a different
kind would install unchanged (Bookings, Memberships, Rostering, Forms, Shop and most others); a
**domain pack** serves one kind of business (Programs, a gym's exercise bank and training). A domain
pack may require a general pack; a general pack never requires a domain pack. A gym is general
packs, plus Programs, plus the gym's words. There is no parent pack: behaviours and base records
are the layer packs share. Each manifest declares its tier (`tier: "general" | "domain"`, stage 78
step 4, ADR 1130): `pnpm lint` refuses a shipped pack without one, and `cos ext check` and the
install refuse a general pack that requires a domain pack or names a domain pack's object outside a
part that needs it. The release's `roles.json` carries each pack's tier. No pack is excepted.
_Avoid_: vertical pack, core pack (core is the host), parent pack

### Declared part

(stage 78 step 5, ADR 1130)

A named group in a pack's manifest (`parts`) of fields, permissions, roles' additions, tools,
views, record tabs, screens, sections, dashboards, automations or document variants that exist
only sometimes: when every pack it **needs** is installed and on (Courses' training-session lesson
beside Programs), or, if **switchable**, when the product turns it on (`Product.features`, stage
91 step 4) or the client adds it (`<pack>:<part>` in `COS_ADDITIONS`; never off); the host passes
the client's parts to the install, and a part the product retires (`retiredFeatures`) stays on
where it was on. The host stores the manifest with the parts that are on
merged in, so everything else sees only those; installing, disabling or enabling a needed pack
re-checks and reconciles the packs waiting for it. Off, a part is hidden and its data kept (its
fields are never dropped). Never a whole object. Widens an automation's `onlyWith` (ADR 0812),
which stays.
_Avoid_: optional pack, plugin, feature flag (for a part a pack declares)

### Staff member

(Bookings' object, stage 78 step 3)

Bookings' profile of who gives a class or an appointment: `bookings.staffmember` (a name, photo,
bio and optionally their staff account), named on a series, a class and an appointment by its
`staffMember` field, with the role key `staffmember` (ADR 1130; it was `bookings.coach` before the
first client). The gym's words still say "Coach". Not a **Practitioner** (an outside caller kind,
stage 43).

### Stock pack

and **stock place** (stage 78 steps 14 to 16, ADR 1130; stage 105 builds its first part)

A general pack, out of Shop, for stock that is kept and used, not only sold: **stock places**
(the warehouse, each van, a second site; a place names who holds it), parts, transfers, counts,
receipts, purchase orders and suppliers. It counts its own parts, and a variant Shop sells may be
**counted as** one of them (below). Neither requires the other. Built in
stage 105: places and their holders, parts and **stocktakes** (`packs/stockkeeping`). Its id is
`stockkeeping`, since `stock` is the namespace of the host's own permission (`stock:adjust`) and
no pack may take it; people read "Stock".
_Avoid_: stockroom (Shop's single place today, and the role), inventory (for the pack)

### Transfer

(Stock pack, ADR 1890)

Parts asked to go from one stock place to another. Asking moves nothing. Sending takes them off
the place they leave; receiving adds what arrived where they were going. Cancelled before it is
sent, nothing had moved; cancelled after, its parts are put back where they came from, on purpose.
A place with fewer than were asked for sends what it has, and **the rest** stays asked for as a
transfer of its own. Whoever holds a place sends what leaves it and receives what comes to it, on
the phone, and can undo either for ten minutes. Whoever holds a van asks the warehouse for parts
from the phone, whatever the warehouse holds, and cancels their own request until it is sent.

### Minimum

(Stock pack, ADR 1890)

The fewest of one part one stock place should hold. A place holding fewer is below minimum: stock
is moved in to it, and a warehouse's is ordered. A minimum never holds up a transfer.

### Stocktake

One count of one stock place (Stock pack, stage 105): being counted, then finished. Each part
counted is a **count**, which keeps what was counted and what the place held then (recorded).
Finishing sets the place's stock to what was counted, with what moved since each count; parts
nobody counted are left as recorded. A place has one stocktake not finished at a time. A finish
can be undone for ten minutes, by rows of its own in the ledger.

### Outbox

Writes a phone keeps until they reach the host (ADR 1388, `createOutbox` in the typed client): a
count entered with no signal is stored at once, shown as "Not sent yet" and sent when the host
can be reached, oldest first. Each kept write carries its own id, so one sent twice changes
nothing. The host still judges it when it arrives; one it refuses stays with the host's words
until the person dismisses it. _Avoid_: offline mode, sync.

### Block

A screen, or part of one, for a pack or the base layer, in a web skin or a native skin: a folder
with a `block.json` (its pack, skin, operations, files and the blocks it depends on). Shipped,
MIT, inside the release; copied into a client app with `cos add`, recorded in
`blocks.lock.json`, and the client's from then on (`cos diff` shows upstream changes). A block
holds no rules; the block lint refuses one that does (stage 24, ADRs 0401, 0424).
_Avoid_: component (too general), widget (a widget is a dashboard tile), template

### Docs site

The technical documentation at docs.composableos.dev, `apps/docs` (ADR 0930). Its **reference
pages** are generated from the code (packs' manifests, blocks, the core registry, behaviours,
gatekeepers, the `cos` help, products, this file) and never edited by hand; its **overviews**
(`packs/<id>/docs/overview.md`, a capability's `docs/overview.md`) and **guides**
(`docs/guides/`) are written beside the code. On the site a pack's pages and a **capability**'s (a
core piece any pack composes, documented as a unit: Agreements) are listed apart.
_Avoid_: module (for a pack), wiki

### Screen

A shipped pack's staff screen in the product's admin (stage 47, ADR 0660): one of its web blocks,
declared in its manifest (`screens`: a label, the block and export, the place it suggests, the
tools that gate it, and optionally the record whose page shows it as a tab),
built into the admin and shown to whoever could call every tool in its gate (`screens.mine`).
Runtime extensions declare none. A fixed-role account's admin shows its places (`places.mine`),
holding only the screens and core pages it may open and no record list; a record's link (a
notice's) opens the record screen it is listed on that object, if any (ADR 0708: a procedure's
reader, a class's list). A screen that reads another pack names it (`uses`), is given that pack's
hooks too, and is listed only where that pack is installed (ADR 1385: Jobs' Schedule reads the
roster). Not a **Paired screen** (the TV on a wall).
_Avoid_: page (an admin page is the host's own), view (a view is a saved spec), app screen (the
app's screens are native blocks, not declared screens)

### Place

What a person at a business goes to the menu to find, in the business's words (Today, Classes,
Members): an entry of the admin's menu, holding pack screens, lists and core pages as its tabs
(ADR 1000). A list of one kind of record is inside a place, never a menu entry. A pack does not
own a place: each screen and each object's list **suggests** one by a **place key** (`place:
{ key, order }`; a neutral camelCase word such as `bookings`, `people` or `team` that packs
share), and a pack's settings name the place they are about (`settingsPlace`). An object with no
place is reached by links and search only. A business's preset decides its places and maps the
keys to them; with no preset the menu has one place per suggested key, named by the key's words.
A product may **leave out** one of the host's own pages its kind of business does not have
(`menu.without`, ADR 1440: a gym has no Suggested contacts): it is in no place and search does
not offer it, and its operations and data are untouched.
The host decides each person's menu: the places their role sees, holding only what they may open
(`places.mine`).
_Avoid_: section, group, nav group (a pack names no section of its own), module, the "Extensions"
list

### Platform page

(ADR 1430)

One page of Settings → Platform, the machinery an admin reaches from Settings (Installed features,
Automations, AI, Storage, Updates and the rest): written once in `PLATFORM_PAGES` with its title,
description, address and icon. A product's menu names the ones its admins see, in order
(`menu.platform`; left out, all of them), and `places.mine` gives them to an admin. A page a
product leaves out is hidden from Settings and search; it still opens by its address and no
permission changes.
_Avoid_: platform card (in code and docs), admin page, system setting

### Preset

The menu of one kind of business, in code (ADR 1000, stage 79 step 3): its places in order, what
each holds, which role sees which, and the order and labels of a record page's tabs. Since stage 81
step 2 (ADR 1002) it is a **product**'s `menu` (`products/<id>/product.ts`, `@composable-os/products`):
named for a kind of business (`gym`, `crm`), never for a client, checked at build against every
pack the release carries, and picked per client by its product (`COS_PRODUCT`, step 3). A
pack a product drops is **retired** (`retired`, step 4): kept installed and updated for every
client that has it, given to none anew; `products/released.json` records every pack each product
has listed, so none leaves unmarked.
Nothing of it is stored per client, its words included (the owner, 2026-12-01). A business's
**own product**, made in the builder (stage 87, ADR 1090), is the one exception, and is its own,
not a preset's copy kept in step.
_Avoid_: template, theme, layout, menu configuration

### Builder

(stage 87, ADR 1090)

Where a business's admins change the design of their app, and the only place in the app that
does: the full-screen Build page, reached from a Build link the frame always draws for `extensions:manage` (unless the business's product turns Build off, ADR 1420), with a chat beside the real app running on
the draft. The chat (model role `build`, rows in the business's schema) is one per business, shared by its
admins, acting as the admin whose message it answers. It builds anything new (the business's own
extensions, records, screens, views, dashboards, packs, menu and words) and never edits what is
standard: a shipped pack, a block's code or a product in `products/`. Running the business (prices,
classes, settings, records, rules and automations) is not the builder's: the normal screens and the
Assistant do it.
_Avoid_: studio, editor (for the whole page), the assistant (a person's own thread, ADR 0340)

### Checks sandbox

(stage 87 step 4, ADR 1092; stage 69 step 8)

Where a business's own extension gets the checks a pack gets in a checkout: `cos ext test` (every
tool and automation named in a test, and the tests passing) and the screen lint. The fleet's checks
function, a Lambda function built for each release from the platform's checkout, with no route
out, one invocation per check run, which reads the files from the host's door and answers there.
The builder's extension changes and Publish run it.
_Avoid_: test runner, CI (for this)

### Draft

(of a build)

The one list of **changes** a business has not yet published: each an operation call, an extension
commit, a version of its own product or (later) a screen, in order, with a plain-words line, who
asked for it, and what it depends on. Every admin sees the same draft. **Undo** removes a change and
those that use it. **Publish** (`build.publish`, a person only) replays the list on live as the
person publishing, after the checks (`cos ext check`, `cos ext test`, the screen lint) pass; it is
the review ADR 0041's `alwaysReview` asks for. Each publish is a **published version**; **History**
goes back by publishing the reverses of the later changes. Sample rows and what a person does by
hand in the preview are never changes.
_Avoid_: working copy (an extension's files), change set (the approval queue's), proposal

### Preview copy

The second database a draft runs on: filled from the business's live data, refreshed on request,
thrown away at Publish or Discard. Reached only on the business's preview hostname with a preview
ticket, as Owner, a sample staff member or a sample customer. Nothing sends from it: every
gatekeeper call in a draft is refused and shown as "would have sent". The model's **sample rows**
(`build.sample`) exist only here.
_Avoid_: staging (an environment, ADR 0450), sandbox (the extension runtime's), preview link (a
record's, ADR 0443)

### Draft scope

The client's environment over its **preview copy** (ADR 1091): the copy is its database, and every
other store it reaches is the draft's own part (files and key-value under `draft/`, read through to
live's; its own search namespace; queues, Workflows and the runner stamped as the draft's). What
holds a client's work (the Assistant, agent jobs) is not in it, and every gatekeeper refuses and
records "would have sent". Chosen only by the address: a request on the client's **preview
hostname** (`<id>-preview.<domain>`), signed in by a **preview ticket** as its viewer.
_Avoid_: draft (the list of changes), sandbox, test mode (ADR 0133's simulation)

### Own product

A business's product of its own, made in the builder: a copy of the product it started from, taken
at its first change to the menu or the words, in the `Product` shape, checked by `checkProduct` and
kept as published versions in its own database. It follows nothing after. A business that only
adds stays on its product as a client with **additions**. A business invited by the operator starts
on `blank` (people and organisations only) and chooses CRM, Gym or Nothing before its first
publish.
_Avoid_: custom product, fork, template

### Tab key

The name of one tab of a record page, which is a question about the record (`bookings`,
`training`, `payments`; U26, ADR 1000; stage 79 step 9). Core's own sections, packs' record tabs
and record screens each name the key of the tab they are a section of; those naming the same key
are one tab, as packs naming the same role key add parts to one role (ADR 0990). The preset orders
and labels the keys; with none, a tab is labelled by its key's words (`RECORD_TAB_KEYS`) and
ordered by the object's own page layout where it declares one.
_Avoid_: tab id, tab name (the label is the preset's or the client's word)

### Page layout

What an object declares about its own record page (`recordPage`, ADR 1880): its tabs in order,
which of them the host's own sections go in, the field shown beside its name, and the screen its
link back opens.
_Avoid_: page template, custom page

### Header screen

A record screen in the page's header beside the record's name instead of in a tab (`record.at:
"header"`, ADR 1880): the next thing to do with the record, and nothing when there is none.
_Avoid_: action bar, toolbar

### Today part

A pack screen shown inside Today's page (ADR 1410): today's classes above the day's numbers,
today's checklists at the end. A screen suggests it (`onToday: { lead, order }` on its
declaration; never a record screen), as it suggests a place; a product's menu that mentions the
screen decides instead. The host adds the suggested screens a person may open to the tab holding
Today's page (`places.mine`), the leading ones first, and the app draws that tab's parts and names
no pack.
_Avoid_: Today screen (every screen opened today), widget, section (Today's own sections are the
numbers, tasks and what waits)

### Today item

One number on the owner's Today (stage 60, ADR 0870): a key, a label, a value for the business's
local day, a comparison, whether it needs attention, and what a tap opens. A **host item**
(`host.takings`, `host.approvals`) is computed by the host; a **pack item** is declared by a
shipped pack in its manifest (`todayItems`: read-only SQL over `rec_*` views returning one
`value`, a count or a percent, never money, gated by the pack's own tools as a screen is). Runtime
extensions declare none. `today.get` lists the items the caller may see for the business's local
day, each gated by what the caller could already call; `today.rows` gives the rows behind one
(ADR 0874).
_Avoid_: widget (a widget is a dashboard's tile), KPI (a dashboard's widget type), `today` (a pack
role's limit to today, ADR 0553)

### Client app

A company's own code that its customers or staff use, in the company's repository: a web app, a
mobile app, a TV app. It reaches the host only through the typed client (stage 24): a web app over
its service binding to the host's `ClientApp` entrypoint, as the signed-in customer or the public
and never as staff (ADR 0421); a phone over HTTPS.
_Avoid_: frontend, site (a site is one kind of client app)

### Version

(of a client's screens)

The built output of a client's screens, stored in the host (stage 75, ADR 0961): its files, each
named by the SHA-256 of its bytes, and its manifest. Built outside the host, begun, sent file by
file and sealed; once sealed it never changes. It has a kind (`web`: a client's web app, the only
one so far). The last ten sealed of a kind are kept, and any held (the published one). Kept in the
client's own database and part of the files binding, so another client never reaches it.
_Avoid_: build (a build is what makes a version), release (a release is the platform's), deploy
(a version is stored and published, never deployed), revision

### Manifest

(of a screen version)

What a version holds, as its build wrote it (`@composable-os/sdk/screen-version`): every file's
path, SHA-256 and size, the entry (an `.html` file among them), the API contract version it was
built against, and what built it from what (a tool, a repository and commit; never a person's
name). The host checks it at seal and keeps its canonical text and that text's SHA-256. Content
types are not in it: the host decides them from each path.
_Avoid_: the manifest (alone: an extension's manifest is another thing), index, file list

### Browser-only build

The client template's web screens built as static files (`pnpm build:browser`: an `index.html`,
hashed assets and `build.json`) with no server code: they call the host's `/api/v1` at the
address the build names (`COS_HOST_URL`, required) with the typed client, sign in with a device
session's tokens, one per tab, and route by the address's hash (stage 75
step 2, ADR 0960). The server-rendered Worker (`pnpm build`) is the other build of the same
screens, and still the default deploy.
_Avoid_: SPA build, static site

### ScreenHost

What a client app's screens reach the host through, one per build (`src/screen-host/`): the
server build's over the web app's own routes and the customer's cookie, the browser-only build's
over `/api/v1` with tokens. Screens take it from the router's context and never name a build; a
desktop wrapper can give them its own (stage 75 step 2).

### Client repo

The repository holding one product's client apps, its own extensions (`extensions/`), copied
blocks and its product definition (`product.ts`, `defineClientProduct`: the platform release the
host is deployed from, its packs, its apps). Started from the template (`cos create`) or adopted
in place (`cos init`), never a fork of the platform; it holds no platform code and no path to the
database (stage 24, ADR 0422).

### Environment

One deployment of a client product, named in its `product.ts` (`staging`, `live`): its own host
(Workers, database, secrets, addresses) beside the others in one Cloudflare account, deployed with
`cos deploy --env <name>`. `live` keeps the product's plain names (`<id>-app`); another is
`<id>-<env>-app`. One marked `live: false` may use test settings (ADR 0450).
_Avoid_: stage (a stage is a record's place in a pipeline), tenant

### App identity

A client app's name, version, store ids (the iPhone bundle id and the Android package name, which
never change once published), icon, splash, colours and store listing: `mobile.app` in its
`product.ts`, per environment where it differs. The app's `app.config.ts` and its `brand.ts` are
made from it (stage 63, ADR 0900).
_Avoid_: app.json (the template no longer has one), bundle (a bundle is a release's archive)

### App build

One build of a client's app sent to a store's testing track, for one environment and platform,
with its build number (the same on both platforms in one CI run), version and the API version its
generated client calls. The host records each in `core_app_build`, written only by `cos app
record` over the deploy path (stage 63, ADR 0901). Released to the public by a person, never by a
command.
_Avoid_: release (a release is the platform's), version (the version is what people see)

### Client kit

What a release carries for client repos, verified with the rest of the bundle: the template, the
skills as a client repo reads them, the blocks, the API contract per audience and the list of its
packs (`packs.json`, the only list `cos deploy` trusts). `cos create`, `init`, `add`, `diff` and `upgrade` read the kit of the release that matches
the repo's platform version (stage 24, ADR 0422).

### `ClientApp` (the client-app binding)

cos-app's entrypoint a company's web app binds to: customer sign-in and the HTTP surface for
customers and the public only, the caller decided from the customer's verified session cookie,
never staff (stage 24, ADR 0421). The web app names its visitor's address in `cos-visitor-address`
for the **public limit** (ADR 0940).

### Public limit

The host's rate limits on calls to operations open to the public (ADR 0940): per client address for
floods only, set high (600 reads, 120 writes a minute), since many people share one address; and
per caller, tight (10 a minute per signed-in account or guest order), on order starts, checkout,
code checks and form answers. Counted in the `web` process (stage 68, ADR 1311; the Workers Rate
Limiting binding before), keyed by a hash of the address (an IPv6 address by its /64). Over either: `rate_limited`, HTTP 429.
_Avoid_: edge rule (that is the deployment's own, optional, at Cloudflare's zone)

### Audience

Who may call an operation: `staff`, `customer` or `public` (stage 22, ADR 0402), `practitioner`
(stage 43, ADR 0581), or `device`, an **enrolled device** holding a **device role**, alone (stage
51, ADR 0781). An operation lists its
audiences, staff only when it lists none. A caller outside them gets the answer an unknown
operation gets (ADR 0411).

### Open operation

An operation that lists `customer`, `public`, `practitioner` or `device`. It is a `read` or a
`write`, never more, and is named in the generated `packages/core/open-operations.json` (ADR 0411).

### Visibility seam

`packages/core/src/visibility/`: the one place that decides which records, and which fields of
them, a caller may read or change. Every read of a record takes its source from it
(`visibleSource`). Staff see everything; a customer sees the rows whose customer field is their
own Person and the fields the object lists (ADRs 0244, 0410, 0412).
_Avoid_: row-level security (the database has none; the seam is in the host)

### Scope

What the visibility seam gives one caller of one object: `all`, `customer` (their own records,
and any the object shares with every signed-in customer), `public` (what the public, or every
signed-in customer, may read) or `none`.

### Staff

A signed-in user of the org with a role. Every user of the existing code is staff.

### Customer

A Person who can sign in to a client app (stage 22). Sees and changes only their own records,
through operations open to the `customer` audience. In the hosted entries above (Hosted
deployment, Own key, Support grant) "customer" still means the org a hosted deployment is run for;
where the two could be confused, say "the org" for that one.
_Avoid_: end user, member (a member is a gym's word for one kind of customer), client (in this
repo a client is the company a product is built for)

### Public

A caller with no account: a visitor reading a published page or starting a checkout (stage 22).

### Practitioner

An outside person the business invites to work with its clients (a physiotherapist, a dietitian;
stage 43, ADR 0581), with a **discipline** (a label) and optionally a **practice** (the outside
business they work for, an Organisation). A caller of its own kind, audience `practitioner`: never
staff, never a customer, and it reaches nothing about anyone until a client agrees (stage 43's
care link, a later step). Invited and ended only by a person on the staff with
`practitioners:manage`.
_Avoid_: external staff, contractor, partner

### Practitioner account

What a practitioner signs in to: a row of `core_practitioner` linked to exactly one Person (their
own), `invited` until the first sign-in, then `active`, then `ended`, with sessions and a cookie of
its own. One human may hold a staff account, a customer account and a practitioner account on one
address (**three hats**): each signed in alone, and a request carrying two kinds of session is
refused (ADR 0581).
_Avoid_: user, login

### Customer account

What a customer signs in to: a row of `core_customer` linked to exactly one Person, with sessions
of its own. Never a `core_user`, never a role. A human who is both staff and a customer has two
accounts and nothing links them (stage 22).
_Avoid_: user (a user is staff), login

### My account

The customer's own area on the business's website and in its app (stage 48): one shell copied
into the client app (`web-account`, `native-account`) with Needs your attention at the top, base
sections (orders, agreements, family, payment method, details with changing the sign-in address,
contact preferences, sign-in and devices, delete my account) and each installed pack's section. What each
shows is the host's answer; in the app, money opens the website (ADR 0714). "Portal" is only the
name of the manifest key and the operation (`portal`, `me.portal`).
_Avoid_: customer portal, dashboard

### Account section

One part of My account: a base one (calendar and its phone link, orders, agreements, family, payment method, details, contact
preferences, sign-in and devices, delete my account) or a shipped pack's, declared under `portal` in its manifest with its web and native
blocks and `has`, the objects whose records mean the customer has something there (ADR 0710). The
host lists the sections a customer has (`me.portal`): a pack's only when they, or a child linked
to them where the object opens to guardians, hold one of those records. `cos add` writes a client
app's `account-sections.gen.ts`, naming the copied section blocks, so the page names no pack.
_Avoid_: portal section, widget, tab

### Needs your attention

The top of My account: what a customer, or a child they act for, has to do now, answered by the
host (`me.attention`, ADR 0711) as items of ten kinds worked out in core from agreements, orders,
subscriptions, allowances and personal links: a document to agree to, one about to run out, a card payment that failed,
a payment to confirm with the bank, a deposit's balance, an unfinished held order, a pass expiring
or used up, a free trial ending, a form to fill in. How far ahead it looks is
`account.attentionDays` (default 7). The blocks (`*-account-attention`) say whose each item is and
lead to the section that deals with it (money owed on an order: that order in Orders, paid there
on the web and on the website from the app).
_Avoid_: notifications, alerts, to-do

### Erase request

What deleting a customer account leaves for staff: the Person, when it was asked and when it is
due. Staff erase the person or decline with a reason; either closes it (stage 22). Deleting first
shows the member what will happen (the subscriptions they pay end at the period's end, their
unpaid orders are cancelled, the rest stays for staff), and the request's notice tells admins what
was left (ADR 0713).

### Host-internal operation

A core operation open to customers or the public whose handler keeps the raw database, for
account and session bookkeeping that is not a record. Marked `hostInternal`, shown in the
generated list (ADR 0413).

### Tool-only operation

An operation a customer reaches only from inside a pack's tool they called: `my.create`,
`my.update` and `my.delete` (the last only for an object whose `customer.delete` lets its
customer put their own in the Trash; ADR 0414).

### Surface

A way an operation is reached from its one definition: server function, MCP tool, host module,
HTTP (the last from stage 23). The HTTP surface is `POST /api/v1/op/<name>` for staff, customers
and the public, with the caller taken from the request's session (ADR 0415).

### Idempotency key

The `Idempotency-Key` header every write over the HTTP surface carries. The same key and input
returns the stored response without running the operation again; the key is the caller's own and
is kept 24 hours (ADR 0416).

### Typed client

A product's operations as types and TanStack Query option factories, generated from its own
registry by `cos client generate` into two entry points, `customer.ts` and `staff.ts`, over the
`@composable-os/client` runtime. Usable in TanStack Start, a Worker and React Native (stage 23,
ADRs 0403, 0418).

### Live update

(stage 83 step 1: ADRs 1030, 1031; stage 74: ADR 1310)

A screen kept current without polling: a write's **live notice** reaches the web process, whose
**live sockets** tell every socket that read something the write changed "changed", with a number
and nothing else, and the
app reads again through the same operation, which checks everything again. No data travels on the
socket. A dropped socket reconnects with backoff and reads everything again; a screen marked live
polls every 15 seconds while its socket has been down 30.
_Avoid_: push (a notification to a closed app, stage 30), realtime sync, subscription

### Topic

(stage 83 step 1: ADR 1030)

What a socket listens to: an object's declared live field and a value,
`programs.session.person=<id>`. The object declares its live fields (`live: ["person"]`, a
relation to one record or a user field; a shipped pack only); a write announces its topics from
the records it changed, the value before and after both, as live notices. A read grants one only by
naming it (`ctx.live.watch` in an operation or tool declaring `live: true`).
_Avoid_: channel, subscription key

### Live ticket

(stage 83 step 1: ADR 1030)

What a live read answers beside its data (`live: { ticket, expiresAt }`): the client, the caller
(and their session where known), the topics the read named and an expiry 10 minutes away, signed
with a key derived per client. A socket's first message must be one; a re-read renews it. Lapsed,
or its caller signed out, deactivated or revoked, the socket closes at its next message.
_Avoid_: token (a sign-in's), subscription

### Live notice

(stage 74: ADR 1310)

What a write sends for each topic it changed: a Postgres `NOTIFY` on `cos_live` in the write's own
transaction, naming the client's scope and the topic (`<scope> <topic>`), never a field's content.
Postgres delivers it only if the write commits. Sent wherever the write runs: the web, the worker,
a sandboxed tool's calls.
_Avoid_: event (an automation's), message

### Live sockets

(stage 74: ADR 1310)

The web process's sockets of everyone watching a client's records, at `/api/v1/live` and the desk
origin's `/live` (`LIVE_SOCKETS`), in place of stage 83's live room (`LiveRoom`, deleted). Each
socket's topics are numbered in the order its tickets named them; a live notice heard on the
process's listening connection sends `{"changed":[n,…]}` to that client's sockets holding the
topic, coalesced over 250 ms. A restart closes every socket; the app reconnects and reads again.
_Avoid_: live room (retired), channel, hub (the client package's side, which keeps one socket per
host)

### API contract

What a client may call over the HTTP surface, per audience: each operation's kind, risk, JSON
Schema and what a mutation makes stale. Served as the manifest, committed as golden files, and the
generator's input. A change that would break a compiled client is a new API version (ADR 0417).

### Device session

A native app's sign-in on the HTTP surface: a short-lived access token and a refresh token that
rotates on every use, for one audience, named by the device. A reused refresh token ends it, and
so does a period without use (ADR 0419). The one exception, for a device whose answer was lost:
the token just rotated past gets the same answer again within 60 seconds, only while that answer
is unused and at most once in 24 hours, and every such answer is audited. A thief who replays it
in that moment shares the session undetected: it ends only when the holder that did not rotate
presents its old refresh token, and a thief who only uses the access token is caught by the audit
row alone, for up to that token's ten minutes (ADR 0419, amended 2026-11-27).
_Avoid_: token session, API key

### Staff invite

A human admin's invitation of a person to a staff account, by email address, with the role, pack
role and permission grants the account will hold from the start. Accepted once, before it expires,
by signing in with a code the host emails to that address. It never applies to an account that exists, and it holds no secret (ADR 0455).
_Avoid_: sign-up link, invitation token

### Host mail

Mail the host sends as itself (the system user) through the one email connection a human admin
chose: customer and staff sign-in codes, invite notices, a declined erase request (ADRs 0419,
0455). No staff member is its sender. With none chosen, on a host of many clients, it goes from the
**built-in mail** (ADR 0991).

### Built-in mail

(ADR 0991)

On a host of many clients, the host mail of a client whose sender domain the operator verified:
from `no-reply@<domain>`, kept by the connections process as the client's connection
`con_host_mail` from its environment's verified domains, with no admin step and no connection row.
Used while no human admin has chosen a connection; it has no inbox, so nobody reads replies to it.
Unverifying the domain stops it. Its sign-in mail applies without review (under Balanced, where the
floor allows) until a human admin sets that switch either way; everything else it sends (invites, a
declined erase request) is the host's ordinary mail and waits for a person's approval.
_Avoid_: default connection, system sender

### Customer sign-up mode

Who may get a customer sign-in code, a human admin's choice: `invite_only` (the default),
`buyers` (also the buyer's address of an order a verified payment was applied to) or `open`; and,
on top of any of them, **anyone starting a subscription** (any address, while the host has a plan
on sale to the public, so a new visitor confirms their address and starts the plan with its trial;
in effect anyone can make an account while a plan is on sale, including people already in the
records, who then see their own records). The answer to a code request is
the same for every address whatever the mode (ADRs 0402, 0458, 0459).
_Avoid_: registration, membership

### Sign-in mail

The host's sign-in code email, its own outbound kind (`email.signin`): given only when the
connections process says the send is its own (`callAsHost`, purpose `sign-in`) and the message is one
of its fixed templates (the sign-in code; an address change's code and its notice to the old
address, ADR 0712). A human admin lets it apply without review; until then sign-in by code is not
set up (ADR 0456). Through the built-in mail of a host of many clients, the operator's verified
sender domain stands for that switch until a human admin sets it (ADR 0991).
_Avoid_: system email, transactional email

### Routine message

A declared message to the person a record belongs to (a booking's confirmation, a class change or
cancellation, a reminder), on email, text or push, sent by the host without a person's approval: a
shipped pack's kind its automation asks for, or a **host kind** host code asks for. The host chooses
the recipient from the record, fills the declaration's words from it, and holds for a person
anything that is not routine, anything an AI wrote or changed about what its words show included.
One row per recipient and channel. Off for each pack until a human admin turns it on (until then
each email waits for approval as before); each kind an admin can turn off, and its text and push
are off until an admin switches them on (ADRs 0590, 0670). Its one reply address, if any, is the
business's own, which a human admin sets beside its site (stage 66 step 9). Not a newsletter. Its former name,
**Routine mail**, stays in the code (`routineMail`, `core_routine_mail`).
_Avoid_: transactional email, notification, automated email

### Text history

Every text to and from one person, in the order it happened: `core_text_message`, a core table
that is not an Activity, so no list, search or export reads it by accident. Each text carries what
sent it (the person, a staff member, a campaign, a follow-up, a program). Read with `texts:read`
and written to with `texts:send`, which admins and members hold and no other role can be given
(ADR 1320). A reply that matches no one is **unmatched** until an admin assigns it, and is
deleted after 30 days.
_Avoid_: SMS log, text thread (a thread is the assistant's chat)

### Message writer

The one box a text is written in, in every product, under the person's **Text history**: emoji,
details, saved messages, a count and Send (`MessageWriter` and `Conversation`, `packages/ui`; the
`web-conversation` block). The host decides every send (`text.send`).
_Avoid_: composer, chat box, SMS editor

### Detail

(of a text)

A value the host puts into a text for the person it goes to, written between braces:
`{first name}`, `{business name}`, `{my first name}`, and `{booking link}` (the page on the
business's own site where a customer books, once the business has set it; ADR 1870). A detail with
no value stops the text.
_Avoid_: merge field, slot (a saved reply's), variable, placeholder

### Message blank

A place in a message that the host fills from a record, declared by the shipped pack that owns the
record (`messageBlanks`): a label and a field, such as a visit's day. In a text it is written like
a **Detail**, its label between braces (`{day of the visit}`), offered by the **Message writer**
when the screen says which record the text is about, and filled by `text.send` as the person
writing. A blank with nothing to fill it stops the text (ADR 1471).
_Avoid_: merge field, slot, variable, placeholder, template tag

### Record's brief

The few facts said about a record where another pack mentions it, such as on a pipeline's card: its
title, its number, where it stands, its price, the next appointment and who goes, or the last
record it came from and what was paid. The object's pack declares what counts (`brief`), and
`record.brief` answers it as the reader may see it (ADR 1870).
_Avoid_: summary, preview, card data

### Numbered field

A field whose value the host gives as a record is made: the next number, after the field's own
letters (`J-1001`). Nobody writes it, and one number is never given twice (ADR 1870).
_Avoid_: auto-increment, serial, reference number

### Saved message

A text the business keeps to start from, shared by everyone who sends texts. A **starter** is one
its product ships: it can be reworded and its original put back, never removed. A row of
`core_saved_reply` that fits the `text` channel (ADR 1320).
_Avoid_: template, canned response, saved reply (that is the inbox's, for email and chat)

### Host kind

A routine message kind the host declares itself in core code (`core.<name>`, such as a membership
payment that failed), asked for by host code with an occasion, never by an automation, a tool or
an AI; off until a human admin turns it on (ADR 0670).

### Essential / optional

Whether a person can turn a routine message kind's email off: an essential one's always goes
(confirmations, a class cancelled, a payment failed); an optional one's (reminders, waiting list
news) they may stop. Text and push of any kind can be turned off (ADR 0670).

### Urgent

A routine message kind whose texts and pushes may go during quiet hours, only when waiting would
make them late: its moment (`until`) comes before quiet hours end (ADR 0676).

### Alert

A push notification on the business's own app: a routine message's push, or a staff notice its reader
chose for their phone. In code and records it is a push; people read "app alert" or "app notification".
It goes to every phone the person is signed in on, once each (ADR 2080).
_Avoid_: push (to people), notification (for a member's; a staff notice is in the app)

### Quiet hours

When texts and pushes wait: one business-wide window (9pm to 7am unless an admin chose), in the
time zone a human admin set for it; emails always go at once, and so does an urgent push (a class
cancelled, a place that came free: ADR 2082). A waiting one whose moment passed when they end is
dropped, `expired` (ADR 0676).
_Avoid_: do not disturb

### Value mark

Who stands behind one value of a record (`core_value_mark`: a person, a customer, the public, a
default, the host or an AI), with a hash of the value, written by the host in the batch that writes
it; a copy carries its source's mark. A Person's addresses and phone numbers are marked one by one
(`emails:<address>`, `phones:<number>`). Routine mail reads marks only (ADR 0590).
_Avoid_: provenance, taint

### Textable number

The mobile number the host may text for a Person: their primary mobile in a country texts may go
to, that a person (or a default) stands behind, or that this Person checked by a code sent to it
(`me.phone.check`). Never a number an AI added (until its owner checks it), one another Person
checked, or one that replied STOP. One text per recipient, to that number (ADR 0673).
_Avoid_: verified number, SMS number

### Text limit

The most a business's texts may cost in a month, in its own currency, set by a human admin with the
price of one segment. Counted when each text is claimed (and each checking code), never passed: a
text past it is `over_limit` and its email goes; admins are told once that day, and at 80% once that
month. 0 sends no texts. The business pays its own text provider account (ADR 0672).
_Avoid_: SMS budget, credits

### Purpose

What a message is for, as far as consent goes: `account` (about something the person has or did:
a booking, a ticket, a payment), `follow_up` (automatic, neither that nor an offer: a welcome, a
review's ask; always stoppable) or `news_and_offers` (promotional: only with a recorded yes, per
channel, and never to or about a child) (ADR 0675).
_Avoid_: category, marketing flag

### Consent register

The record of a Person's contact choices (`core_contact_choice`): per channel and scope (a purpose,
or a routine message kind), on or off (news and offers: yes or no), with when, how and by whom, and
the words shown for a yes. Never rewritten: the latest choice is in force, the earlier ones its
history. Every sender asks it at the moment of sending: routine messages through one question
(`contactDecision`), every other message to people (an email, a calendar invitation, a text naming a number) at the connections process's approval queue
(`checkSend`), whoever sends it and whatever the approval preset; a refusal is final, never held
for a person, and the sender is told only `recipient_stopped` (ADR 0678). Beside it the
**suppression list**: salted hashes of addresses and numbers that asked to stop, kept after erase
(ADR 0675).
_Avoid_: preferences table, opt-out list

### A person's own message

An email a staff member writes themselves to whoever they write to (a reply, a one-to-one email),
or an AI's one email to one person from that staff member's own mailbox once they approve it. For
consent it asks only the suppression list, not the per-kind or per-purpose choices; it reaches a
child's own address only one to one. Anything an automation, a tool, the assistant, MCP or
extension code sends otherwise is not one: it declares its **purpose** (`follow_up` or
`news_and_offers`), is asked in full, and each copy ends with its recipient's own stop link, made
when it goes (ADR 0678).
_Avoid_: manual email, one-off email

### Stop

A person's own "no more of these": the one-tap stop link a stoppable email carries (a routine
message's, or the copy of an automation's or the assistant's follow-up that the host gives each
recipient, ADR 0678) (and a routine one's
List-Unsubscribe header), which turns that one kind off on that channel without signing in; a
reply of STOP to the business's texts, which stops every text to that number, whoever it is on,
until a START from it (kept as a salted hash, past an erase; HELP gets a fixed answer with the
business's name); or turning it off in their account. Only the person lifts a stop (their account,
or START), never staff or an AI (ADRs 0672, 0675).
_Avoid_: opt-out, unsubscribe

### Routine mail kind

One declared kind of routine message (`bookings.reminder`, or a host kind `core.<name>`), with its
messages and the channels it may go on: what an admin turns on or off, and whose text and push they
switch on, in Settings → Your business → Messages.

### Journey

A named set of steps the host takes for one Person at a time, because of what they did or stopped
doing: an entry rule, conditions, messages with waits between them, simple branches, staff tasks,
exit rules and a re-entry rule. **Service** (about something the member has or did) or
**promotional** (needs the Person's recorded yes; never about a child). Data the business edits,
run by the host; a person approves its wording once by publishing it (ADR 0800).
_Avoid_: sequence, campaign, drip, routine, enrolment

### Journey version

A published snapshot of a journey's steps and words, which nobody can change. Only a published
version runs; it was published by a person, or an AI asked and a person who may publish approved.

### Entry

(journey entry)

One Person on one journey: the version it started on, the step it is at, its state (active,
waiting, held, finished, stopped) and the standing of what put them on it.

### Signal

A moment about a Person that a shipped pack declares in its manifest (`journeySignals`) and a
journey can start or stop on: a record of one of its objects created, or entering one of its states
(`memberships.started`, `bookings.attended`). The host records, in the batch of the write that made
it, the last time each Person had each signal (`core_person_signal`), with who stood behind that
write and whether it was a bulk one; readable only as the Person is, in no view or export, gone
with an erase (stage 53, ADR 0802). The host declares its own for a quote and an invoice
(`quote.sent`, `quote.accepted`, `quote.declined`, `quote.withdrawn`,
`quote.expired`, `invoice.paid`).
_Avoid_: event (Ticketing's), trigger (an automation's)

### Measure

A figure about a Person that a shipped pack offers to a business's rules, in its manifest
(`measures`): days since a signal, how many times a counted signal happened in the last N days or
weeks, the Person's own usual rate a week, the state of their latest record of an object, a number
the host keeps (payments failed in a row), or their answer to a form's question marked a fact. One
of six fixed shapes, never SQL: the host owns each shape's query (stage 82, ADR 1020).
_Avoid_: metric, KPI, score, field

### Tally

How many times a Person had a counted signal on one of the business's days (`core_person_tally`):
the day it is about (a visit on its class's day), whenever it was written,
kept by the host in the batch of the write that made it; a move the signal declares it `leaves` (a
tick taken back) takes one off. What `countIn` and `usualRate` measures read. In no view or export;
merge adds a duplicate's, erase deletes them (stage 82, ADR 1020).
_Avoid_: visit count, counter

### Fact

(a question marked a fact)

A choice question on a form marked "a fact about the person" (Experience, Goal): on submit the
host keeps the Person's latest answer (`core_person_answer`) for rules; an answer from an address
it could not confirm only fills one that is missing (stage 82, ADR 1020).
_Avoid_: profile field, persona

### Birthday

A Person's day and month of birth, never a year: optional, given by the member in My account or
recorded by staff, and the day a birthday journey starts on, in the business's time zone. It says
nothing of age: that is the **date of birth**, which the birthday follows while one is held. In no view or export,
gone with an erase; a merge keeps the survivor's unless it has none (stage 53, ADR 0803).
_Avoid_: DOB, age

### Date of birth

(stage 144, ADR 2040)

A Person's full date of birth, optional, kept apart from the Person: read by them, someone they are
linked to as a child, and a person on the staff; never in a list, search, export, dashboard or an
assistant's answer. Everything else is told an **age**, worked out on a day in the business's time
zone. It decides who is a **child**: under the business's signing age (18, or 16).
_Avoid_: DOB, birthday (the day and month only)

### Ages

(stage 144, ADR 2041)

Who a class type, a one to one, a plan or a pass is for by age: a youngest, an oldest or both, in
years, or months for little ones; empty for everyone. The host checks them wherever someone books
or buys. Shown as "Ages 6 to 12", "16 and over".
_Avoid_: age restriction, age gate

### Adult with them

(stage 167, ADR 2270)

The adult who comes with a child under the age a business, a class type or a room wants one at: a
person on file, or a name. The adult **just stays**, or **needs a place**, made and given back with the
child's (ADR 2271). One adult brings so many children to a class. Shown as "Leo, with Priya".
_Avoid_: chaperone, supervisor, guardian (the family link)

### Who can have it

(stage 170, ADR 2300)

Who a plan, a price, a pass, a ticket or an offer is for: **new people** (never a plan, a pass or a class),
**coming back** (nothing now, and away so many months), **locals** (by postcode), **people with proof**,
**families** and people on a plan, with the ages beside it. Nothing ticked is anyone. Checked by the host
wherever it is bought.
_Avoid_: eligibility, audience (who an operation is open to), segment

### Offer

(the Offers pack's)

Money off, or something free, for who can have it: what staff make on the Offers screen. In the code it is a
**discount**. Not a continuation offer (a subscription moved from another provider) or a shift offer, which
are always said in full.
_Avoid_: promotion, deal (the one offer a purchase used), special

### Member price

(stage 183, ADR 2430)

What somebody on a plan pays for a thing that has a price: a field on the thing itself, with the plans it is
for (none named is any plan). `0` is free for them. Decided by the host for the person who will hold it, on
the day it is booked. Not an offer, and no offer goes on top of it.
_Avoid_: discount, member discount, concession

### Who's coming

(stage 183, ADR 2433)

The people an order's places are for, by name: the buyer, their children and **guests**. Each has a place
(`core_order_person`) and a ticket of their own. A guest gets a **guest link**, a page of their own where
they sign what the business asks; a parent signs for their children as they book.
_Avoid_: attendee, party, group booking (as a thing of its own: it is one order)

### Pulling out

(stage 183, ADR 2434)

Somebody giving their place up. What comes back follows the event's **steps**: money until so many days
before, credit until so many hours, then nothing. The host says what it would be, and is held to it. The
business **calling it off** gives everything back whatever the steps say.
_Avoid_: cancel (a booking's word, and the business's), refund (what a person approves)

### Proof

(stage 170, ADR 2301)

What someone shows for a price that is only for some people: a student card, a seniors card, a pass from a
company. A **kind of proof** is the business's own (`core_proof_kind`); one person's is good until a day,
once a person on the staff says yes.
_Avoid_: verification, concession (a kind may be called that), ID

### Book anyway

(stage 144, ADR 2041)

A person on the staff letting one person past a rule they were shown (an age, a hold, a booking
window or limit), with a reason or none, kept
on the booking with the rules passed. Never an assistant's.
_Avoid_: override, force

### Headless entry

A pack's functions and hooks over the typed client, with no markup (`<package>/headless`); the
base layer's are in the client runtime itself (`@composable-os/client`: agreements, My account). Blocks
render what it returns (ADR 0418).

### Capacity

A record's limited number of places (a ticket type's, a class's), declared by its object. The host
keeps a counter (places, held, taken) and the database refuses any claim past the places, for every
actor. A record may also draw on one parent's places, its **pool** (a ticket type within its
event). What customers and the public are told is the object's `show` (stage 26, ADRs 0430 to 0433).

### Claim

Places taken from a capacity for something: an order line, or a **claimant**'s record. `held`,
then `confirmed` once paid, or `released`. Made, confirmed and released in the batch of the
owner's own write.

### Claimant

A record whose own states hold, take and give back one place on the record its relation points to
(a booking on its class), declared `claims: { on, held, confirmed }`. The host makes the claim in
the batch of each move, refused by the database past the places, as an order's line is (stage 31,
ADR 0501). A claimant may declare a **waitlist** (`claims.waitlist`, below, ADR 0520).

### Stock

How many of a thing there are (a variant of an item in a shop), declared `stock` by its object.
Nobody types it: the host keeps it from the **stock ledger**, on capacity's counter, so an order's
line holds while unpaid and sells when paid, refused by the database past what is available. On
hand is what came in less what went out; available is on hand less what unpaid orders hold. A
refund changes nothing in stock; a return does. What customers and the public are told is the
object's `show` (stage 37, ADR 0680).

### Counted as

(`stock.countAs`, ADR 1930)

A record sold from one place (Shop's variant) whose stock is that of a record kept at places (Stock's
part). There is one number, the part's: a sale is written on the part, off the place named for it
first (**sold from**) and then off the place that holds most, and opening stock and corrections are
made on the part. Tying moves what the variant has to the part; ending it leaves the count there.
_Avoid_: linked stock, synced stock (nothing is copied)

### Stock movement

One row of the stock ledger: a record, a place (the one default place, or for a thing kept in
several, the record of the object it names as its places: each place holds its own number, ADR 1387),
a signed quantity, a kind (opening, received, sold, returned, written off, counted, adjusted, used,
moved out, moved in: the last two for a transfer between places, ADR 1890),
what made it (an order line, a record or a person), who and when. Never changed or deleted.

### Stock move

(`stockMoves`)

A record's state moving stock: a receipt entering received adds its quantity, a write-off removes
it, a count line sets on hand to what was counted when its count is applied. Written by the host in
the batch of the move, for every actor; what moved stock cannot change afterwards (stage 37,
ADR 0681).

### Reorder level

and **low stock**

The number at or below which a stock record is low (the field `stock.reorderAt` names). When a
write takes it there, the staff who keep stock (the pack's `stock.notify` permission, else the
admins) are told once; again only after it has risen above and fallen again (one **crossing**)
(ADR 0681).

### Item

and **variant** (the Shop)

An **item** is a thing in the shop (a club hoodie), with its pictures, its category and where it is
sold (online, in person or both); only a published item is public. A **variant** is one version of
it that is bought and counted (the large black one), with its price, stock, reorder level and usual
supplier. An item with one version still has one variant. "Product" is not used for these: it is
the platform's word for a composition (ADR 0400) (stage 37, ADR 0689). The Equipment pack's
**item** is something owned and looked after, not sold (below).

### Counted

Whether the host keeps how many of a thing sold there are. A new variant is not counted: it is in stock
with no number until staff start with `stock.count` (stage 185, ADR 2451). With several locations each
has its own count, on a stock place at that location (ADR 2452).
_Avoid_: tracked, managed (for stock)

### Hire

, **hire number** and **loan** (the Shop)

A **hire** is something people bring back (belts, lockers): how long for and what it costs. A **hire
number** is one numbered thing of it (Locker 12), or a pile of several alike. A **loan** is one of them with
somebody, or kept for them: since when, due back, what it cost. The host picks, prices, dates and charges
it (`lends`, stage 185, ADR 2453). Staff read "Gear and hire" and "What's out".
_Avoid_: rental, checkout (an order's payment page), booking (for a loan)

### Locker

A numbered hire of kind `locker`: for a visit, or kept by the week or month with the person's payment
until it is **given up**, when staff are told to clear it (stage 185).

### Tell me when it's back

What somebody asks about a thing sold out: `shop.wanted`, told once when there is one to be had. News,
not a place kept (stage 185, ADR 2450). A place offered in turn is a **waitlist**.

### Shipment

What a paid post or collect order gives staff to do, granted by the host when the order is paid:
packed, then sent (with a tracking reference) or ready to collect, then collected. The buyer reads
their own; a take-it-now order has none (stage 37, ADR 0689).

### Goods

Records handed over or sent (a variant of an item in a shop), declared `sellable.goods` by their
object, with where each is sold (`soldIn`: online, in person or both, often read through the item).
An order with goods needs exactly one **delivery** and has a **channel** (stage 37, ADR 0682).

### Delivery option

and **delivery**

A record of an object declaring `sellable.delivery`: one way of getting an order's goods to the
buyer, of a kind: **post** (to an address in the option's countries, or "everywhere else"),
**collect** (at a place) or **here** ("take it now", in person). The buyer chooses one in
`order.start`'s `delivery`; the host adds it as the order's last line and prices it (**postage**:
the option's price, or nothing over its "free over", ADR 0685). A post delivery's address is kept
by the host (`core_order_delivery`), read one order at a time and blanked by the buyer's erase.

### Channel

(of an order)

Where an order with goods is sold, worked out by the host from its delivery and never taken from a
caller: **online** (post or collect) or **in person** (here). A goods line not sold in the order's
channel is refused on every path (ADR 0682). The till's desk orders will be in person too.

### Quote

(`order.quote`)

The host's prices for a basket, holding nothing: each line, the delivery, the total, and what is
available or sold out, exactly as `order.start` would charge. A device's basket shows it (stage 37,
ADR 0683).

### Series

(of a recurring schedule)

A record that declares `recurring`: a rule in local wall-clock time (weekdays, a time, a
length, from and until dates, a zone) that makes dated records of another object ahead, up to its
horizon (a timetable line makes its classes). Weekly, or by its **interval rule** every N weeks
on its weekdays, every N months on a day (the month's last when shorter) or every N years on a
date, fixed on the calendar from its first date, never counted from when the last was done; a
length may be in days (ADR 0860). Each record made is its **occurrence**, keyed on the
series and its local date so it is made once. A copied field staff change on one occurrence (its
coach) is its **field exception**: the series never writes that field again and still writes the
rest; one whose time or state staff change is **detached** whole and the series' no more. **Follow
the series** clears exceptions (ADR 0620). 06:00 is 06:00 across a clock change (stage 31, ADR
0500).
_Avoid_: recurrence rule, RRULE, schedule (an automation's trigger); `sellable.recurring` (a
plan paid every period, below), which shares the word and nothing else

### Closure

A date range in which a series makes nothing, and whose records already made are cancelled (a
gym's holidays) (ADR 0500).

### Stream

(Bookings)

A group of classes (Strength, Mobility, Gymnastics): Bookings' own `bookings.stream`, with a name,
a colour and an icon its classes show in. A class type is in one stream at most, or in none; staff
set classes up inside their stream on the timetable's Classes view, and members see the stream's
name with a class. A stream deleted leaves its classes on, in no stream (stage 102, ADR 1350).

### Label

(Bookings)

The business's own word on a class (Beginner, Low impact, Women only, Silent): `bookings.label`, on a
class type, on one date of it, or both. Members filter the timetable by labels. A label stops nobody
booking, and none ship with the pack (stage 154, ADR 2145).
_Avoid_: tag, category (a stream groups classes)

### Stand-in

(Bookings)

Whoever takes one class in place of its usual staff member, shown to members as "Sam for Mia". The
usual one is copied from the weekly class; a one-off has none (stage 154, ADR 2144).
_Avoid_: substitute, cover, relief (words a business may use of its own)

### Joined online

(Bookings)

A booking for the class's video call, which holds no place in the room. Its person is given the
**online link** from some minutes before the class (15 to begin with) until it ends, and nobody else
is ever given it (stage 154, ADRs 2141 and 2142).

### Members' reason

(Bookings)

What members read about a cancelled class or a closed day, apart from the reason staff keep for
themselves (stage 154, ADR 2143).

### Gear

(Bookings)

A thing people need for a class, a one to one or a room (grip socks): `bookings.gear`, a **must-have**
or nice to have. Whoever books says how they have it: their own, **borrow** or **buy**. The host asks,
prices and refuses, never a screen (stage 179, ADR 2390).
_Avoid_: kit, equipment (Equipment's records, which are looked after and counted), accessory

### Good to know

(Bookings, Ticketing)

Short lines on a class type, a one to one, a room or an event, some with a time ("No shaving in the 12
hours before"), read before booking, on the booking and in the reminder (stage 179, ADR 2391).

### House rule

(Bookings)

One line people keep to, everywhere, in one room or on one class type: `bookings.houserule`. None ship
with the pack; the set-up screen offers six common ones (stage 179).
_Avoid_: rule alone (a booking rule is a class type's), policy

### Stated number

A setting's number written by name in the business's own words, `{free cancel time}`, so the words
follow the setting. A published paper keeps the number of its day, and staff are told it needs a new
version (stage 179, ADR 2392).
_Avoid_: variable, merge field

### Class type

(Bookings)

A kind of class (Strength, Yoga, Kids): Bookings' own `bookings.classtype` (Programs' until stage
78, ADR 0980), with its **booking rules** (when booking opens and closes, when a cancel is late,
when the waitlist stops, the reminder, and whether only staff book it). Each rule left empty is the
organisation's setting (Settings → Your business → Classes in the gym preset): 7 days, at the start, 60 minutes, 120
minutes, 180 minutes, off (stage 31, ADRs 0504 and 0505). Its page shows only the rules that differ
from **Class settings**, the page of the usual ones (ADR 2132). Programs assigns class programs to it
(a queue of programs, each from a start week, ADR 1290).

### Class

(Bookings)

One dated occurrence of a series, or a one-off: a class type at a time in a zone, with a room, a
coach and its places. Members see how many places are left, never who has them. *Changing in stage
99 (ADR 1330):* a room becomes an area, places are its **class capacity** (members read "4 spots
left"), and the coach is set on each class, not the weekly class; staff see "No coach" where none is
set. On screens the owner's word "class" also means a class type ("Bodyweight"), whose page shows
when it runs, its program and any booking rule that differs from the gym's.
_Avoid_: session (Programs' word for a dated workout), lesson, event

### Booking

One Person's place in one class: a claimant on its class, one live per Person per class, and a
spender of their membership's or pass's use when it is `booked`. A member's **cancel** is in time
until the class type's late-cancel time before the start (the use given back), **late** after it
until the start (the use kept), and not possible after; the host decides by its clock. Staff may
book anyone, into any class, and mark a walk-in **paid at the desk** (it spends nothing)
(stage 31, ADRs 0503 to 0506). A class the gym cancels cancels its live bookings with it, their
uses given back (**cancelled by the gym**, ADR 0507).
_Avoid_: reservation, appointment (31b's one-to-one), ticket

### Booking window

(Bookings)

From when booking opens until it closes, for one person on one class: the usual days, their plan's
or pass's own days, or the days set for people paying per class. The longest of what they hold wins
(stage 153, ADR 2130). Staff are not bound by it.
_Avoid_: booking period, release time

### Booking limit

(Bookings)

The most one person may hold: classes at once, classes in a day, two at the same time, two in a row.
Off until a gym sets it, except that a new gym starts with two at the same time not allowed.
Waitlist places count. Staff read the rule and may **book anyway**, with a reason; the booking keeps
both (stage 153, ADR 2131).
_Avoid_: quota, cap; allowance (what a membership pays for)

### Weekly booking

(Bookings)

Someone's class at one day and time every week ("Every Tuesday at 5:30 pm"). The host books each
week a little before booking opens for them, in the order the weekly bookings were set, by the rules
their own booking would meet; a week it can't book is told to them with the reason. They skip a
week, or stop it (stage 166, ADR 2260). A **change** is one booking swapped for another time of the
same class in one step, while a cancel is still free (ADR 2262).
_Avoid_: standing booking, subscription, recurring booking; series (the business's weekly class)

### Waitlist

(Bookings)

The bookings of a full class that are `waiting`: they hold no place and spend nothing. A member
joins only while every place is held or taken and before the class type's **cut-off** ("waitlist
stops", 2 hours before by default). Until the cut-off, a place given back while anyone waits is the
waitlist's at once, in the same batch: a hold nobody booking directly can take (stage 31,
ADR 0520). After it, a freed place goes to whoever books first. A business chooses what happens to a
place before the cut-off: the next person is booked in (**promotion**), the next person is
**asked**, or everyone is told and the first yes gets it (ADR 2250).
_Avoid_: queue, standby

### Asked

(a waitlist)

A waiter who was offered a place that came free. It is kept for them until a set time, and they are
still waiting until they say yes. No, or no answer in time, passes it to the next and they keep
their place in line. Nobody is asked in **quiet hours**; staff may offer a place by hand (stage 165,
ADRs 2250 and 2251).
_Avoid_: offer (what a business sells, or a discount), invite

### Bell

(`bookings.placebell`)

Somebody who only wants to be told when a place opens in a full class. They are not on its
waitlist, have no place in line and are never booked in (stage 165, ADR 2250).
_Avoid_: watcher, notify me

### Promotion

(Bookings)

The host moving the first waiter (by when they joined) into the place the waitlist holds, from a
current read, within about a minute (the minute cron): they are `booked`, their use spent then, and
the time recorded. A waiter whose spend is refused (nothing left, a pass ended, a membership
paused) is **passed over**: they stay waiting, first in line, with the reason recorded, and the
next is tried. A hold nobody can take goes back to everyone (ADR 0520).
_Avoid_: upgrade, moving up

### Given away

(Bookings)

A place whose person had not checked in by a set time before the class starts. It goes to the
waitlist, or to anyone at the desk. It is a **no-show** only where the business says it counts
(`no_show_given`); otherwise the class goes back on their plan (`given_away`; stage 173, ADR 2331).
_Avoid_: released, forfeited, bumped

### Kept places

(a capacity's `keeps`)

Places a class has that are not given out now: those past what its coaches can take, and those
only staff give out until a set time. The host holds them on the counter, so what is left already
leaves them out. A class with more people than it takes now is **over**; nobody loses a place
(stage 173, ADR 2333).
_Avoid_: reserved, buffer

### Just turn up

(a class type)

A class type nobody books. Its classes are on the timetable with no button, and staff tick in
whoever comes (stage 173).
_Avoid_: drop-in (somebody who pays for one class), open class

### Walk-in

(Bookings)

Somebody added to a class from its list with no booking, on file or new, and ticked in as they are
added (stage 173).
_Avoid_: drop-in

### Class list

(Bookings)

A class's bookings as its coach sees them (`roster`): each person's name, booked, **ticked**
(attended), not come or waiting, and who marked it. A coach **ticks** a name from when check-in
opens (an hour before the class to begin with); of two ticks at once one is made and the other is told who was first. Nothing on it says
what anyone paid with (stage 31, ADR 0553).
_Avoid_: roll call, register, check-in (Ticketing's word)

### No-show

(Bookings)

A booking still booked 30 minutes after its class ends, on a class whose list was taken (someone on
it ticked or marked as not come): the host moves it to `no_show`. It keeps its place and its use, and
costs what the business's **cancel rule** says. A class whose list nobody took has no no-shows (stage 31,
ADR 0550).
_Avoid_: absence, missed class

### Cancel rule

(stage 164)

What cancelling late, and not turning up, costs for one kind of booking: until when it is free, then the
visit, a fee, part of the price back, or that it can't be cancelled (`cancelRule`, ADR 2240). The host
works it out, shows it before anyone confirms, and settles it once.
_Avoid_: cancellation policy, penalty

### Step

(of a cancel rule, stage 174, ADR 2340)

From a moment on, what cancelling costs: the visit, a **share** of the price, a **set amount**, or that it can
only be moved. A share or a set amount takes the place of the visit, which goes back.
_Avoid_: band, tier

### Free one

(stage 164)

A late cancel or no-show that costs nothing because the business gives so many a year. The visit comes
back. It still counts towards too many.
_Avoid_: strike, grace, waiver (a document people agree to)

### Let off

(stage 164)

A person on the staff takes back what a late cancel or no-show cost, with a reason: the fee, the visit and
the count together (ADR 2242). In the pack's states it is **excused**.
_Avoid_: waive, forgive, refund (money back on a card)

### Coach

(the fixed role)

The gym's label for one pack role, key `staffmember`, that Bookings, Programs and Rostering each
give a part of (ADR 0990: a pack role is named by its key; stored as `bookings.staffmember`,
`programs.staffmember` or `rostering.staffmember`, any names it; the key was `coach` until stage 78
step 3, ADR 1130). An account holds one pack role (ADR 0436); a coach gets the part of each installed pack,
each held to its own limits (stage 79 step 12, the owner's decisions of 2026-11-30). Bookings'
part: the whole timetable and every class's list, ticking names on today's classes only, booking
someone in, and anyone by name with the **basics**; no cancelling, moving or money. Programs' part
(ADRs 0889, 1001): a coach's own clients, the People an active assignment names them coach of:
their sessions, logging and marking for them, their history and progress; making, changing and
publishing any client program (shared templates, the owner's decision of 2026-12-01), assigning
one to a client they look after, and adding to the exercise bank; never a class or course program,
or changing the bank.
Rostering's part: their own shifts. Their menu is the product's `staffmember` menu (the gym's Today,
Classes, Members, Programs, My shifts, To read). With one pack installed, its part alone. A coach
who also works the desk is granted the **Desk permission** on top (ADR 0600): cancelling, moving,
giving a use back. Who a client's coach is, is the assignment's `coach`, the object's **team**.

### Basics

(of a Person)

What a role that finds people by name reads of anyone (`people: "basics"`, stage 79 step 12):
their name, email and primary phone (the owner, 2026-12-01), what they hold (each pass or
membership with its state and uses left, never a price) and their bookings (`person.find`,
`person.basics`); their notes only for the People its holder looks after. Never their other phones,
address, birthday, payments, orders, agreements or history.
_Avoid_: profile, summary (the person page's own)
_Avoid_: two coach roles; "Bookings coach" or "Programs coach" as separate roles

### Pack role key

The name of a pack role after its pack (`staffmember` of `bookings.staffmember`). Packs declaring a role with
the same key declare parts of one role, under one label; an admin is offered one role per key, and
two different keys never share a label (ADR 0990, UI rule U13).

### Team

(on an object)

A shipped pack's declaration of who on the staff looks after the Person a record is about (`team:
{ person, staff, live }`, stage 56's decision, built in ADR 0889): the accounts in its user fields
while the record is live. It gives nothing alone; a pack role's `looksAfter` reaches records only
for those People. Programs' assignment names the client's coach.
_Avoid_: stage 14a's teams (groups of staff), crew

### Desk permission

(Bookings)

`bookings:desk`, the front desk's tools: find people, book anyone (a walk-in too) into any class,
cancel and move bookings, give a use back, any day's classes and a class's full list. Every member
of staff holds them; a human admin grants them to a coach, whose role they add to (the coach's own
list and ticks stay today's). Not cancelling a class, refunds, or any record read.
_Avoid_: desk role (it is a permission, not a pack role), front-desk access

### Moved

(a booking)

A booking staff moved to another class: the new booking is made naming it (`movedFrom`), and in the
same batch the old one is `moved`, its place given back and its use spent again on the new one, or
nothing happens. Only before the old class starts (ADR 0551).

### Cancelled by the gym

(a class)

Staff cancel a class with a reason (`cancelClass`): every booked, waiting and held booking is
cancelled with it, places and uses given back. A person's act: an AI may ask, and a person approves
(ADR 0552).

### Timed move

(`states.after`)

A move the host makes by itself once a moment has passed (a booking after its class, a no-show),
found by the minute cron and made from where the record was read or not at all (ADR 0550). With
`ifFree` it waits for a thing to have one left instead: somebody who asked is **told** once it is
back or a place is free (ADR 2450).

### Guardian

and **Dependant** (the family link)

A **guardian** (a parent) is a Person linked to a **dependant** (a child) they may act for: a
**family link** (`core_person_link`, ADR 0540), made by a person on the staff with `people:link`, or
by the parent who adds a new child where the business lets them (ADR 2230). It gives nothing from
the dependant's 18th birthday unless they said it may stay (ADR 2234). While it is live, the guardian, signed in, reads the dependant's records of every object that opens to
guardians (`customer.guardians`: a child's bookings, and what their memberships and passes have
left) and, where the object says so, makes and changes them (books, cancels and joins waitlists for
the child, under the same rules; the child's own membership or pass pays). One hop, one direction;
nothing on other objects. A dependant may have several guardians and no email or account. Ending a
link stops it at once; a merge re-points links, an erase deletes them. Decided at the visibility
seam alone.
_Avoid_: parent account, family account, sub-account, linked member

### Family request

(stage 163, ADR 2230)

Something about a family that waits for staff (`core_family_request`): a parent adding a child whose
name and birthday are already on file, a child with a plan coming off an account, or a sign-in
address somebody else has. Answered on the child's page by a person with `people:link`.

### Signing for a child

(stage 163, ADR 2232)

A parent or guardian's one signature that a child may join and book (`core_guardian_signing`): made
in their account, from an emailed link, or on paper and recorded by staff. Asked for only where the
business turned it on; until then the host refuses a plan, a pass or a booking (`guardian_signs`).
Not an **agreement**, which is a document of the business's own.
_Avoid_: consent form, waiver, co-sign

### Too old for a plan

(stage 163, ADR 2233)

What happens on the birthday that takes a plan's holder past its ages: they move to a named plan and
price, it ends, or the family is asked (`recurring.tooOld`, else the setting `family_too_old`). The
family is told some weeks before, and what they were told is what happens (an **age step**,
`core_age_step`).
_Avoid_: ageing out, graduation

### On hold

(stage 146)

A person who can't book, or can't come in, or neither, until a day or until staff end it. A **hold**
(`core_person_stop`, ADR 2060) has the words the person reads, a private note only staff with
`people:hold` read, what it covers, and who set and ended it. Several can be live, and the latest end
wins. Money owed is the same thing worked out by the host, with no row. A held person can still open
their account, pay and read messages. Staff may **book anyway**, with a reason kept on the booking.
_Avoid_: blocked, banned, stopped, suspended (only where a warning made the hold), frozen (a membership
is paused, which is about money)

### Warning

(stage 180, ADR 2400)

A record of something a person did against a business's rules, and what the business did about it: only
written down, warned, suspended, their membership ended, or a **set fee** added (`core_warning`). The
business's **steps** say what follows the 1st time, the 2nd and so on, and a warning older than the
business's months doesn't **count**. The person reads the message and can answer; what happened, as staff
wrote it, is only for staff with `people:hold`. Staff can **take it back**, which undoes what it did.
_Avoid_: strike, offence, penalty, violation, infraction

### Suspended

(stage 180)

On hold because of a warning: can't book or get in until a day, or until staff end it. Their bookings in
that time are given back, **lost** (cancelled, and what paid for them isn't returned) or kept.
_Avoid_: banned; barred (a membership that was ended and "can't join again" is its own thing)

### Set fee

(stage 180)

A fee on the business's own list, with a name and an amount, that staff add to a person with a note. It
is a **waiting charge**, and the person is told first.
_Avoid_: fine, penalty, surcharge

### Visit

(stage 169, ADR 2290)

One record of a Person coming in (`core_visit`): where, when, how (the tablet, the door code shown,
staff, a door, a class) and the booking they came for, if any. Two signs of the same Person within
three hours are one visit. Whatever counts how often someone comes counts visits.
_Avoid_: check-in (one way to make a visit, and Ticketing's word), attendance (a class's)

### Door code

(stage 169, ADR 2292)

The one code people press on a business's own keypad, one for each location. Kept encrypted, and shown
only to someone who may come in now, and to an admin who asks. Never in a message, a log or an AI's
answer. The button that shows it is **Get in**.
_Avoid_: PIN (a Person's own), access code, tonight's code

### Guest

(stage 181, ADRs 2410 to 2413)

A Person a member brings: to a class, to a room the member booked, or for a visit. Each time is one
**guest visit** (`core_guest_visit`). They have a link of their own for it, come in while the member is there,
and count as the same Person whoever brings them. Settings → Guests holds the rules.
_Avoid_: plus one, buddy, visitor (somebody not signed in); a guest at an event has a ticket (stage 183)

### Referral

(stage 189, ADR 2490)

One friend tied to the one member whose link they used first (`core_referral`), with what both were promised that
day. The friend joins, stays long enough, and then each gets a **reward** (`core_reward`): money off the
next payment, free time, credit, a visit to give away or a gift. Settings → Rewards holds the choices.
_Avoid_: referral code (it is a link), affiliate, points

### Milestone

(stage 189, ADR 2492)

A number of visits, or years as a member, somebody reached (`core_milestone`). They always hear it; a **shout-out** on Home
names only somebody who said yes to those, and never anybody under 18.
_Avoid_: badge, streak, achievement; a milestone in a program or a job is something else

### Perk

(stage 189, ADR 2493)

An offer from another business that members can use: a code, or "Show this".
_Avoid_: offer (a price the business itself gives, stage 34), partner deal

### Linked door

(stage 190, ADRs 2500 and 2503)

A door that opens by itself for a person who may come in (`core_linked_door`), through the business's lock
company. It is at a location, may lead to a room, and is for everyone who can come in, some plans, people
booked in its room, or people staff add. Off until a person says that people can always get out. The host
can open one and can't lock one. Never opened by an AI.
_Avoid_: smart lock, access point, turnstile, door (alone, in code: a sandbox's way in, above)

### Door key

(stage 190, ADR 2502)

What a person holds that opens a linked door by itself (`core_door_key`): a card or fob, or a code of their
own. People read "card", "fob" or "your own code". It is given, and **stopped** when it is lost or replaced.
_Avoid_: credential, token, access card, key (alone, to a person)

### Door list

(stage 190, ADR 2501)

What a linked door is told ahead: who may come in, when, with what (`core_door_entry`), so that it works
with no internet. Worked out from "may they come in now", never by rules of its own.
_Avoid_: access list, permissions, whitelist

### Health check

(stage 177)

What a yes on a health question opens when the business chose that it holds (`core_health_check`, ADR
2370): somebody on the staff has to read it, or a **doctor's letter**, before the person can book or come
in; or it holds for a number of days. Staff also start one for somebody hurt there. It ends with a
**decision**: OK to train, OK with limits, or ask for more. While it is open the person is on hold, and
only they read why. Off until a human admin turns it on.
_Avoid_: medical clearance, screening, review (the pack), health flag

### Health note

(stages 44 and 177)

What a coach is told of somebody's health: a mark beside the name on a class list, and the **line for
coaches** the people who read health answers wrote, such as "No jumping until 1 May". Never an answer.
_Avoid_: medical note, condition

### Booking limit

(stage 146)

What one person can book, when it is not everything their membership covers: only some things, only
some hours, until a day (`core_person_limit`, ADR 2063). Set on their page as "What they can book".
_Avoid_: restriction (a practitioner's, below), quota, cap

### Practitioner

(stage 43, proposed)

An outside person the business invited (a physiotherapist, a dietitian), with a **discipline** (a
label) and a **practice** (the outside business they work for). A fourth kind of caller beside
staff, customers and the public, with their own account and sign-in: they reach only their live
clients, and of those only what they wrote. Never a staff role or a grant on a Person. One human may
also hold a staff account and a customer account; the three never combine.
_Avoid_: external staff, partner, provider, therapist account

### Care link

and **Consent** (stage 43, proposed)

A client's agreement that one practitioner may work with them (`core_care_link`), asked by the
practitioner and agreed by the client themselves on the website or in the app; the consent records
the words shown, when and how. Live until the client, the practitioner or staff end it, and then it
stops at once. **Sharing** is the client's choice that one practitioner may read another's work for
them, one way, read only.
_Avoid_: referral, permission, access grant

### Practitioner work

(authored rows, stage 43, proposed)

Records a practitioner wrote, marked by the host with their **author**. Never in the `rec_*` views,
so never in SQL, dashboards, exports, search or the assistant; staff see on screen only what the
object says (restrictions, the rehab exercise list without notes) and cannot change it.

### Restriction

(Care, stage 43, proposed)

Something the coach must avoid or know about a client, from a practitioner: "no overhead pressing
for 6 weeks", or, as a **note for the coach**, "cutting weight for a competition". Coaches see it
and are told when one is added or lifted.

### Rehab program

and **Habits program** (Programs kinds, stage 43, proposed)

A practitioner's program for their clients, logged like training: exercises with sets, or habits and
check-ins ticked off or given an amount. Coaches see a rehab program's exercise list; a habits
program is the practitioner's and the client's only.

### Nutrition plan

(Care, stage 43, proposed)

A dietitian's targets, meals and guidance for one client, published for the client to read. Not seen
by staff.

### Practitioner note

(Care, stage 43, proposed)

A practitioner's own working note about a client. Read by its author only: not the client's screen,
not shared, never staff.

### Agreement document

(a **document**; stage 44, built in step 1)

Something a business asks people to agree to: its terms, a waiver, health questions, a parent's
consent. Its **kind** is a label fixed when it is made (`terms`, `waiver`, `health`, `guardian`,
`other`, and later the platform's `care`); only `health` changes how it works. Its **working copy**
(the draft the editor changes) holds the title, body, tick label, how a person agrees (tick and type
their name, or draw a signature), who agrees (the participant or the payer), for whom (everyone, or
dependants only) and a health form's questions, so none of them change until a person publishes. It
is a draft until first published, then live; **retired** is final. The business writes every word;
the platform ships no legal wording. Core tables, not records: in no `rec_*` view (ADR 0640).
_Avoid_: form (stage 29's), contract (what the law may make of it), template

### Version

(of an agreement document; stage 44, built in step 1)

One published wording of a document, numbered and kept for good: the database refuses any update or
deletion of it, by anyone. Published only by a person with `agreements:manage`, from the working
copy they reviewed (the hash of every term, and its rev), as a **small change** (earlier acceptances still count) or **agree
again** (they stop counting, so the next booking or purchase asks), now or from a date; the newest
one in effect is **current**. A published version is never withdrawn. An AI may draft the working
copy and can never publish, attach or retire, not even by asking. Every publish, attach, detach and
retire bumps one counter (`core_agreement_rev`) that the guard at commit reads. Not a record's
version (`core_publish_version`).

### Agreement point

(the `agreements` behaviour; stage 44: declared and attached in step 1,

`agreementsDue` and its guard in step 2, asked at checkout, subscription start and booking in
step 3)
A place a pack says agreement may be needed: buying a membership or a pass, making a booking,
buying a ticket or a course, a care link. A person with `agreements:manage` **attaches** published
documents to points; nothing is needed anywhere by default (ADR 0641). The host asks one question, `agreementsDue`, when an order or a
subscription starts and when a record enters a declared state, and the write's batch carries a guard
that fails if any document changed since. The host's own moves (a promotion, a paid drop-in booked)
are never checked. Shipped points: `membership` (a plan, a pass type, a pass given by hand),
`booking`, `event` (a ticket type, a ticket made by hand) and `course` (a course, a bundle, a
course plan, an enrolment staff give; the courses import's students are moving over and are not
asked).
_Avoid_: requirement (alone), gate (the approval gate)

### Acceptance

(stage 44: by a customer, a guardian and from paper built in step 2; a guest's

built in step 3, at the desk from step 6)
One record that a person agreed to one version of a document: by themselves, by a **guardian** for
a dependant, by a **guest** with their order (the Person's from the verified payment), or **recorded
from paper** by a person on the staff (shown as that, never as the member's own), or **at the desk**
on the business's tablet in a session a person on the staff started (the member's own, shown as
"agreed in person on the business's device"), or **by a quote's link** (stage 35 step 6: the quote's
customer accepting its terms, channel `link`, with the quote as shown as its context, ADR 0736). It
holds the version and the hash of what was shown,
who, how (typed, drawn, paper) and when; never the device or internet address. Nobody can change it:
the database refuses every statement but setting its Person (settlement, merge) and clearing who
it names (erase), ADR 0642. A drawn **signature** is kept as its strokes. It is
**current** while its version is at or after the document's last "agree again" (and, for health,
within its ask-again months); a document is **due** for a Person at a point where it is attached and
they have no current acceptance of it. The person is emailed a **copy** with the **signed PDF**,
built from the stored version, never kept as a file. A person agrees on the **Agree** block (web
and app, step 5): after sign-in on **Before you go on**, inline when the host refuses a purchase or
a booking with what is due (the **agreement step**), and from **My agreements**.
_Avoid_: consent (stage 43's care link word, which becomes an acceptance), signature (one way to
accept), sign-off

### Lasts

, **part** and **witness** (of an agreement document; stage 178)

Rules kept beside a document, changed without a new version (ADR 2380). **Lasts** is how many months a
signature counts for; the acceptance keeps its last day. A **part** is a document signed together with
another, for a location's extra words. A **witness** is the staff account that saw somebody
else sign; only what is signed after a business asks for one waits for it.
_Avoid_: expiry (alone), addendum, countersign

### Guest link

(stage 178)

An emailed link that lets one adult with no account read and sign what is due for them, once, within
two weeks. Their acceptance is their own, on the `link` channel (ADR 2381).
_Avoid_: magic link (that signs somebody in)

### Photo answers

(stage 178)

Yes or no to photos of a person in the business's app, and to photos in ads and social media. Two
questions, never part of a waiver; every answer is kept with its date (ADR 2382).
_Avoid_: photo waiver, media release

### Emergency contact

and **care details** (stage 178)

Whom to call for a person; and for a child, allergies, medicine and who can collect them, in the
parent's words. Read one person at a time, each read recorded; care details by the staff of a class
the child is on, and by staff with `agreements:health` (ADR 2383).
_Avoid_: next of kin, medical notes (the health form's answers)

### Copy

and **signed PDF** (of an acceptance; stage 44, built in step 4)

The **copy** is the email the host sends, as its own mail, to whoever agreed, once per acceptance:
at once when a person agrees (to their sign-in address; a guardian gets the copy of what they
agreed for a child), when a guest's purchase settles (to the address it was bought with), and for
a paper form only when staff press "Email a copy" (to the Person's own address; for a child's
form, never to the child but to the linked parent or guardian staff pick, at the address the host
holds for them, ADR 0648). The address is
always the host's record, never a caller's, and no AI composes, sends, redirects or reads it
(ADR 0645). The **signed PDF** is the version's words and the record of the acceptance (who, how,
when, the name typed, the signature drawn), attached to the copy as `agreement.pdf` and downloaded
by the person, their guardian or staff; made on demand by one PDF writer, so a download and the
attachment are the same bytes for the same values. A health form's copy says the answers are in
the app (decision 21); a download shows them only to the person, their guardian and staff with
`agreements:health`. The **blank PDF** of a version is the form staff print for paper.
_Avoid_: receipt, certificate, attachment (alone)

### Record point

and **acceptance of a record** (stage 39 step 4, ADR 0753)

An agreement point asked for each record, not once per person: approving a variation
(`variation`), signing a job off (`signoff`). The record's customer accepts exactly what they were
shown: the acceptance keeps its **fingerprint** (SHA-256 of what was shown) and the **snapshot**
itself, with the version of the business's wording at the point (none for the office's record),
who, how and the **channel** (on the business's phone, the customer's link, their account, or
recorded by the office on the customer's word, shown as the office's). It is refused when what was
shown changed since (`changed`), sets the record's facts in the same write, and sends the customer
a copy. Nobody changes it. Once a record has one, what it covers is **held**: the database refuses
every writer a change to it (voiding an approved line stays possible).
_Avoid_: approval (alone: the approval gate's), sign-off (alone: one of the two)

### Hand-over page

(stage 39 step 4, ADR 0753)

The page on the desk origin (`/accept`) a person on the staff starts for one record, to hand the
business's phone to the customer (or show as a QR code): its link opens once, within 15 minutes,
and starting another for the record ends it. It holds no staff sign-in and asks "Are you
[customer]?" before an approval. Not the desk session (a tablet's, ADR 0649).
_Avoid_: handoff, kiosk, desk session

### Kept acceptance

and **retention** (stage 44, built in step 8)

When a Person is erased, their health answers and minor mark go at once; each of their acceptances
is **kept**, detached from them (no Person, no account, `erased_at` set), as the business's
evidence, until the **retention** period ends (`agreement_retention`, years from the erase, default
7, a human admin's setting), when the daily **purge** deletes it. A guardian's erase clears their
name, signature and account from a child's acceptance, which is kept the same way, and the child
is due again. Only staff with `agreements:manage` find a kept one (by the address or the name it
holds) and open it, and they may put it **on hold** for a dispute or a claim, which the purge
passes by. The email gatekeeper's record of its copy is **scrubbed** (ADR 0646).
_Avoid_: archived, anonymised (the name typed and the signature are kept), deleted (until the
purge)

### Health form

and **health answers** (stage 44, built in step 2)

A `health` document's yes or no questions, a note if yes, and a person's answers. Health
information: kept apart from every staff bulk path and every AI actor, read on screen only by
staff with `agreements:health` (each read audited) and by whoever gave them: the person for
themselves, a parent or guardian for their child (ADR 0643; not by the child or another guardian).
A coach's class list shows only a **health note** mark beside a name whose current health form has
a yes.

### Agreement step

and **Before you go on** (stage 44, built in step 5)

The **agreement step** is what a block that buys or books shows when the host refuses the call with
`agreements_due`: each document it named, in turn, before "Pay", "Book", "Buy", "Join" or
"Subscribe" is tried again (in Bookings, Memberships, Ticketing and Courses). A member's are recorded as they agree (for a child, by their parent); a visitor's are kept
in the screen's memory only until the buying call, which carries them. **Before you go on** is the
screen after sign-in that walks through everything due for the member and each child; "Not now"
goes on. Neither decides anything: what is due, for whom, and whether the purchase may go ahead are
the host's answers.
_Avoid_: checkout gate, consent screen

### Minor

(for agreements; stage 44, built in step 2)

A Person who is a **child** (by their date of birth where one is held, ADR 2040; else a dependant of
a live family link), or whom staff have marked as a minor (`agreement.setMinor`, a person with `people:link`). Only a guardian's
acceptance or a paper form counts for them, never their own, and the database refuses their own.

### Ask

(a parent or guardian to agree; stage 44, ADR 1900)

A minor's own request, from the agreement step, that whoever is linked to them agrees to what is due
(`me.agreements.ask`). The host emails every linked parent or guardian and tells the minor once,
when none of it is due any more. It agrees to nothing and holds no place. With nobody linked they
ask the business to link one (`me.agreements.askBusiness`).
_Avoid_: invitation, request for consent

### Words for a parent

(stage 44, ADR 1900)

A second wording of a document's tick label and of each health question, shown to a parent or
guardian, with `{name}` where the child's first name goes. Part of the published version. With none
written, "About Mia:" comes before the business's own words.

### Desk signing session

(stage 44, built in step 6: ADR 0649)

A short session a person on the staff (`agreements:desk`: admins, and anyone granted it, a coach
with a fixed role included) starts, from their own signed-in account, for one named Person (and
the live children they sign for) on the enrolled tablet they choose: a one-time 8-character code,
good for 2 minutes, opens it only on that device. The tablet is signed in as nobody, uses the desk
origin, shows only that Person's due documents, and is refused on limits the host keeps (3 minutes
idle, 20 in all). An acceptance made in it is the member's own (`channel: "desk"`), naming the
session; the record says "Agreed at the desk on the device enrolled as [name] by [admin] on
[date]; session started by [staff] at [time]", never "in person".
_Avoid_: kiosk (a standing sign-in on a shared device, which this is not)

### Enrolled device

(stage 51 step 1, built with stage 44 step 6: ADR 0780)

A tablet or other browser a human admin enrolled as the business's own (`core_device`), for one
**use**: desk signing, a **device role** a pack declares (stage 51's check-in tablet: the role
and its calls are built, Bookings' role and the tablet's screen are not yet), or a till (stage 50,
not built yet). It holds one credential, a cookie on the desk origin
that alone opens almost nothing, rotated at least daily (and on every signing claim): the next
one is issued and the current one stays good until the device presents it, then the old one is
accepted 60 seconds more; a credential rotated away and used later revokes it as a clone, and 30
days unused lapse it. Every admin is told when one is enrolled, changed or revoked (Settings, Devices).
Not a **Device session**, which is a person's own app sign-in.
_Avoid_: kiosk, terminal, registered device

### Device role

(stage 51 step 2: ADR 0781)

What a pack lets an **enrolled device** do with no person signed in (`deviceRoles` in its
manifest, held as `core_device.role`, `<pack>.<role>`): exactly the pack's tools open to the
`device` audience whose permission the role lists, and `device.heartbeat`, decided by the
pipeline from the device's credential on every call. Its tools see `ctx.caller` as `{ kind:
"device", deviceId, name }` and run as the extension. Only a shipped pack declares one. Not a
**Pack role**, which a staff account holds.
_Avoid_: kiosk role, device account

### Paired screen

(stage 83 step 4: ADRs 1030 and 1032)

An **enrolled device** of use `screen`: a TV on the business's wall, paired by the 6-character
code its page shows at the desk origin's `/screen` (an admin types it with a name, `screen.pair`),
then holding the device credential as any enrolled device does. It shows one **Screen view** at a
time (`showing`: the view and its arguments), which staff with `screens:control` set
(`screen.show`) or, for a view about no one person, the screen itself from its remote
(`screen.select`). It reads only that view, with exactly those arguments. Not a **Screen** (a
pack's staff screen in the admin).
_Avoid_: TV (in code and docs), display, signage (the pack's id, not the screen), kiosk

### Screen view

(stage 83 step 4: ADR 1032)

What a **Paired screen** can show, declared by a shipped pack (`screenViews`): a label, a web
block of the pack that draws it, and a read tool of the pack open to `device` only, whose input is
the view's arguments. `selfSelect` lets the screen choose it itself, and is refused on a view whose
read names a person.
_Avoid_: slide (one of the Signage pack's records), channel

### Slide

(stage 83 step 5: ADR 1032's note of 2026-12-09)

A record of the Signage pack (`signage.slide`): HTML for a 1920 by 1080 frame, on or off, its place
in the turn, its first and last days and how long it stays up. Its HTML is checked on every write
(no script, event attribute, `javascript:` link, frame or form, picture from outside the media
library or font from outside Google Fonts) and drawn on a **Paired screen** in a sandboxed frame
under a content security policy, never in the screen's page.
_Avoid_: page, post, banner

### Signage

(stage 83 step 5)

The general pack of a business's screens: slides, the menu, message, timer, slides and clock views,
the page a **Paired screen** draws (its `screenPage`) and the Screens place's control. Its id is
`signage` because `screens` is a core permission namespace.
_Avoid_: the Screens pack

### Desk origin

(stage 44 step 6: ADR 0649)

The host's second hostname, `desk.` before its name (`DESK_HOSTNAME`, set by `cos deploy` on a
custom domain), served by the same Worker: the enrolled tablet's two pages (`/desk`, `/enrol`), a
**Paired screen**'s page (`/screen`) and their calls (`/api/desk/*`), and nothing else, while the staff origin serves none of them. Its
cookies are its own, every call checks `Origin`, and a call with a staff session is refused. A
deployment without the hostname has no desk signing and no enrolled devices.
_Avoid_: kiosk mode, desk mode on the staff origin

### Cooling off

(stage 44, built in step 7: ADR 0647)

The days (a Memberships setting, `coolingOffDays`; 0, the default, turns it off; a person's to
change) in which a **new member** (a membership started here, not one moving over with a
continuation offer, not a pass) may end their membership at once for a full refund of every period
they paid for the period, whatever they used. The window runs from the provider-confirmed start to
the end of the last day in the business's time zone; the days are those in force when they joined,
for good; once per member. An ask made inside the window opens it until a **deadline** seven days
later; while it is open any end of the membership is the cooling off's, and what is **owed** is
every order paid up to the window's end or after the ask and up to the end, each waiting for a
person with `orders:refund`. At the deadline an open one that has not ended **lapses** (owing
nothing as cooled off; the ordinary cancel works again; staff may **finish** it, for the window's
payments only, once the payment provider confirms the membership ended). The bookings ahead it paid for are cancelled as the business's. Nothing is offered in a free trial (nothing
paid: the ordinary cancel ends it). What the law asks is the business's to confirm.
_Avoid_: trial (a plan's free first days), grace period, cancellation (which ends it at the
period's end, with no refund)

### Shift

(the `staffed` behaviour; stage 45, built in step 2: ADR 0621)

A time someone works: a class (its coach works it) or a **duty shift** (cleaning, opening up), with
at most one staff account on it. **Covered** when it has a person, **uncovered** when it has none.
A record declares `staffed` to be one. One person's shifts never overlap: a **double-booking** is
refused by the database, for every actor. Each live, covered shift whose person has an account
holds a **time claim** (its own time, never preparation or pack-down, widened by its **buffer**
when its kind keeps one). A write of a shift answers its **warnings** (away, not qualified,
uncovered), which never refuse it (ADR 0622). A shift may take its times from another record
(**times that follow**, `staffed.timesFrom`, ADR 0751): a crew place has its visit's start, end,
zone and kind, copied by the host, so it moves with its visit, and a move that would put anyone on
two shifts at once fails whole.
_Avoid_: session, slot, booking

### Thing

and **`occupies`** (stage 49, built in step 2: ADR 0765)

A **thing** is what a record takes for its time: a room, a chair, a hall. A record that declares
`occupies` takes its thing while it is live, and the database refuses a second live record on the
same thing at an overlapping time, whatever kind of record (a class and, later, an appointment in
one private room): the room is **taken** (`room_taken`), and the refusal never says by what. Only
things marked **one booking at a time** (Bookings' room's `exclusive`) or open to customers
(`bookable`) are claimed; a shared floor never is. A **buffer** (minutes kept free before or after)
enters the claim. One occupant at a time, but for a room booked **by the place**.
_Avoid_: reservation, slot

### Room booking

, **by the place** and **share** (Bookings; stage 158, ADRs 2180 to 2183)

A **room booking** is a room one person has for a time, booked by them or at the desk: a sauna, a court.
A room is booked **whole**, or **by the place**: people who booked separately are in it together, each
booking taking a **share** (so many people) of the most it fits, counted at every moment. Customers book
it on its **free times**, inside its hours and its own limits (days ahead, so many a day and a week, two
in a row or not); staff are asked first and may pass them. A plan may include it, counted apart from
classes; anything else is paid at the business or by card in the app. A **blocked time** is one staff keep for something else.
_Avoid_: hire (an outsider's, stage 57), reservation, spot

### Used in person

and **saved card** (stage 171, ADRs 2310 to 2312)

What is sold is **used in person** (a room, a class at the gym, a pass) or **online** (a course), as its
object says (`sellable.usedIn`); saying nothing is online. Only the first is paid for in the phone app. A
**saved card** is the card a customer already gave the business for a plan, kept by the payment provider and
charged once for an amount they were shown.
_Avoid_: physical goods, wallet, card on file

### Room calendar

and **provisional** (stage 57, built in step 1: ADR 0844)

The **room calendar** is every claim on the business's rooms in a range, whatever takes them (a
class, an appointment, a hire, an event, a block), read from the one claim by a pack's tool
(`rooms.week`, and `rooms.check` for one room at one time). Each shows its kind, a **title** its
object declares (an appointment's service, never its client), its times with set-up and
pack-down, and whether it is **provisional**: held, not yet firm (a hire before its deposit). A
provisional claim refuses a clash as a firm one does. Someone on a fixed role sees only that a
room is taken, and when. Nobody's name and no money are on it.
_Avoid_: availability (Venue hire's tool over it), schedule, timetable (the classes')

### Buffer

(stage 49, built in step 1: ADR 0760)

The gap a kind of session keeps before or after itself (15 minutes after a personal training
session). It is part of the provider's time claim, so nothing else of theirs is booked in it, but
never part of the session's own times or of pay. Classes keep none: two classes back to back are
fine. A session's provider must have an account; a profile with none is never booked for one.
_Avoid_: margin (the code's word), padding, slot

### Usual hours

(the Rostering pack; stage 104 step 8, ADR 1389)

When a person works each week, for a business whose people work the same hours every week: lines
of some weekdays, a start, a length and an unpaid break, changed from a date. Kept as the
person's weekly **open hours** in the host, so they say when someone is at work and claim
nobody's time: a visit or a shift is booked inside them. An **exception** is one day with hours
of its own in place of the usual ones, that day only. A **day not worked** can
carry a reason (TAFE, training, RDO); hours on it warn first and can go ahead. Not a **Roster**,
which is the shifts themselves, and not **time off**, which is dated.

### Roster

(stage 45, built in step 4: ADR 0626)

Every shift in a range, with who works each (`staffing.week`, through Rostering's `week` and
`mine`): never a class's bookings, places or members. A **rosterer** may roster others: an admin,
or an account granted `rostering:manage` (restricted, ADR 0625); a rosterer is told what changes the
roster (takes, lapses, leave over shifts, a shift just left uncovered, the daily list of uncovered
shifts; ADR 0624) and sees each shift's warnings. With Rostering installed, only a rosterer says who
works a shift, by any path; anyone else offers their own. The **pattern** is its regular week (a class
series' coach, a duty series' person); an **exception** is one date changed from it, and only that
field leaves the series (a field exception, built: ADR 0620). Not Bookings' tool `roster`, which is
a class's list. Its screens (step 7, ADR 0629) are Rostering's blocks: the **week grid** (read only
for the team; a rosterer's shift opens **assign**: who could take it first, from the host's
`candidates`), the regular week (**patterns**), **qualifications**, everyone's time off and **pay**
on the web; **my shifts**, **offered to me**, **my availability**, **my calendar** and the roster day by day on the
web and in the app. A screen asks the host who is reading (`me`: whether they roster, whether they
handle pay) and shows only what that allows. A **role client with grants** is a mobile app's
client for a pack role that also holds the tools a grant opens (a coach with `rostering:roster`).
_Avoid_: rota, schedule (an automation's trigger), timetable (the members' classes)

### Duty

(Rostering; stage 45, built in step 4: ADR 0626)

A kind of work that is not a class (Cleaning, Open up), done in **duty shifts** made by a **duty
series** (`recurring`, as far ahead as the duty horizon setting) with its regular person. The
**team role** (`rostering.team`) is for someone rostered with no other access, such as a cleaner:
the roster, their own shifts, offers and takes, their time off, nothing else. Duties and who works
them move in with `cos rostering import` (a dry run unless `--apply`; the host's clash check names
every date that would put someone on two shifts at once).
_Avoid_: task (a base record), job

### Qualified

and **Unavailable** (stage 45, built in step 3: ADRs 0622 and 0623)

A staff member is **qualified** for a kind of shift (a class type, a duty) when a rosterer says they
may do it (`staffing.qualify`); only the qualified may take an offered shift, and rostering anyone
else is a warning. **Unavailable** (away) is a time they said they cannot work (`staffing.away`,
`staffing.back`): one-off (leave) or **regular** (every Wednesday afternoon). Both are host tables
keyed by the staff account, in no `rec_*` view; whether someone is away is known only to them and
to rosterers. A person is **eligible** for a shift when they are qualified, free and not away.
Once the business has a leave type, leave is asked for (below) and a person says other or regular
time off here; approved leave is written here as unavailability.
_Avoid_: skill, certification, availability (say when they are away)

### Certificate

(stage 186: [ADR 2460](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2460-certificates-staff-hold-and-work-that-needs-them.md))

A paper a member of staff holds, with a number, a photo or file, and dates: first aid, a working with
children check. The business keeps the list it **asks for**, each **needed** or nice to have, by role or
by kind of work (a class type, a duty). One **counts** once somebody else has checked it, for a shift it
covers whole. A needed one that is missing or out of date is a warning, or the person can't be put on that
work, as the business sets. Its holder and whoever rosters read it; a customer reads only the name of one
the holder chose to show. Not a **qualification**, which says a person may do a kind of work and has no
end date.
_Avoid_: qualification, licence (unless it is one), document

### Coach's page

(stage 186: [ADR 2462](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2462-a-page-about-each-coach.md))

What members and visitors read about one coach: photo, a few words, what they teach, the certificates
they show, their next classes, and booking a one to one. The coach writes the words on **My page**; the
business sets the photo and the name, and may check the words first.
_Avoid_: bio page, trainer profile

### Leave

and **Leave balance** (stage 58, built in step 4: ADR 0853)

**Leave** is approved time off of a **leave type** the business sets (annual, personal, unpaid:
none ship), counted in hours or days. A **leave request** asks for it, for whole days or part of
one day; the host proposes each date's amount from the person's roster, they or the approver may
change it, and an approver (whoever rosters, never for their own) approves or declines it. Approved,
the person is unavailable then, is taken off the shifts it covers that have not started, and each
is offered; cancelling it gives the balance back and puts nobody back on a shift. A **balance** is
what the business says a person has of a type: the sum of a ledger of entries a pay holder sets or
adjusts and the leave approved; the host never accrues. A person sees their own requests and
balances, approvers and pay holders everyone's, other staff nothing; never an assistant.
_Avoid_: entitlement, accrual, time-off request (say leave request), holiday (say the type's name)

### Open hours

(stage 49, built in step 3: ADR 0762)

When someone takes appointments: **weekly** (every Monday 09:00 to 12:00, in local time, from a
date and until one; 22:00 to 06:00 runs overnight) or **extra** hours on a date, each for every
kind of session or for some only (assessments on Saturdays). Set by the person or a rosterer
(`staffing.hours.set`), kept by the host in no `rec_*` view, removed when they leave. A time they
are not open is time off (unavailable), never a "closed" entry.
_Avoid_: availability, slot, schedule (say open hours)

### Free time

(stage 49, built in step 4: ADRs 0762 and 0763)

A start time at which a session of a service can be booked now, with whoever is free then: inside
a qualified provider's open hours for the whole session, not over their time off or another of
their shifts (buffers included), with one of the service's rooms free, on no closure, not over
the client's own sessions, on the service's step (every 30 minutes by default, from local
midnight) and, for a customer or a visitor, inside the booking window. Worked out by the host
when asked (`staffing.free`), never stored; it never says why a time is not free. A customer's
or visitor's booking must be on one (**the customer's check**, refused `not_free_time`); staff
may book outside open hours or over the client's own, warned (`outside_hours`, `client_busy`),
never over a clash.
_Avoid_: slot, availability, opening

### Service

, **Appointment** and **Provider** (Bookings; stage 49, built in step 5: ADR 0764)

A **service** is a kind of one-to-one session the business offers (Personal training, 60 minutes):
its length, its buffer, the rooms it may use (in order), its step and its booking rules where they
differ from the organisation's. Who gives it is a qualification, never a list on the service. An
**appointment** is one booked session: a client (a Person), a **provider** (the coach profile
of whoever gives it, holding a staff account), a service, a start and an end, and the room it
takes (the first of the service's rooms free then, chosen by the host when staff name none). It is
its provider's shift, so the one claim keeps a coach off a class, a duty and another appointment at
once. Booked, it spends a session of a pass or membership that **pays for sessions** and covers
the service (a class pass never does), or it is **paid at the desk**; a cancel before **late from**
(24 hours by default) gives the session back; a **late cancel** and a **no-show** keep it, with no
fee, until a person **excuses** it. The business cancelling it (**cancelled by us**) gives it back.
Staff book, move, mark and reassign any of them. A gym's words for one are a **one to one**: members
book, move and cancel their own once a person has opened that service to them (stage 152, ADR 2123).
_Avoid_: slot, reservation, class (a group's), a bare "session" where Programs' is meant

### Length

(of a service, stage 152, ADR 2120)

One of the ways a service may be booked: minutes, a price and how many sessions of a pass it uses. A
service's own length is the first; each other one is a record (`bookings.servicelength`). A booking
keeps the minutes, price and sessions it was made with.
_Avoid_: duration, option, variant

### Owed

(a spender's, stage 152, ADR 2120)

Booked now and paid on the day: it spends nothing and keeps the host's price as what is owed. Allowed
only where the business says that service may be (**pay at the gym**, off until it is turned on).
Unlike **paid another way**, a customer may ask for it.
_Avoid_: unpaid, on account, invoice

### Weekly time

(a one to one's, stage 174, ADR 2341)

A day and time a coach keeps for one client every week (`bookings.weeklytime`): nobody else can book it, and
each week is booked as its booking opens. A week that can't be is **left out**, and the client is told.
_Avoid_: standing appointment, recurring booking, a **weekly booking** (a member's place in a class)

### Free session

(stage 174, ADR 2342)

One session a client has because the business cancelled theirs late (`bookings.freesession`).
_Avoid_: credit, make-up, **free one** (a late cancel that costs nothing)

### Your coach

(stage 174, ADR 2344)

Who somebody mostly sees, set by staff (`bookings.clientcoach`). It shows the coach nothing more. A person may
ask for one, or for a different one, which the coach asked about is never shown (`bookings.coachask`).
_Avoid_: owner, assigned trainer, account manager

### Stand-in

(for a one to one, stage 174, ADR 2346)

Somebody free then who gives that service and takes a booking for a coach who is away. The client may say no
for free. For a class it is Rostering's **cover**.
_Avoid_: substitute, replacement

### Review

(a one to one's, stage 174, ADR 2347)

A one to one due every so many weeks for people on chosen plans.
_Avoid_: check-in (at the door, or a coach's weekly questions), the **Reviews** pack's (what customers write)

### Offer

and **Take** (stage 45, built in step 3: ADR 0623)

A shift's person **offers** it (or a rosterer offers an uncovered one), to everyone eligible or to
one named person; a qualified, free person **takes** it, with nobody approving, and rosterers are
told. Exactly one take succeeds, decided by the database. Until it is taken the shift is the
offerer's; at the **cut-off** (1 hour before by default, Rostering's setting) the offer **lapses**. An offer
is **withdrawn** by its offerer or a rosterer, and **cancelled** by the host when the shift goes to
someone else, is cancelled, removed, or its person leaves. A person's own act: never an assistant's.
_Avoid_: swap request, trade, bid

### Calendar feed

(stage 45, built in step 5: ADR 0628)

A private address, made of a revocable token, that a staff member's phone calendar subscribes to:
their own shifts only (each its kind of work, place and times), nothing of members or other staff.
The address is a secret shown once to the person who makes it, and kept only as a hash; it stops
working when they rotate or revoke it, an admin revokes it, they are deactivated, or they lose the
pack's permission. The format is the **calendar writer** (`@composable-os/calendar-file`, its code in the SDK), which
the booking email's calendar file shares.
_Avoid_: calendar sync, invite (the booking email's calendar file)

### Customer calendar feed

and **Calendar entry** (stage 62, built in step 1: ADRs 0890, 0891)

The same kind of private address for a customer account: their own live bookings, and those of the
children they are a live guardian of (each prefixed with the child's first name), from 14 days back
to 120 days ahead, each with its public name, place and times, nothing of anyone else. Made only by
the customer, in My account; revoked by them or by staff, and when the account is disabled, deleted
or erased. Both feeds share one **feed module** (token, hash, limits, headers, the one 404), but
keep their tokens apart. Which records appear is a pack's **calendar entry** (`calendarEntry` on an
object with a customer): its start, end, title and place as paths the customer may read, and the
states in which a record shows; shipped packs only. Bookings declares it on a class booking (the
class type's name, the room) and Ticketing on a ticket (the event's name, the venue), since stage
62 step 2, and Bookings on an appointment since stage 142. The business may turn the names off (`calendarNames` in the customer settings): every
event is then "Booking at" the business, with its time and place.
**The customer's calendar** (stage 142, ADR 2020) is the same entries in their own app and account,
from one read (`me.calendar`): every pack's, theirs and their children's, in time order, each with a word
for where it stands (booked, waiting, to pay, came, missed, cancelled, called off). It also holds what the
feed leaves out: a place waited for, a booking to pay and the past.
_Avoid_: calendar sync (nothing is written into anyone's calendar), subscription (a paid plan)

### Counted for pay

and **Pay period** (stage 45, built in step 6: ADR 0627)

A staff member is counted **by time**, **by class** or not at all, from a date (no basis: not
counted). A **pay period** (weekly, fortnightly by default, or monthly; Rostering's setting) totals,
per counted person and kind of work, the shifts and the minutes of the live shifts whose local start
date is in it, with a kind's set-up and pack-down minutes, and a shift **marked not worked**
counting nothing; each line shows its **evidence** (the class list taken, and by whom). A **locked**
period's lines never change, and neither do the shifts inside it, until it is **reopened** (with
why); locking again makes a new version. It is exported as CSV for payroll. No rates or amounts.
Read only with `rostering:pay` (admins and by grant), by a person, never an assistant. Each staff
member also sees **their own** totals and lines for a period (Rostering's `myPay`, the owner's
decision of 2026-11-24): the same figures, nothing about anyone else, never through an assistant.
**From recorded hours** (stage 58 step 3, ADR 0852): from a date the business sets (Rostering's
"Pay counts recorded hours from", empty by default), a person counted by time is paid from their
approved time entries: a shift with approved entries counts their minutes less breaks (no set-up or
pack-down added), a shift with none counts its rostered time and is flagged **not recorded**, and
an approved entry with no shift (a job, other work) is a line of its own. Each line says its
**source** (the roster or entries). Every approved leave day is a **leave line**, in its own section
and in no total. A period is not locked while an entry or a leave request in it waits; after the
lock they never change.
_Avoid_: payroll, wages; timesheet (a person's time entries in a period, below, not the period)

### Time entry

, **Timesheet** and **Worked on** (stage 58, built in steps 1, 2, 5 and 7: ADRs 0850, 0851)

A **time entry** is one stretch of time a staff member worked: a start and a finish, unpaid break
minutes they entered, against one of their own shifts, a job (a record whose object declares
**`workedOn`**: time can be recorded against it) or nothing (**other work**). **Clocked** when they
start and finish it (the host's clock, never the phone's); **entered** when typed afterwards (up to
14 days back, never in a locked pay period). It is **open** while clocked in, then **waiting** for
an **approver** (someone who rosters, never for their own), **approved** (as it is, or **approved
changed**, the recorded times kept beside) or **rejected** (with why; the person corrects it and it
waits again). One that **matches** its shift (starts and finishes within the **tolerance**, 5
minutes by default) is approved by the host and says so; time with no shift always waits. An
approved entry may be **reopened** while its pay period is open. A **difference** is where an
entry and the roster disagree: started or finished early or late, **not recorded** (a past shift of
someone counted by time with nothing recorded), **unrostered** (time with no shift). Left open long after its shift
ends, it is marked **finish missing** and its person told; no finish is invented. Two entries of
one person never overlap, refused by the database. A person's **timesheet** for a pay period is
their time entries in it: a view, not a record. A job keeps no hours of its own: its time is the
entries against it, and against each crew place whose visit's job it is (**part of**), read by
whoever holds the job's **readers** permission. A job on stages takes time while its stage is open.
Where no Rostering is installed, those readers are its approvers, and time is recorded against jobs
only. Personal: in no `rec_*` view, read and changed by the person, never an AI.
Recorded once the business switches it on (Rostering's **records time** setting); every morning
from 07:00 each approver is told in one notice how many entries wait.
_Avoid_: shift (the plan, not what was worked), clock-in record, time spent

### Checklist

(stage 45, built in step 4b: ADR 0650)

A list of steps a business writes once (a close-down clean, opening up): a **template**, in
Settings → Your business → Checklists, each step required or not and maybe asking for a note. A duty picks one
(`checklist`). Each shift of it gets a **run**: the template's steps as they were when the run was
made, ticked off by the shift's person from its start until 2 hours after its end. A **tick** is
done (with a note where asked) or not done (with why). Someone who rosters may tick **on someone's
behalf**, with why: shown as "ticked by X for Y", never as the person's own. Marked **done**, a run
never changes; one not done by then is **missed**, and the rosterers are told. A **correction** is a
note someone who rosters adds beside a closed run. Read only by the run's person and people who
roster, never by other staff or an AI; templates are read by everyone.
A record's checklist may name **who oversees** it (ADR 0861): a restricted permission of its pack
(Equipment's managers). Its holders and the admins then take every place people who roster have
above, for that record's runs; where none is named, it is those who roster. A declaration may also
hold a record until its run is done (an **inspection**, a maintenance that carries a checklist,
cannot be marked done with it untouched), and move it to a missed state when its run is missed.
A checklist may also be **done on its own** (ADR 0651): a **schedule** on the template (the days of
the week it is due in the business's time zone, a time it is due by, and who may do it: everyone on
staff, a role or pack role, or a grant). Each due day gets one **day's run**, open for that local
day, ticked by anyone who may do it; whoever ticks the last step **finishes** it; not finished by
the end of the day, it is missed. Those who **manage checklists** (`checklists:write`) see how each
day went and may tick for someone. Its screens are the Daily checklists pack's.
_Avoid_: task list, to-do (a task is something else), inspection (a maintenance that carries a
checklist, not the checklist itself), daily task

### Finance period

, **Close**, **Book entry** and **Day summary** (stage 52, steps 1 and 3 built:

ADRs 0790, 0791 and 0796)
A **finance period** is a calendar month of the business's days (local, in the organisation's
zone: a day across a clock change is 23 or 25 hours). The business **closes** each month once it has
ended and the month before is closed: its **book entries** and report rows are kept exactly as they
were (a **version**), and **reopening** it (a person, with why) keeps that version; closing again
writes the next. A book entry is one business day's summary, one payout, what is held for customers
at the month's end, or what arrived **late** for a closed month (counted in the first open month,
marked as belonging to the closed one): lines with headings in the host's words, debits equal to
credits, a key the same in every version and a fingerprint of its lines. Money is counted on the
day the host recorded it. A **day summary** is the `day` entry of one business day money moved:
money in and out through the provider against sales and refunds by kind of sale and tax by code
and country, each payment and refund shared over its order's lines in proportion; the Sales, Tax and
Refunds reports are made from the same shares. Seen with `finance:read`, closed and reopened with `finance:close`
(admins, and by grant); closing and reopening are a person's, never an AI's.
_Avoid_: ledger, journal, accounting period (accounting is stage 61's), lock (the pay period's word)

### Payout

(stage 52 step 4 built: ADR 0793)

Money the payment provider sent from the business's balance to its bank, and its **lines**: the
payments, refunds, disputes, adjustments and fees it settled. The host reads payouts once a business
day through the payments gatekeeper (read only; the bank account is never read) and keeps each as
the provider reported it, once; a payout the bank returned later is a **failure** of its own, never
an edit. Each payment and refund line is **matched** to what the host recorded by the provider's
reference; what matches nothing is listed apart. A payout is counted on the day it arrives, as one
book entry. **Not yet paid out** is the provider's money the host received that no payout has
settled yet. A payment recorded by hand never reaches the provider and is in no payout.
_Avoid_: settlement, transfer (stage 61's word for posting a payout), deposit (a part payment)

### Follows

(a state cascade)

An object whose records move when the record a relation points to moves (`states.follows`): a
class cancelled moves its bookings to `cancelled_by_us`, as the host, in the same batch (ADR 0507).
The parent is in the follower's extension or one it requires (an event's crew shifts and room uses);
a child that draws places from a pool never follows it (ADR 0841). A staffed follower can follow
its parent's times too (`staffed.timesFrom`, ADR 0751).

### Approved by a person

(a `personApproves` field or setting)

A field or extension setting only a person changes: the assistant's, an MCP client's, an
automation's or extension code's write of it waits for a person's approval (ADR 0507). A gym's
booking rules.

### Paid another way

(a spender's `waived`)

A spender created marked as paid outside the allowance (a walk-in at the desk, or a drop-in paid
by its own order): it enters its spend states spending nothing, and the mark cannot change while
it is in one (ADR 0506).

### Drop-in

(a booking paid for on its own)

One class paid for on the website by a visitor, or a member with nothing to spend (decision 8,
ADR 0560): the host makes the booking `pending`, holding a place, with its order; the verified
payment books it, the order expiring releases it. A guest's held booking is nobody's until they
pay: their address is matched to a Person only then. Cancelled in time, or by the gym, the money goes
back to the card once a person with `orders:refund` approves the refund; cancelled late or not
come, it is kept. Not the Memberships pack's drop-in pass (a pass of one, bought first and spent
by booking).

### Refund owed

What the host writes when a record an order paid for (a drop-in) is cancelled in a way that gives
the money back (`core_sellable_refund_due`): the minute cron then asks the payments gatekeeper for
the refund, which waits for a person's approval (ADR 0560). Never asked twice.

### Hold

A held claim: places taken out of a capacity while an order is unpaid. It has no clock of its own:
it lasts as long as the order is unpaid, which may be weeks for a deposit, and is released when the
order is cancelled or expires (stage 26, ADR 0432).
_Avoid_: reservation (a reservation is a booking a customer keeps), lock

### Order

What someone is buying and its state: `pending`, `part_paid`, `paid`, `cancelled`, `expired`,
`refunded`. One order has lines, each a record that is for sale with the price the host read from
it when the order started. Amounts are integers in the currency's minor unit, and every order is
in the deployment's one currency. Only a payment the provider confirmed and the gatekeeper
verified, or a payment the host applies when it is paid another way, makes an order paid or part
paid (ADRs 0427, 0694); no operation's input does. A paid line grants
something (a ticket, later a pass). A base record from stage 25, with its own `order.*`
operations. With tax at checkout on, its amounts include tax: it keeps the provider's tax per
payment, per line and in total, and what is owed does not change (ADR 0479). Each paid period of a
subscription is an order too, born paid from the provider's verified invoice, with the period's
dates (ADR 0486). Its total is what is owed after its adjustments (ADR 0690).
_Avoid_: purchase, sale, booking (a booking is a place in a class), invoice (stage 35)

### Adjustment

An amount taken off an order, on one line or spread over its lines in proportion, with its kind
(`staff`, `code`, `automatic`; `referral` with a later step of stage 34), its source (a
discount, or the person who gave it) and why (`core_order_adjustment`, ADR 0690). Each line keeps
its price and its share of the adjustments; the order's total is what is owed after them, and
the checkout, the tax shares, the deposit rule and refunds all read that net. Never changed once
given: one taken off a pending order is marked removed.
_Avoid_: coupon, rebate, discount line (it is not a line with a negative price)

### Staff discount

An adjustment a person with `orders:discount` gives on a pending order at the desk, with a
reason (`order.adjust`). Within the limit a human admin sets it applies at once; above it, and
always when an AI asks, it waits in Approvals for a human admin, and the order cannot be paid
until it is decided (ADR 0691).
_Avoid_: comp, override, markdown

### Discount

A record of an object declaring the `discount` behaviour (a pack's): what is off (a percentage,
an amount, or a set price), on what, for whom (anyone, signed in, members, new customers, an
organisation, a tag), when, and how often (uses in all, per person, a minimum spend). It applies
by a **promo code** the buyer types, or **automatically** (a **member's price**, a customer
rate), only while in a live state a person moved it to. The host works it out when it prices an
order (ADR 0693); a caller sends at most a code, never an amount.
On every screen it is an **offer**.
_Avoid_: coupon

### Promo code

A word a buyer types (`JANUARY`), compared without case: a discount's own word, or a code record
of the pack belonging to a discount (one with one use is a single-use code). A code that does not
apply gets one answer, "not valid here", whatever the reason (ADR 0693). The host keeps the word
folded (upper case, no spaces, non-ASCII letters matching), at least 6 characters and one per word,
and refuses codes for 15 minutes to an account or guest order that gave 20 wrong ones (ADR 0940).
A **single-use code** is one of a batch of random codes made for a discount (the Offers pack's
`offers.code`), each good for a set number of orders; the host keeps only its hash, so it is shown
once, to the person who made the batch, and never in a record, a query or the audit log (ADR 0699).
A code a buyer types is never kept in the audit log either.
_Avoid_: voucher (a gift voucher is something bought), coupon

### Deal

(an order's)

The one discount an order gets: the code or an automatic discount, whichever takes more off for
the buyer (decision 9 of stage 34). It is written as `code` or `automatic` adjustments, and its
**use** is held while the order is unpaid, used when it is paid, given back when it ends unpaid; a
refund keeps it used (`core_discount_use`, limits kept by the database, ADR 0693). A staff discount
is not a deal and goes on top. Not a **Deal** of the Deals extension.
_Avoid_: offer (it is the one offer used)

### Paid another way

(an order's)

An order paid, in whole or part, by something other than the provider's verified payment: today a
**recorded payment**, money a person with `orders:payments` says they received (a bank transfer,
cash, a cheque, a card machine: `order.recordPayment`, a person only, never more than is owed);
later a gift voucher or stored value the host applies. Each is a payment row with its **method**
(`provider`, `recorded`, `voucher`, `stored_value`), applied by the host through
`applyOtherPayment` (ADR 0694). A recorded payment entered in error is **reversed**
(`order.reversePayment`): a second row takes it back off and a paid order is part paid again.
_Avoid_: manual payment, offline payment, mark as paid (a spender's "paid another way" above is a
mark on a booking, not money on an order: ADR 0506)

### Sellable

The behaviour of an object whose records can be put on an order (stage 27, ADR 0435): its price
field, and optionally its currency, sale window, most per order, deposit and what a paid line
grants, or what a paid line moves (`sellable.moves`, ADR 0560: a record made held with its
order, moved when it is paid or expires). Only an object that declares it can be bought. The host reads every price and rule from
the record, so a caller sends none. It may also say what kind of sale it is in the finance reports
and when its money is earned (`sellable.finance`, ADR 0792: a category and `at_sale`,
`over_period`, `per_use` or `at_date`; left out, `other` and `at_sale`).
_Avoid_: product (a product is what the platform is composed into, ADR 0400), SKU

### Subscription plan

A record of a sellable object that recurs (`sellable.recurring`: every week, month or year, with
an optional trial): subscribed to, never put on an order (stage 32a, ADR 0485). Courses' plan
(`courses.plan`, a **course plan**) is the first: it gives every course (ADR 0490). A
**membership plan** (`memberships.plan`) is the second: its subscription grants a membership
(`sellable.recurring.grants`, ADR 0510).
_Avoid_: plan alone (a hosted plan), product; "recurring" for it alone (the `recurring` behaviour
is a timetable's rule, ADRs 0500 and 0860)

### Plan price

One way to pay for a subscription plan (stage 151, ADR 2110): a record with an amount (0 allowed),
how often it is paid (every so many weeks, months or years, or **once, upfront**), how long it
lasts (no contract, or a number of weeks, months or payments), and sometimes the price it moves to
afterwards. A plan has one or several. What someone agreed at the start is kept on their
subscription, so a changed price changes nothing for them (ADR 2111). A hidden price is staff's to
sell; members read "Contact us".
_Avoid_: tier, rate, option (a product's size or colour)

### Contract

(of a plan price)

The length someone agrees to when they join, kept as the subscription's last committed moment.
_Avoid_: term, lock-in, agreement (a document someone signs, stage 44)

### Notice

(stage 161)

How long somebody carries on after saying they are leaving, in days, weeks, months or payments. It is the
one on their plan when they joined (ADR 2210).
_Avoid_: cancellation period

### Last day

(stage 161)

The day a subscription ends for somebody who is leaving: when their notice or what they paid for runs out,
whichever is later. The host works it out and shows it with every payment still to come before they
confirm (ADR 2212).
_Avoid_: end date (staff's word for a contract's end), termination date

### Leaving fee

(stage 161)

What leaving inside a contract costs, never more than what is left to pay. It is taken with the last
payment.
_Avoid_: exit fee, cancellation fee, penalty

### Payment day

The day a plan is charged: the day each person joined, or one day shared by everybody (a weekday,
or a date from 1 to 28), the days until the first one charged by the day or as a full payment
(ADR 2112).
_Avoid_: billing anchor, billing cycle (the provider's words)

### Joining fee

(stage 160)

An amount charged once, with the first payment on a subscription plan, as its own line: a joining fee,
a key fee (`memberships.fee`, ADR 2200). It belongs to a plan or to one of its prices. Moving between
plans without a break charges none.
_Avoid_: sign-up fee, setup fee, deposit (money that comes back)

### Waiting charge

(stage 160)

An amount for someone that waits for their next payment, added by a rule or by staff, seen by them
before it is taken, and removable until then (`core_pending_charge`, ADR 2201). With no payment coming
it is an order to pay.
_Avoid_: penalty, surcharge, balance; pending payment (one being made now)

### Owed

(stage 160)

Money the business asked for and has not had: a plan's payment that failed (`core_owed_payment`) or an
order nobody has paid that is owed. "Owes money" lists it, and after the days a business sets it puts
bookings **on hold** (ADR 2202).
_Avoid_: debt, arrears, overdue (an invoice past its due date), delinquent

### Notice

(stage 188)

What a business tells its people about a change: new hours, a rule, a class or their price
(`core_notice`, ADR 2480). Not news and offers: a no to those never stops it. On screen: "message", and
"What's changed" for the member.
_Avoid_: announcement, broadcast, campaign (news and offers to many); notification (staff's own bell);
notice to leave (how long before a plan ends)

### Told later

, **left out** (stage 188)

Of a new price for people who have joined: someone in a contract, on a pause, suspended, not started
yet or with another change under way is told when that is over; someone leaving or paying a price of their own keeps it (ADR 2481).
_Avoid_: excluded, exempt, grandfathered

### Free trial

(of a subscription plan)

The free first days of a subscription, the card taken at the start and charged when it ends
unless cancelled. One per Person (the holder) per plan object, and only for a holder who proved
who they are (a signed-in customer, or staff with `subscriptions:manage` starting it for them): a
guest is charged from the start. It is used when the provider confirms a subscription opened with
the plan's trial days, not when its page is opened; a continuation's free time is not a trial
(ADR 0489). "Per Person" counts every Person sharing a **folded address** (ADR 0692).
_Avoid_: trial offer (the provider's newer feature, not used), continuation (stage 32a step 4's
free period until a paid-up date)

### Continuation offer

A person subscribed on another platform continuing here: an address (and the one Person who has
it), a subscription plan and the date they have paid up to there, imported by staff
(`cos subscriptions offers import`, a person with `subscriptions:manage`; people come in first).
Only the customer signed in as that address takes it; the subscription is then free until the
date and charged from it, with no free trial on top, and none while that subscription runs; the
continuation is not the trial, so after it has ended the one-trial rule applies. Taken once, it expires on its date (with under 48 hours left it is taken charged at
once), and staff can withdraw it. The report says who has taken theirs, so the company ends exactly
those old subscriptions (stage 32a, ADRs 0491 and 0492).
_Avoid_: trial, coupon, migration (moving card data between processors is stage 32b's option 1)

### Subscription

Something a Person pays for every period (stage 32a, ADR 0485): a base record that mirrors the
payment provider's subscription, which keeps the card and charges each period. Its states are
the provider's (`incomplete`, `trialing`, `active`, `past_due`, `unpaid`, `paused`, and the final
`expired` and `ended`), every move the host's, from a verified event. Ending at the period's end
is a flag on it, not a state. It has a **payer** (who pays, and cancels or resumes it) and a
**holder** (who what it grants is for), the same Person unless another holder is named: anyone by
staff, a child linked to them by a parent (ADRs 0487, 2231).
_Avoid_: membership (the record a subscription grants), recurring order

### Membership

What a subscription to a membership plan grants its holder (stage 32b, ADR 0510): a record the
host makes when the provider first reports the subscription running, and moves with it, in each
verified event's batch: on trial, active, past due (for at most 30 days of failing), unpaid,
paused, ended. Its `until` is when it stops giving (the end of its last period when it is set to
end). What it allows is its plan's as it was at the start, and the new plan's once a **plan
change** takes effect. An allowance holder: unlimited, or N a week or a month, of the class types
and times its plan allows. A **pause** stops it giving anything.
_Avoid_: subscription (what is paid for; the membership is what it gives), member (a Person)

### Plan change

Moving a subscription to another plan of the same object (stage 32b, ADR 0530): dearer is an
**upgrade**, which takes effect at once, the rest of the period charged prorated and the new plan
applied only once that is paid; the same or cheaper is a **downgrade**, from the next period, with
nothing refunded. The host asks the provider and follows its verified reads; what the subscription
grants follows the plan when the change takes effect. One open change at a time. A change to a price
paid at another time waits until what is paid runs out (stage 151).
_Avoid_: switch, swap, migration

### Pause

Stopping a subscription for a set time (stage 32b, ADR 0531): the provider's own pause (no
invoices, status `paused`); what it grants gives and spends nothing meanwhile; the provider
resumes it on its date and charges a new period. The plan says who starts one (members, members who
ask, or staff only), how long, how much of a year, and what it costs (stage 162, ADRs 2220 to 2222); staff
may go past any rule with a reason. Never Stripe's `pause_collection`, which keeps a subscription active.
_Avoid_: freeze (the gym's word for it; say pause), suspend, hold (a hold is capacity's)

### Pause reason

A reason on the business's own list (illness, pregnancy) that lets someone pause outside the yearly
limit (stage 162, ADR 2224): its longest or no set end, free or not, with proof or not. A member asks and
staff answer; only they, the payer and staff with `subscriptions:manage` read which reason it was.
_Avoid_: medical pause (one of the reasons), exemption

### Pass

(and **pass type**)

What a paid order line of a pass type grants (stage 32b, ADR 0511): a number of uses in all, of
the class types and times its type allows, valid from when it is bought for the type's days. A
**drop-in** is a pass of one. A full refund of its order voids it; uses spent stay spent. Staff
give one by hand, a person with `memberships:passes` only, with a reason.
Its days **start** when it is bought, at the first booking, at the first visit, or the day staff start it
(stage 182, ADR 2420); until then it has a last day to start, not a last day. A **day pass** is a pass type
with days and no count: so many days in a row.
A **free pass** costs nothing and is taken by its holder with no order (`order.takeFree`, ADR 2471), once each,
or once in so many months. Taking one doesn't count as joining.
_Avoid_: ticket (a ticket is a place at an event), credit

### Intro offer

A pass type a Person buys once, across every pass type marked so (`sellable.onePerPerson`, ADR
0512): only when they proved who they are (signed in, or staff for them), held from the order's
start so two orders at once give one, used when it is paid, given back only when the unpaid order
expires or is cancelled. "A Person" counts every Person sharing a **folded address** (ADR 0692).
_Avoid_: trial (a subscription plan's free first days), coupon, discount

### Free first class

(stage 187, ADR 2470)

One class a person books on the website before they have ever been, paying nothing and making no account.
What is booked declares it (`freeFirst`); the host decides who has had theirs, by address, mobile, or name with
date of birth.
_Avoid_: trial class, free trial (a subscription plan's free first days)

### Folded address

An address with its `+tag` dropped, on every domain (`a+1@x` and `a+2@x` are both `a@x`); dots
are not folded (`a.b@x` and `ab@x` stay two). Used only to decide "the same person" for the
one-per-Person rules (a free trial, an intro offer; later a per-person code, a new-customer check
and a referral): every Person with an address folding to one of a Person's counts as them, one in
the Trash too (ADR 0692, `foldedSql` and its index, `samePeople`). Never an identity: the Person, the account
and the address mailed stay as typed.
_Avoid_: mailbox key (the sign-in code limit's and routine mail's `mailboxKey`, which also folds
Gmail's dots, for counting sends only), normalised address (trimmed and lower-cased only)

### Grant

A record the host creates when an order is first paid, one per unit of a line whose object
declares what it grants (a ticket per place), in the batch that marks the order paid or part
paid, with its fields set from the line, the item and the order and, when declared, a code. Kept
in `core_order_grant`. Refunding the order in full, or cancelling it after a deposit, moves what
it granted to its void state (stage 27, ADR 0435). A grant may be valid from when it is granted
for days its item names (`grants.valid`, a pass, ADR 0511). A subscription's grant (a membership)
is made and moved by its subscription's verified events instead, kept in
`core_subscription_grant` (ADR 0510).
_Avoid_: entitlement (a hosted plan's limits, ADR 0211), allowance (a pass's uses), fulfilment

### Code

(of a grant)

The long, random, unguessable value the host gives a granted record that asks for one (a
ticket's): read-only, unique across every grant. A QR shows only the code.
_Avoid_: ticket number, PIN

### Person's code

What identifies a Person at a check-in tablet, kept in the host: an **app code**, a rotating
8-digit code (changing every 30 seconds, good for 60) made for one sign-in of the member's app or
browser and ended with it, with one for each live dependant shown on a guardian's app; or a
**card**, a fixed long code on a card or key tag staff issue and revoke (`people:cards`), kept
only as an HMAC. Only a device tool identifies by it, and every miss answers the same "not found"
(stage 51, ADR 0783).
_Avoid_: member number, barcode (a card's code is one), ticket code (a grant's **Code**)

### Check-in PIN

Four digits a member chooses in their app to check in by their full name and the PIN when they
have no phone; kept as a slow hash, the most common ones refused, disabled after ten wrong tries in
a day until they set it again. Never set by staff or a guardian (stage 51, ADR 0783).
_Avoid_: password, passcode

### Deposit

Paying part of an order now and the balance by a date, when what is bought offers it. The amount
and the date come from the records, never from the buyer. A part-paid order keeps its place and
does not expire; past the date staff decide (stage 25, ADR 0427). With tax on, each payment (the
deposit and each part of the balance) is taxed by the provider on its own amount (ADR 0479).
_Avoid_: payment plan, instalments (nothing is scheduled or charged automatically)

### Tax at checkout

The payment provider (Stripe Tax) working out the tax inside a payment, at each line's product
tax code, from the buyer's billing address or, for an in-person event, where it is held. On only
when a human admin turns it on and the object bought declares a tax code (`sellable.tax`).
Prices include it, so what a buyer pays does not change. The host stores the provider's figure
and never calculates one (stage 42, ADR 0479).
_Avoid_: VAT, GST, sales tax (names of particular taxes), surcharge (nothing is added)

### Tax code

(of an object for sale)

The provider's product tax code an object declares (`txcd_…`, from Stripe's list), which a human
admin may override per object in Settings → Your business → Order settings. Which code fits is the company's call with
its accountant.
_Avoid_: tax rate (the provider sets rates), tax class

### Quote

An offer of work or goods at stated prices, valid until a date, accepted or declined by the
customer. A core record (`core_quote`, `qt_…`): a draft has no number and staff change it freely;
once sent it has its number and nothing it says changes (a new quote replaces it). Stage 35, ADR
0730. Sending it (`quote.send`) makes the token its link carries, kept only as a hash; whoever
holds the link accepts it as its customer by agreeing to the business's quote terms (an
**Acceptance** at the platform's `quote` point, channel `link`, with the quote as shown as its
context) or declines it. A quote asking for a deposit issues its deposit invoice as it is accepted.
Sending also emails it to the bill-to as printed, with its PDF and the link (ADR 1630).
States: draft, sent, then accepted, declined, expired (past valid-until) or withdrawn (by staff, or
by sending the quote that revises it). ADR 0736.
_Avoid_: estimate (Jobs' estimate lines are what a quote is made from)

### Invoice

A numbered request for payment, issued to a bill-to, with its own order from issue (stage 35
step 3). Kinds `standard`, `deposit`, `final`. A core record (`core_invoice`, `inv_…`): a draft has
no number; once issued the database refuses any change to its lines, totals, tax, bill-to, dates
and snapshot, and a mistake is put right with a credit note (ADR 0730). Its order (`invoice_id` on
it) is due on the invoice's due date and never expires, takes no deal, keeps the document's tax,
and is moved only through the invoice: paid online or by `invoice.recordPayment`, credited or
voided (ADR 0731). Its state follows its order: issued, part paid, paid; or credited, void.
Sending it (`invoice.send`) issues a draft if need be, emails it to the bill-to as printed with its
PDF, and marks it sent (ADR 1630).
_Avoid_: bill, the provider's invoice (`core_order.invoice_ref`, a subscription period's, is not
one of these)

### Credit note

A numbered document that reduces what an invoice asks for, in part or in full (`core_credit_note`,
`cn_…`): some of its lines or an amount at one of its rates. Issued by a person with
`invoices:credit`, it takes off what is still owed first (the order's `credited`), then gives back
what was paid, the way it came, never more than was paid (ADR 0735).
_Avoid_: refund for it (a refund is money going back, which a credit note may cause)

### Billable

(record)

A record an invoice can take as a line, once, declared `billable` by its object (a job's line,
stage 39 step 8, ADR 0757). "Invoice this job" (`invoice.fromRecord`) or `invoice.addLine`
writes the invoice line from the record and **claims** it in the same batch
(`core_billable_claim`: the database refuses a second claim, so two drafts never hold one line).
Issuing the invoice bills it (the record moves to `billed`, the job gets `invoicedAt`); taking it
off the draft gives it back; a void, or a credit note for the whole line, releases it (unbilled
again). While on an invoice, the pack cannot void it (`on_invoice`).
_Avoid_: claim for this outside invoices (a **claim** is places taken from a capacity)

### Quoted

(record)

A record that its customer accepts by accepting a quote about it, declared `quoted` by its object
(a job, stage 104 step 18, ADR 1850). The host sets its accepted fact and approves the lines the
quote carried, in the acceptance's own batch.
_Avoid_: followed, synced

### Void

(an invoice)

A full credit note on an issued invoice nothing was paid on, issued at once: the invoice is `void`,
its order cancelled and its places given back (`invoice.void`, ADR 0735).
_Avoid_: cancel, delete (an issued invoice is never deleted)

### Credited

(on an order)

What credit notes took off what an invoice's order still owed: its balance is the total less what
was paid less this. Only an invoice's order has it, and it never goes down (ADR 0735).

### Bill-to

Whom a quote, invoice or credit note is addressed to: a Person, or an Organisation with its contact
Person. Printed with its name, address, tax number and email as at sending or issue; an erase
detaches the Person and keeps what was printed.

### Issue

(a document)

Giving a draft invoice or credit note its number and making it final; for a quote, sending it. The
number is the next of its series (`Q-`, `INV-`, `CN-`), given in the issuing batch, so two issues
never share one and a failed issue uses none. A human admin sets a series' prefix and next number,
which only goes up.
_Avoid_: finalise, post

### Document line

One line of a quote, invoice or credit note: a record for sale, priced by the host as an order's
line is, or a line typed by staff (description, quantity to three decimals, unit, unit price), with
its tax rate and an optional discount. Never negative: money off is a discount, a deposit paid is
a host's deduction line.

### Tax rate

(of the business)

One of the business's own rates, entered once by a human admin in the invoice settings: a key, a
label as printed and a rate. The host works out each document line's tax from it, rounded half up,
added on top or taken out as the document's amounts are typed. A rate never changes: a new rate
is a new key and the old one is retired (ADR 0732). Not used at checkout, where the provider works
the tax out (Tax at checkout).
_Avoid_: tax code (the provider's code for an object)

### Document event log

The append-only log of what happened to quotes, invoices and credit notes in money terms (issued,
sent, payment applied or reversed, credited, refund confirmed, paid back, voided), written by the
host in each event's own batch and read by cursor (`invoice.events`); the database refuses any
change to a row. What finance reports and the accounting sync read (stage 35 decision 11).

### Guest

Someone buying without an account. Their order is placed with an email address, belongs to the
Person that address matches or creates, and is reached again with the order's token. A guest
never reads a Person (ADR 0428).
_Avoid_: anonymous buyer (the order always has an address)

### Checkout

The provider's own page a buyer pays one payment on, opened by the host for what the order may
be charged now. Card details are typed there and never reach the platform. Coming back from it
tells the host nothing: only the provider's verified event does (stage 25, ADR 0429).
_Avoid_: payment form, cart (there is no cart: an order is what is bought)

### Card reader

A device on the business's own payment account that takes a card in person: registered to the
account at its address by a person approving the action, and driven from the server (the host
puts an order's amount on it; the buyer taps or inserts their card; the provider's verified event
says it was paid, as for a checkout). Nothing of the provider's runs on the tablet, and card
details never reach the platform (stage 50, ADR 0774).
_Avoid_: terminal (Stripe's product name), card machine, POS (the till is the whole desk)

### Paid late

A payment the provider confirmed for an order that had already expired or been cancelled. It
never makes the order paid by itself: staff honour it or refund it (ADR 0429).

### Refund

Money sent back to the buyer on one of an order's payments, the way it came. On the provider's
payment: staff with the refund permission ask; a person approves it in the Approvals inbox (never
an AI); the order shows it once the provider confirms (ADR 0429). On a recorded payment: a person
with the refund permission pays it back and records how (`order.recordRefund`); nothing is sent
(ADR 0694). What credit or a gift card paid goes back onto it at once, and money a card paid can go
back as credit instead when the buyer agreed (ADR 2153).

### Credit

Money a person has with the business and can spend there: from a refund, a gift, a prize or a gift
card. One balance for each person and currency, used first at any checkout that is not a plan. It
cannot be swapped for cash. The Gym product says "Gym credit" (the glossary's word for the business,
then "credit"). Its entries are the ledger `core_stored_value_entry` (stage 155, ADR 2150).
_Avoid_: wallet, account balance (what someone owes), points, credits (a pass's uses)

### Gift card

An amount bought for someone and emailed to them with a code on a chosen day. The code adds the money
to a person's credit, or pays towards one order (stage 155, ADR 2152).
_Avoid_: voucher (a promise of a named thing, stage 34 step 7), promo code (a discount)

### Event

(Ticketing)

Something tickets are sold for: a camp, a workshop, a night, with its times, its own time zone,
venue and status (draft, on sale, ended, cancelled). Its places, when set, are shared by all its ticket types (the
pool). A record of the Ticketing pack (`ticketing.event`, stage 27).
_Avoid_: class, session (a class is booked, not ticketed)

### Ticket type

(Ticketing)

One kind of ticket for an event, with its own price, places, sale window, most per order and
deposit: a package, a room type. It is what is sellable; one ticket is one person
(`ticketing.tickettype`).
_Avoid_: tier, package (as a word for the object), product

### Ticket

(Ticketing)

One person's right to attend: granted by the host, one per place, when the order is first paid,
with a code. It is its holder's (a Person): they see its event, type, code and state, and through
it their event's name, dates, zone and venue and their ticket type's name, whatever the event's
state. Valid, used
or void (`ticketing.ticket`).
_Avoid_: booking, pass (a pass grants an allowance), seat

### Check-in

Marking a ticket used at the door by its code. Accepted once: a second scan says who checked it
in and when, a void ticket and an unknown code are refused for their own reasons, and of two
scanners at the same moment one is let in (ADR 0437). A ticket whose order still has a balance
owing is let in and the balance is shown. Undone by staff.
_Avoid_: scan (the act at the scanner), redeem

### Public scope

What an object declares the public may read (ADR 0438): fields, of the records meeting a
condition on a state of the record or of the record it points to (an event while on sale; a
ticket type while its event is). Nothing is public by default, and a record that does not meet
the condition is not found. A signed-in customer reads it too. The public reaches it only through
a pack's tool (`public.list`, `public.get`), and buys only what it may read. Stage 28's
`publishable` adds being published as another condition. Several conditions may be declared, all
holding, and one may be that the record it points to is itself public (a variant while it is
active and its item is published; ADR 0689).
_Avoid_: published (stage 28's word for a version), visible (the seam's word for any scope)

### Pack role

A fixed staff role a pack declares (ADR 0436): the permissions of its own tools and the objects of
its own an account given it may read. A human admin gives at most one to a staff account; while
it is held, it and the pack permissions granted to the account (ADR 0600) are all that account may
do, on every operation; the role's limits bind only the calls the role allows (today only, ADR
0553; only the People its holder looks after, through a pack's team, ADR 0889; only through the
records of its pack naming its holder, its "mine" reach, ADR 0755). It also reaches a
shipped pack's tools open to every staff account (`anyStaff`, ADR 0652: Daily checklists' today
and tick), whose host operation decides what it may do, and its own Today (`today.get`,
`today.rows`, ADR 0874), each item gated by what the account could already call, its menu
(`places.mine`) and what it may do (`access.mine`). A role a part of which declares it also finds
people by name with their **basics**, and makes or changes some records itself under a limit
(`writes`, ADR 1001: a coach's client programs and additions to the bank). The door role is
Ticketing's.
Stage 14a's roles and teams will extend it.
_Avoid_: role (alone, it means admin, member or viewer), team, scope

### Mine reach

A pack role's limit to the records of its pack that name its holder (`mine`, ADR 0755): by object,
the record naming the account (`through`, its user field `who`), the relations from it to the
object (`path`), the states in which it counts (`live`) and a window around its datetimes
(`within`); any other record is not found. Jobs' crew (stage 39, ADR 0756) reaches the jobs,
visits and crew places of its own booked crew places, from a week before the visit to a week
after, and sees a job's site through the pack's tools. The fields that decide it, and the times
the host copies onto them (a visit's start and end), are a person's to change.
_Avoid_: my jobs (a screen's words), assigned to (a task's), looks after (a team's, ADR 0889)

### Owner's client

(stage 60, step 6 built: ADR 0872)

A client the company's mobile app may hold beside its role clients (`mobile.owner: true`,
`roles/owner.ts`): only the operations the owner's Today needs (Today, the approvals, the notice
inbox, who is signed in). Not a pack role: any staff account may sign in with it and the host
decides every call, so a coach sees only what their rights allow. A change to how the system is set
up is never made or approved from the app: the host refuses it on a device session ("review on a
computer"). Its hooks and words are `@composable-os/client`'s `createOwnerHooks`, shared by the
native block and the web Today.
_Avoid_: admin app, staff app, owner role

### Door role

Ticketing's pack role (`ticketing.door`): check tickets in, and read events, ticket types and
tickets. No people, orders, leads or settings.
_Avoid_: scanner role, coach role

### Permission grant

A named permission a human admin grants one staff account on top of its role (ADR 0449):
`records:publish` (a coach who is a member publishes programs), `orders:refund`, `finance:read`
(a bookkeeper), `bookingSystem:manage` (a manager who loads the booking system's lists), or a pack
tool's
permission the pack declares grantable. Read from the account on every call; it adds up with the
account's role, and with a pack role too when it is a pack's permission (a core one is refused to a
fixed role's account, ADR 0600); it never lets an AI actor do what only a person may.
_Avoid_: role (a role is admin, member or viewer), scope (an MCP token's)

### Manager

and **Works at** (stage 186: [ADR 2461](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2461-managers-and-where-people-work.md))

A **manager** is a member of staff with a named set of permission grants for day-to-day work (the roster,
refunds, holds, finance reports). It is no role of its own, holds no settings, and is given by an admin.
**Works at** is the locations an account may change things at; none is everywhere. It limits what the
account changes, not what it sees, and never an admin.
_Avoid_: supervisor, site admin

### Restricted permission

A pack tool permission held by admins and by a permission grant only (ADR 0625): a member or
viewer does not hold its tools through their role, no pack role holds it, no automation or other
extension's code calls them, and nobody grants it to themselves. Rostering's `rostering:manage`.
Since stage 56 (ADR 0832) core permissions can be restricted too: `notes:clients`,
`notes:sensitive` and `notes:manage` are never granted to oneself or to a fixed role's account,
and give an AI actor nothing.
_Avoid_: admin-only (it can be granted), private

### Restricted field

A pack's text field only those holding one of its restricted permissions read (ADR 0811),
`restricted: "<pack>:<word>"`: its value is kept by the host apart from the record
(`core_restricted_value`), so it is in no `rec_*` view, list, search, export, dashboard, summary
or audit row. The record's customer, its author, writes it and reads their own; staff read it
only through the pack's own person-only tool that names the permission, every read audited.
Reviews' private feedback.
_Avoid_: private field (a document's `private` parts are another thing), hidden field (a removed
field kept for 30 days)

### Through their own records

(`customerVia`)

What a customer reads of a record one of their own records points to (ADR 0439): the fields an
object declares, of the records a record of theirs points to (a ticket's event, whatever its
state), live. Nothing of a record no record of theirs points to. Read with `my.list` and
`my.get`. Not a way to buy: a customer buys only what they read as their own or as the public.
_Avoid_: related, linked (any relation), shared (the signed-in scope's word)

### Read with

(`readWith`)

What a field one extension adds to another's object says about customers: they read it with that
object's own signed-in scope or `customerVia`, on exactly the records that declaration opens (ADR
0402, amended 2026-12-22). Programs' session number on Bookings' weekly class is read with its
signed-in scope, which opens the weekly class's identity alone.
_Avoid_: shared field, public field (the public never read it)

### Sign-in address

The address a customer's account signs in with: the one the emailed code was sent to and
verified on (`me.get`'s `signInEmail`). The only address a company may trust to link its own
records to a customer. Not the Person's contact email, which staff can change. It changes only by
an **address change**: a code emailed to the new address, entered by the member (ADR 0712).
_Avoid_: primary email (the Person's contact address), login

### Address change

(`core_customer_email_change`)

A request to move a customer account to a new sign-in address (stage 48, ADR 0712): the member
asks after a recent sign-in, or a staff admin starts it for them; a code goes to the new address
and only the member, signed in, finishes it with that code. Then the account's address and the
Person's primary email change, the old address leaves the Person and is told, other sessions end
and the payment provider is given the new address. The record keeps the old address for erase.
_Avoid_: email update, login change

### Recent sign-in

A sign-in made within the last 15 minutes, read from the session's own row, which asking for and
confirming an address change and deleting the account need; otherwise the call is refused `sign_in_again` and
the member signs in again (ADR 0712).
_Avoid_: re-authentication, step-up (the staff approvals' second step)

### Time zone

(field)

A `timezone` field (ADR 0460): an IANA zone name the runtime knows, the deployment's zone when a
new record leaves it empty. A record's datetimes are shown, and a date trigger with `zoneField`
counts its days, in it. Picked from the list, never typed (ADR 0023, note of 2026-12-01). The
generic record form and record page enter and show a datetime in its record's zone (the object's
only `timezone` field, or the one the datetime's `zoneField` names), else its location's, else the
business's, never the device's; the zone is said ("Bangkok time") only when it is not the
business's, and changing it keeps the clock time (ADR 0460, note of 2026-12-08).
_Avoid_: offset (an offset changes with daylight saving), locale

### Country

(field), **region** and **postcode** (formats)

A `country` field holds an ISO 3166-1 alpha-2 code (`AU`), picked by its name; empty on a new
record, the business's country (Settings → General) when one is set. A text field with `format:
"region"` or `"postcode"` and `countryField` holds a state or a postcode of that country, checked
against the country's list or format where the host keeps one (ADR 0023, note of 2026-12-01).
_Avoid_: nation, locale; "state" for the field (it is a region of any country)

### Address field

and **address lookup**

The one part a street address is typed in (`AddressField`, ADR 1690): its first line suggests
addresses as it is typed and choosing one fills the rest; every part can be typed by hand. Its
value is one shape (`line1`, `line2`, `city`, `region`, `postalCode`, `country`). The **address
lookup** is the host's two operations behind it, `address.suggest` and `address.pick`, which ask
the host's provider (Google Places, or the fake) with a key only the host holds. A record's
address is a text field with `format: "address"` and `addressFields` naming its other parts.
_Avoid_: autocomplete (the browser's own filling-in is another thing), geocoding (no coordinates
are asked for or kept)

### Signed-in scope

(`signedIn`)

What an object declares every signed-in customer may read, whoever's record it is (ADR 0447):
fields, of the records meeting a condition (a class's sessions), or of every live record (the
exercise bank). Beside a `customer` declaration it shares those records next to each customer's
own, which they still alone change; alone it opens records to read. Never the public. Read with
`my.list` and `my.get`.
_Avoid_: members (a gym's word), shared (alone, it says nothing about who)

### Private record

(`customer.private`)

A record only its customer and the staff who look after them now read (ADR 2030): a workout a
member recorded themselves, or, declared `"alone"`, its customer only. To all other staff, an admin
included, it is in no list, search, dashboard or export; nor is it to an assistant or MCP client
working for the staff who do read it. Its customer alone changes it, unless its object says the staff
who look after them may as well (`teamWrites`, ADR 2320): a **body scan**, a goal.
One can be **sent to** a member of staff (`customer.carers`, ADR 2360): of those who look after the customer,
only the one it names reads it, and may answer it. One **for adults** (`customer.adults`) is never made for
someone under 18.
_Avoid_: hidden, secret, restricted (a **restricted** field's words are read with a permission)

### Document field

A field whose value is one JSON document checked against a schema its object declares, on every
write by every actor (stage 41, ADR 0445): objects, lists, text, numbers, choices, refs to records,
tagged unions. A fault is refused with its path (`layout.weeks.1.sessions.0.day`). Declared paths
are columns of the `rec_*` view; `private` parts are not read by customers or the public. Stage
28's rich text is one fixed schema of it.
_Avoid_: JSON field (any column can hold JSON), blob

### Document rule

A rule on a document field's content that the host checks itself (ADR 1340): over every value of
one of the schema's definitions, a key that must be absent or a list that must not be empty, on
every write or only at publish, and, with `when`, only for records whose select field holds one of
its values. A class program's set has no load; a block has an exercise before it is published.
Beside it, a **ref that refuses a delete**: the record it names stays out of the Trash while a
live working copy names it, and the object's **replacement** (`replacedBy`) is what a restored
version names instead once it is deleted.
_Avoid_: validation hook, before-write check (no pack code runs in the write)

### Version

(of a record)

A snapshot of a publishable record's content fields, taken when a person with `records:publish`
publishes it (ADR 0446), kept in `core_publish_version`. At most one is current: what readers are
given. The record itself is its **working copy**, which staff edit without changing any version;
restoring copies a version back into it. (An extension's working copy is its files in the
workspace: a different thing.)
_Avoid_: revision (the audit log's diffs are history, not versions), draft

### Publish

(a record)

Make a snapshot of a publishable record's working copy its current version: what readers are
given (ADR 0446). Only a person with `records:publish` publishes. An AI actor may **ask for a
publish**: its request always waits for a person who holds `records:publish` to approve it, and is
refused if the record changed since it was asked for (ADR 0480). Stage 28 adds
**scheduling** (the snapshot is taken when a person schedules, and the minute cron makes it
current at the set time) and **unpublishing** (no version is current; the versions are kept). A
record's **publish state** is read from its versions and its schedule: `draft` (never
published), `scheduled`, `published`, `unpublished` (ADR 0441). An object may publish only in
some of its states (`publishIn`, ADR 0810): leaving them unpublishes the record.
_Avoid_: go live (as a verb in code), release (a release is the platform's)

### Author

(of a publishable record)

The Person a publishable record belongs to, declared as its `customer` (ADR 0810): a review's
writer. The author reads and writes the working copy; the public reads only the published
version. The fields the author writes are **author-only**: no one on the staff side, and no AI,
changes them, nor whose the record is, so what is published is the author's words; staff
publish, unpublish and move it.
_Avoid_: owner (a record's owner is a staff user), submitter

### Content

(stage 28)

Records of a publishable object the public reads: a blog post, an event page. The public reads
only the current version, by the record's **slug**, with `content.get` and `content.list` (an
object with no slug, such as reviews, is listed only, ADR 0810); a
draft, an unpublished record and an unknown slug are one not-found (ADR 0442). Its prose is
**rich text**.
_Avoid_: page (pages are code), CMS entry

### Rich text

A `richText` field: a document with the platform's one schema of blocks (paragraph, heading,
list, quote, image, divider, embed, callout, button) and inline runs with marks (bold, italic,
code, a link). Never HTML: markup and unsafe links are refused on every write (ADR 0440). Each
client renders it block by block with its own components.
_Avoid_: HTML, markdown, body (a field's name, not a type)

### Section

and **anchor** (of rich text; stage 38, ADR 0700)

A heading starts a section, which runs to the next heading; the blocks before the first heading
are a section without one. A heading's **anchor** is made from its words and its place among the
document's headings (`summer-at-the-hall`, then `summer-at-the-hall-2`; `section` for one with no
letters), by one function (`headingAnchors`, `@composable-os/sdk/rich-text`) that the host's
index and both renderers call; it is never stored. A link to `#<anchor>` lands on the heading.
_Avoid_: slug (a record's address), id (records have ids)

### Published-text index

(stage 38, ADR 0700)

The words of each record's current published version, one row per section, for
`content.search`: the content fields the public reads, of objects the public reads, and every text
content field of an object staff read (ADR 0701; a search matches only its reader's), written in
the batch of every publish and unpublish and caught up by the minute cron when a declaration
changes. Never the working copy. Not a `rec_*` view.
_Avoid_: search index (that is `core_search`, over working copies, for staff), FTS table

### Staff read

(of a publishable object; stage 38, ADR 0701)

What an object that declares `publishable.staffRead` gives every staff account, pack roles (a
cleaner, a coach, the door) included: its records' current published versions, their content and
slug, through `content.staffGet`, `content.staffList` and `content.search`, and the title of a
related record of the same pack its `staffNames` fields name, with its id and declared order (a procedure's section, ADR
0708). Never the working copy being edited, never a draft or an unpublished record, never the
public or a customer.
_Avoid_: staff view (a saved view of records), internal (a note's level)

### Procedure

(stage 38, ADR 0706)

How the business does something, for staff (`knowledge.procedure`, the Knowledge pack): "how we
open up", "what we do when someone is hurt". Read by every staff account, pack roles included, in
the wording a person last published, never the draft; never public. Its **must read** is asked to
confirm each version that asks again. It has an owner, who keeps it right, and a review period
(12 months unless set, 0 for never): on its **next review** date (its last publish plus the period)
the owner is told to check it. Grouped in **sections**.
_Avoid_: policy (an agreement's word), SOP, article, guide

### Help page

(stage 38, ADR 0706)

An answer to a customer's common question on the business's website (`knowledge.helppage`):
"where do I park", "how do I pause my membership". Read by anyone, signed in or not, in its
published wording, found by address, in its **help topic**, or by searching its published words.
The **help centre** is the blocks a site or app shows them with: a search box, the topics with
their pages, a page and its related pages (ADR 0708).
_Avoid_: FAQ entry, article, knowledge base article, support doc

### Job

(the Jobs pack; stage 39, ADR 0756)

A piece of work for a customer, or an internal project (`jobs.job`), moving through the stages of
its pipeline (seeded Trades and Projects). Charged at a **fixed price** (its accepted estimate and
approved variations) or by **time and materials** (the labour and materials used). Its
**accepted**, **signed off** and **invoiced** facts are the host's: the Accepted, Signed off and
Invoiced stages need them, and only the act they record sets them (ADR 0750). A trade's job also
says how it is priced, one of three ways (the call-out fee then by the hour, its type of work's
fixed price, or a quote first; ADR 1383), and may be marked urgent, which puts it first in its
group in a list. A plain project is a
job with no site or visits. Not an **agent**'s job (`core_agent_job` in code).
_Avoid_: ticket, work order, project record (say job)

### Visit

and **crew place** (the Jobs pack; stage 39, ADR 0756)

A visit is one booked time at a job's site (`jobs.visit`): booked, on the way, on site, then done,
missed or cancelled, each move a tool's. A crew place is one person's place on it
(`jobs.assignment`): a **shift** at the visit's time, copied by the host (times that follow), so the
crew moves with its visit and nobody is in two places at once; cancelled with its visit.
_Avoid_: appointment (Bookings'), booking, job (the visit is part of one)

### Work order

(the Jobs pack; stage 104, ADR 1382)

What another business sent when it ordered a job (`jobs.order`, one for a job): its own number
for the work and its spending limit, the most that may be spent before it is asked. The business
is the job's organisation and its people are the job's parties. A job with none is a customer's
own job. The crew does not read it.
_Avoid_: purchase order (the business's own order to a supplier), ticket

### Crew

(the Jobs pack; stage 104, ADR 1381)

The people who usually go out together (`jobs.crewteam`, each person a `jobs.crewmember`), named
for their vehicle or, for someone who works alone, for the person. The schedule has a row for
each. A visit is still booked to people: booking a crew puts its usual people on the visit as
crew places. A job booked for **whole days** is one visit a day sharing a span, drawn as one bar.
_Avoid_: team (stage 14's, and Rostering's), van (a crew may have none), gang

### Line

and **variation** (the Jobs pack; stage 39, ADR 0756)

A line is something quoted, added, used or owed on a job (`jobs.line`): an estimate, variation,
material or labour line with a quantity and a unit price. Its words and numbers never change once
written (a draft is corrected by a replacement); it is draft, approved, billed or void. A
**variation** is a change to agreed work (`jobs.variation`), decided before the work is done; its
lines are approved or voided with it. The job's customer approves it (on the business's phone, or
by the office recording their word), and what they approved is then **held**.
_Avoid_: invoice line (stage 35's), item (the Shop's or Equipment's)

### Time on a job

and **labour from time** (the Jobs pack; stage 104 step 10, ADR 1384)

Time on a job is stage 58's time entries recorded against the job, or against a person's place
on one of its visits; the job keeps no hours of its own. Labour from time is a draft labour line
made from one person's approved time (`draftLabour`), in hours at their rate: the rate named,
else their usual rate, else the job's default. Each entry is on one live labour line
(`jobs.labourtime`); voiding the line frees it.
_Avoid_: timesheet line, billable hours, cover (stage 39's word for the same link)

### Trade

, **type of work** and **fixed price** (the Jobs pack; stage 104 step 1, ADR 1380)

A business's trade is what it does (plumbing and gas, electrical, painting), chosen in Jobs'
settings; it gives the word for the people who do the work and the types of work a new business
starts with (`packs/jobs/trades.ts`). A type of work is a visit type (`jobs.visittype`) read as a
row of the **price list**: its usual length, who does it, and how it is priced: **call-out, then
by the hour**, a **fixed price**, or **quote first**. A fixed price is its own record
(`jobs.price`), one for each type of work, which a crew account does not read. Hourly prices are
the **rates** (`jobs.rate`).
_Avoid_: service, job type, product (say type of work); price book (say price list)

### Sign-off

and **work done** (the Jobs pack; stage 39 step 4, ADR 0753)

A customer's, or someone's present for them, acceptance that a job's work is finished, on the
business's phone: it covers the job's title, its **work done** (`workDone`, what was done, written
by the crew or the office first), the site's address, the dates of its done visits and the titles
of its approved variations, never prices or lines. It sets the job's `signedOffAt`; the office
moves the stage. A job is signed off once.
_Avoid_: completion, handover (the page's), acceptance (alone: the job's quote)

### Level

(the Levels pack; stage 147, ADR 2070)

One of the levels in order of a **set** (`levels.level`): a belt, a swim level, Beginner. It says what
it takes to reach it (skills, classes and time at the level before) and who moves people up. A
person's level is the highest one they hold (`levels.standing`). Not an exercise's level in
Programs, which says how hard an exercise is.
_Avoid_: rank, tier, step, grade

### Skill

(the Levels pack; stage 147, ADR 2070)

Something a person can do (`levels.skill`), ticked by staff: one of those a level takes, or the one
skill of its set (an induction, a licence). It may run out after a number of months, and then stops
counting on that day.
_Avoid_: competency, requirement, certificate

### Ready

(the Levels pack; stage 147)

Said of a person who has done everything their next level takes. Someone is never ready for a level
that asks for nothing: staff give it.

### Grading

(the Levels pack; stage 175, ADR 2352)

An event people are passed at, for a set of levels or some of them (`levels.grading`). Set on the event as
"Grading for". Only the invited can book it, unless the business opens it to everybody.
_Avoid_: exam, assessment, test (a test in Programs measures somebody)

### Invitation

(the Levels pack; stage 175)

That somebody was invited to a grading, for one level (`levels.invitation`). "Not this time" still lets them
book; one taken back does not.

### Pass

and **not yet** (the Levels pack; stage 175)

What a grading's result says (`levels.result`). A pass gives the level. A not yet changes nothing. Not a
pass somebody buys, which is a pass type's.
_Avoid_: fail

### Certificate

(stage 175, ADR 2351)

A page that says what somebody reached, read from the record each time it is opened and never stored. Not a
coach's certificate, which staff keep and which runs out (stage 186).

### Needs

(stage 157, ADR 2170)

What somebody must have before they book, join, buy or get in: a level or higher, or a skill. All of a
list or any one, for everyone or for people under an age. Set on a class type, a one to one, a plan, a pass
type or a location's door, and asked by the host. Shown as "Needs Reformer Intro". One may be only for people
who are new since a day (`since`, ADR 2473).

### Starter course

(stage 187, ADR 2473)

What a new person does before the group classes: a pass for so many sessions, and a skill that is done by itself
after them, which those classes need. Not an object of its own.
_Avoid_: on-ramp, foundations, course (an online course, the Courses pack)
_Avoid_: prerequisite, requirement, eligibility

### Ask first

and **ask for a place** (the Bookings pack; stage 157, ADR 2172)

A class type nobody books themselves, where a person asks for a place and staff say yes or no on Today. The
ask (`bookings.ask`) holds no place and spends nothing. Yes books them as the desk would.
_Avoid_: request, application, approval (a held call an AI made)

### Item

(the Equipment pack; stage 59, ADR 0862)

One thing a business owns and looks after (`equipment.item`): a treadmill, a rack, the sauna, a
drill, a van. It has a **tag**, the code on its sticker, which no other item in or out of service
shares, whatever its case or outer spaces (kept upper case); it is given when the item is added
and changed afterwards only by a manager, and a retired item gives it up. A **location** (where
it is: a room, an area of the floor, a van; a pick-or-add list the business adds to, never called
a place, which is a menu section), a supplier (an Organisation), what it cost, when its warranty ends, and its **keeper**, the staff
account who looks after it (empty means the managers). It is in service, **out of service** (why,
and since when) or retired. Not the Shop's item, which is something sold.
_Avoid_: asset (fine in prose), equipment (the pack's name, not one record), machine (only some are)

### Out of service

(stage 59, ADR 0862)

An item's state while it must not be used. Any staff member who may report faults takes an item
out, with why, on its own or in the same call as a fault report; only a manager
(`equipment:manage`) puts it back, and only a person, never an AI. Nothing takes an item out by
itself. While it is out, why is changed only by a manager, and the item is put in the Trash only
by a manager in person (ADR 0863).
_Avoid_: broken (a fault's word), out of order (what members are shown)

### Fault

(stage 59, ADR 0862)

A report that something is wrong with an item (`equipment.fault`): what is wrong and how bad (a
safety risk, not working, worn or cosmetic), by whom. Reported, then acknowledged, then closed by a
manager as fixed, not a fault or a duplicate, each with why. What is wrong and how bad are the
report's: only a manager corrects them, while it is open. It stays on its item, and while open it
keeps the item out of the Trash but for a manager. The same report again, or a retry with the same
request id on the same item, is the same fault while it is open. None is made on a retired item. An injury to a person is not a fault.
_Avoid_: ticket (Ticketing's), issue, incident

### Confirmation

(read and understood; stage 38, ADR 0702)

A staff account saying, with one tap, that it has read and understood one published version of a
record of an **acknowledged** object (one whose `publishable` declares `acknowledge`, such as a
procedure). Only the person makes it, for the current version, once; a row nobody changes
(`core_publish_ack`). Who is asked is the record's **must read**: everyone, or staff roles, pack
roles and granted pack permissions, checked on the day. A record is **to read** for a person it
asks who has no confirmation that counts. The reader's button says what it confirms, the title
and the version on screen ("I have read and understood "Injuries" (version 4)"), and is drawn only
when that version is the person's to confirm (ADR 0708).
_Avoid_: acceptance (an agreement's, a customer's), acknowledgement in prose (the declaration's
name), sign-off

### Read again

and **small fix** (stage 38, ADR 0702)

The choice a person makes when publishing a later version of an acknowledged record: **read
again** asks everyone it names to confirm this version; a **small fix** keeps their earlier
confirmations counting. The first version always asks. A confirmation counts when it is of a
version at or after the latest that asked again. An AI's publish request carries a suggestion;
the person who approves chooses.
_Avoid_: major and minor (no version numbering scheme), re-acknowledge

### Question schema

(stage 29)

The platform's one schema of a form's questions (`QUESTIONS_SCHEMA`, a document field): up to 60
items, each with a stable key, of the kinds text, email, phone, number, choice, date, rating,
yes/no and consent line, and the non-questions heading and paragraph. An item may be shown only if
one earlier choice or yes/no has a value (one level), and a question may map to the Person's name,
email or phone or to a field of the form's destination. A question mapped to the name is drawn as two
boxes, First name and Last name, and answered as one name. Answers are checked against one version
(`checkAnswers`) and stored in the platform's answers schema; a fault names the question's key and
never the value. No health, signature, payment or (yet) file kind.
_Avoid_: form fields (a form's questions are not fields of an object), survey schema

### Intake

(stage 29)

The behaviour by which an object accepts records made by the public or customers through the
host's one door, `intake.submit`: a **form** (what is answered: published questions, who may
answer, when it is open), its **submission** (one set of answers to one version of a form, made only
by the host, read only by staff) and a **destination** (another pack's record a form may also make:
a job, named after the form where no answer names it). Declared only by shipped packs. The one public write that is not a purchase.
_Avoid_: public create, form post

### Submitter

(stage 29)

Who sent a submission, with how sure the host is of it, its **certainty**: `account` (signed in),
`link` (a personal link), `staff` (entered by staff), `address` (an address a visitor typed,
unconfirmed, shown to staff as such). The host fills only a Person's empty fields from the answers.
An anonymous form's submission has no submitter at all.
_Avoid_: sender, respondent, lead (only for `leads.lead`)

### Personal link

(stage 29, ADR 0723)

A one-time link for one Person to answer one form without signing in, optionally about one record
(the class they came to), made only by the host (routine mail's **form-link slot**) and good for a
set number of days. Each email carries its own token, of which only the hash is kept; the member's
"Needs your attention" item (`form_to_fill`) is the same link. Spent by its first answer, by the
database; a used, expired or unknown link is one refusal, and opening one uses nothing.
_Avoid_: magic link (sign-in's), invitation, signed link, stop link (contact's, ADR 0675)

### Receipt

(stage 29, ADR 0724)

The short routine email whoever sent answers gets: the business's name and the form's title and
nothing they typed, to their own sign-in address, whoever answered their personal link (never a
child's own address), or the address they typed; at most three a day to one mailbox and a daily
number of its own for the organisation, never for answers staff entered, spam or an anonymous form.
_Avoid_: confirmation (a booking's), acknowledgement

### Form

(stage 29, the Forms pack)

Questions a business asks (`forms.form`), published as versions a person publishes: an enquiry, a
sign-up, a survey, feedback or a **staff form** (answered by staff only, an incident report). Found
by its address (slug) while it is open to the caller. Its "who may answer", anonymity and
destination count from the version published.
_Avoid_: waiver, agreement (stage 44's), survey (one kind of form, not the record)

### Form page

(stage 29, ADR 0728)

A form drawn as a plain web page by the host, that works with no JavaScript: a form's own page
(`/f/<slug>`, for a link or a QR code) and a personal link's page (`/form?t=…`). Served on the
host's address and, forwarded over the binding, on the business's own site. A personal link's page
sends no referrer, loads nothing from anywhere else and takes the token out of the address bar.
The **form block** (`forms-form`, `forms-native-form`) is the same form in a client app's own
screens.
_Avoid_: hosted form (an outside service's), landing page, form embed (framing is a later step)

### Submission

(stage 29, the Forms pack)

One set of answers to one version of a form (`forms.submission`), made only by the host's door, in
the Forms **inbox** with the states new, in hand, done and spam. Read by staff accounts only: never
by its submitter, a customer, the public or a pack-role account. A spam submission is moved out
only by a person (`notSpam`); an AI may only suggest spam.
_Avoid_: response, entry, lead (only for `leads.lead`), ticket (Ticketing's)

### Consent line

(stage 29)

A line on a form that a person agrees to, whose exact words are kept with the version: a tick box, or
Yes and No with neither chosen to start with when its purpose is `marketing`. A yes to a `marketing` line ("keep
me updated") marks the submission (`marketing`), set only by the host and never by staff or an AI;
the Forms pack lists them in "Asked to hear from us" until Notifications keeps a consent register.
_Avoid_: opt-in flag, subscription (a paid plan's)

### Slug

A record's address in its object (`summer-launch`): lowercase words joined by hyphens, unique
among the object's live records, made from the title when left empty. When a published record's
slug changes, the old one **redirects**: `content.get` answers with the slug it has now (ADR
0442). A deleted record's slug can be taken again.
_Avoid_: permalink, path, handle

### Import key

The name a record has in the system it was imported from (an old post's file name), kept by the
host with what the import last wrote (`record.import`, ADR 0470). A re-run of the import finds the
record by it: it updates only what the source changed, and reports a record someone changed since
as a conflict instead of overwriting it. What the import writes starts no automation and sends no
notification. (`x.programs.programSave` keeps a key of its own on the program, to the same rule.)
_Avoid_: external id (a synced email's), source id

### Media

(a media item; the **media library**)

A picture staff uploaded (JPEG, PNG, GIF, WebP or AVIF, at most 10 MB, its type read from its
bytes), kept as one original in R2 with its size, dimensions and alt text (stage 28, ADR 0444).
Since stage 42 an item has a **kind**: `image`, `file` (a PDF for downloads, at most 50 MB, in R2
and served as a picture is) or `video` (below) (ADR 0475). A rich text picture and an `image`
field name one by id, and a document's ref may say which kind it takes. Staff are served any; a
customer or the public only one that published content they may read shows, in a part they may
read. Deleting one is to the Trash; the purge deletes its file, or the video from Stream.
_Avoid_: asset, upload (the act, not the thing), attachment (an email's)

### Video

(stage 42)

A media item held in Cloudflare Stream on the deployment's own account (ADR 0475): uploaded from
the staff browser straight to Stream with a one-time address (`media.videoUpload`), `uploading`,
then `processing`, then `ready` or `failed` as Stream says (`media.videoRefresh`), with caption
tracks in WebVTT. A record may name one only once it is ready (a `video` field, or a document's
ref with `media: "video"`). Nothing of it is in R2, and it plays only with a playback token.
_Avoid_: clip, stream (Stream is the service)

### Playback token

What `media.play` gives a caller the host has decided may watch one video (ADR 0476): signed by
the host with the deployment's Stream signing key, for that video only, expiring within the hour,
never allowing a download. Staff get one for any ready video; anyone else only for a video that a
published record they may read shows, in a part they may read. Every other answer is the one
not-found. The video's id alone plays nothing.
_Avoid_: signed URL (the token goes in the address; it is not the address), key

### Access

(to a record; a **holder**)

What a customer holds when one of the sources an object declares is live for them (ADR 0477): an
enrolment of theirs pointing at the course, in a state that gives access and before its `until`,
or one pointing at a bundle whose published version lists the course. "Does this customer hold
access to this record" is one question the seam asks (`holdsAccess`), for every read and for
`media.play`. The host's `subscription` kind (stage 32a, ADR 0488) was added without changing it:
a running subscription to a plan the object names gives its **holder** every live record, while
it is on trial, active or past due, and until its period's end when it is set to end. A refund in
full voids a granted enrolment, so access ends in the refund's batch. Staff hold everything; the
public nothing.
_Avoid_: entitlement (a hosted plan's limits, ADR 0211), purchase (access can be given or
imported), licence

### Course

(Courses, stage 42)

A publishable record a studio sells: a title, theme, level, description, cover, trailer, price
and its **outline**, one document of sections of **lessons**. Bought one at a time or in a
**bundle**; read by holders of access to it.
_Avoid_: class (a class is the timetable's), program (a program is Programs')

### Lesson

(Courses)

One part of a course's outline: a video and notes, a page of text, a training session from
Programs to follow, or a download. Its key names it for good (progress is kept by it); its title,
minutes and whether it is a free preview are for everyone, its material for holders only. Its
`sourceId` is the id it had on the old course platform. `cos courses import` matches a progress
row to the lesson by it (ADR 0495). It is not an import key, which names a whole record.
_Avoid_: unit, module, activity

### Bundle

(Courses)

A fixed set of courses staff choose, sold at one price. A buyer holds access to each course its
published version lists, including one added later.
_Avoid_: package, plan (a plan is a subscription's, stage 32)

### Enrolment

(Courses)

A student's access to a course or a bundle: granted by a paid order line, given by staff with a
reason, or imported; active, ended, or void (only a full refund voids one). An `until` ends it.
_Avoid_: entitlement (a hosted plan's limits), assignment (Programs'), purchase (it may be given)

### Progress

(Courses)

One student's progress on one lesson: started or done, when, and where its video was left. Written
by the student only while they hold access to the course. A course is complete when every lesson
that is not a download is done, or when it was imported as completed.
_Avoid_: completion (a course's state, read from progress), log (Programs' sets)

### Holders' part

(of a document)

A part of a document field its schema marks `holders` (ADR 0477): an object, or some keys of one
(a lesson's video and notes, while its title stays), removed from what an outsider without access
to the record reads, unless the object's `unless` key is true (a free preview). A `private` part
is removed for every outsider, holder or not. What a published version shows is kept with its
reach (all, holders, private), so a holders' video is played only to a holder.
_Avoid_: paywalled, premium, locked

### Preview

(link)

A token that lets whoever holds it read one record's working copy (the fields the public would
read) with `content.preview`, until it expires (at most 7 days). Made by staff with
`content.previewLink`; only its hash is kept; for any other record, or after its expiry, it is
not found (ADR 0443). Staff list a record's links and stop them (ADR 0444).
_Avoid_: share link, draft link

### Exercise

(Programs)

One exercise of a gym's bank: a name, a demo video, cues, theme, level, equipment, its training
type and an optional second, one or two body areas, joints and regions, how a set of it is
measured (weight and reps, reps, time, hold), and easier and harder versions. Every program is
built from the bank; every signed-in member reads it.

### Training type

(Programs)

The kind of training an exercise is: one of ten fixed keys (Strength, Power, Muscle, Muscular
endurance, Conditioning, Aerobic endurance, Skill, Mobility, Stability and balance, Recovery and
prehab), the same in every gym. Each carries behaviour: a new exercise's measure, what an
assessment of it records, a new set's rest, and where it charts. An exercise has one, and an
optional second that is never the same (ADR 1270). A product may rename a label, not a key.
_Avoid_: theme (the gym's own grouping), category

### Body area

(Programs)

What an exercise works: one or two of push, pull, legs, core and full body, a fixed list a set
counts evenly across (ADR 1270).
_Avoid_: joints and regions (the gym's editable list of shoulders, wrists, hips…, for filtering
the bank and never charted; once called body areas)

### Progression

(Programs)

An ordered list of 2 to 12 levels, each an exercise of the bank (tuck, advanced tuck, straddle,
full front lever), with the standard to move on. A program item may name one, and each person
then does their own level of it (ADR 1270, amended).
_Avoid_: steps, ladder (the field that keeps the levels)

### Level

(Programs, of a progression)

Where one person stands on one progression: their position. A coach sets it; the person moves it
up one, or back down one to undo their own move up. Every change is a level change (`programs.move`)
saying from, to, by whom and why. Not an item's levels in a class program, which are what a class
offers rather than where a person stands.
_Avoid_: step, rung

### Program

(Programs)

A plan of weeks of sessions of blocks of items, stored as one layout document: a class program
(items with up to five levels), a client's own (typed sets) or an online program, all the same
object and the same schema. Publishable: coaches edit the working copy, people are given
a version. A program is data, made and changed through the pack's operations (the builder, or an
agent over MCP with `x.programs.programSave`); it has no text form (ADR 0448, amended 2026-12-09).
It may say who it was written for: one person, or a class (ADR 0448, amended 2026-12-12).
A class program's week has sessions numbered 1, 2, 3, each with an optional name and no weekday;
each weekly class in the timetable runs one of them, and a class type runs a **queue** of
programs, each from a start week (ADR 1290, being built). A session's blocks have a kind (Rounds,
Every minute, AMRAP, Intervals, For time, Practice, Ladder, Death by), and a class program carries
no weights (ADR 1300, being built).
_Avoid_: programme, plan (alone), workout, program text, shorthand

### Client

(Programs)

A person, or a small group, that a coach writes programs for: who they are and the days they
train (who looks after them is the coach on their program). A client's own program has no Publish: saving it changes their sessions that are not
yet done. The next program is lined up to start the day after the current one ends (ADR 1360).
_Avoid_: PT client (on screens), customer, assignee

### Start rule

(Programs)

When an online program starts for a person: their first day, one date for everyone, or a number of
days or weeks before or after a date of theirs (when they joined, got the program, finished another
program, or a date of their own such as a competition). A person whose date is not known yet waits
(ADR 1360).
_Avoid_: schedule (alone), offset, anchor

### Sales page

(Programs, Courses)

The page of an online program or a course as a visitor reads it before buying: a banner, who it is
for, what they can do by the end, a session to try, the coach, what is inside, members' reviews, and
the price with Buy (the web only; the app shows neither). Its words are the course's, written from
the program on the Online screen; one shared page draws both (ADR 1360).
_Avoid_: landing page, product page, listing

### Review

(Courses)

What a member who has a course or an online program says of it: stars and a few words under their
first name, one a person, after a third of it is done. It is the member's record: nobody on the
staff side changes it, and everyone reads it once a person at the business shows it (publishes it,
ADR 0810) and not after they hide it. Never sample data. Not a **Review comment** (Feedback).
_Avoid_: testimonial, rating (alone), feedback

### Library mark

(Programs)

What a block added from the library says beside its name: "Library" while it is written as it was
added, "Changed for Nina" once it is written over (ADR 1360).
_Avoid_: origin, source, linked block

### Phase

(Programs)

A run of a program's weeks with one purpose (Base, Build, Peak, Deload, Test), drawn as the strip
across the builder's top. Phases are the gym's labels: one list for the gym, each a name, a colour
and what it's for, used by every program and edited once for all. A phase's first week is written;
its other weeks repeat it unless one is made different (ADR 1300, being built).
_Avoid_: block (a block is a lettered part of a session), cycle, mesocycle

### Level

(Programs)

One rung of a ladder of exercises that get harder, each with its own sets: tuck, advanced tuck,
straddle, full. Today a coach types an item's levels in the builder (up to five), and a member
takes one. From stage 93 a progression is a library record of ordered levels, a program item
names it with the levels it covers, and each person has their own level on it. The owner chose
the word on 2026-12-12; stage 93's spec, written before, says "step" for the same thing. An
exercise's own `level` (beginner to advanced) is a different field of the bank.
_Avoid_: step (a step is a stage's build step, or a step of an automation), rung, stage

### Standing

(Programs)

Where one person stands on one exercise, worked out by the host from the sets they logged in the
last 90 days (`x.programs.standing`): an estimated one-rep max for a loaded exercise, else their
most reps or longest hold; the latest figure, how far it has moved, and its history. The builder
shows it beside each exercise of that person's program. Staff and coaches only.
_Avoid_: progress (a person's `progress` is their sets and sessions at a glance), profile (stage
93's training profile)

### Online program

(Programs)

A program each person follows on their own from the day they join, its sessions numbered and done
in order on any day, sold as a course (bought once, in a bundle, by the course plan, or included
with a membership plan that includes online courses). Stored as the `course` kind (ADR 1280).
_Avoid_: course program, remote program

### Program library

(Programs)

The programs saved to reuse ("Save to library"): a new program starts from one as a linked copy
that names where it was copied from, and one can be given to several people as it is. Nothing is
grouped automatically (ADR 1280).
_Avoid_: templates, folders

### Library

(Programs; a **library block**, a **library session**)

The blocks and sessions saved to use again in any program ("Save to library" on a block or a
session, or made on the Library screen), each kept by name: `programs.libraryitem`. Adding one to a
program puts its exercises there as they are at that moment; a later change to the library's one
does not change programs that already hold it. Not the **Program library**, which holds whole
programs (stage 100).
_Avoid_: template, snippet, copy

### Assignment

(Programs)

A published version of a program given to a person or to a class type from a start date. It pins
the version and has one dated session per session of the layout. Repeating a cycle is a new
assignment. A person's are theirs; a class type's are read by every signed-in member.
_Avoid_: enrolment (stage 42), subscription

### Session

(Programs)

One dated session of an assignment, carrying its plan as the assigned version had it (blocks,
items, levels, typed targets) and whether it was done or skipped. A person's **past sessions** are their
own sessions dated today or before, newest first, each with its sets done of planned. An **imported session** is one
done before the platform, brought in through the import door (`record.import`): done, with no
assignment and no plan, `source: import`. An **own workout** (`source: own`, stage 143) is one a
member recorded with no program: a **private record**, with a plan made of what they picked.
_Avoid_: workout, class (a class is the timetable's, stage 31)

### Log

(Programs; a **logged set**)

One set someone did: the exercise, the item and level taken, the target from the plan and what
was done (load, reps, seconds), effort (RPE), and who recorded it (the person, or a coach for
them). One row per set: the table a gym's training data comes from. A set saved again (a retry,
a second device) changes its row; a set **taken back** (un-ticked) goes to the Trash. An imported
set (`source: import`) is one done before the platform, on an imported session.
_Avoid_: entry, result

### Test

(Programs)

Something a gym measures people on again and again (2 km row, max pull ups): how it is measured,
whether higher or lower is better, and how many weeks until the next one (stage 172, ADR 2322).
_Avoid_: assessment (stage 93's part of a program), benchmark

### Result

(Programs)

How one person did in a test, or in a whole workout done for time or for rounds: one number, and for a
workout the weight used and whether it was done "As written" or "Changed". A set is **logged**; a test or
a workout has a result.
_Avoid_: score, log

### Body scan

(Programs)

The numbers a person reads off a body scanner's printout, on a day, perhaps with a picture of it. A
**private record** of an adult, seen by them and the coach they are with now. Off until a gym turns it on
(ADR 2321).
_Avoid_: measurement, assessment

### Goal

(Programs; `programs.target`)

What a member wants, in words or as a number in an exercise or a test, perhaps by a day: a **private
record** the member or their coach sets. The **weekly goal** (`programs.goal`) is how many workouts a
week they mean to do, and is another thing.
_Avoid_: target (a set's planned reps or weight)

### Weekly goal

(Programs)

How many workouts a week a member means to do, 1 to 7, their own number or the gym's to begin with.
A finished session of any kind counts. **Weeks in a row** are weeks it was met; the goal keeps the
number each week had.
_Avoid_: streak, target (a set's)

### Kept workout

(Programs; `programs.workout`)

A workout a member kept to do again: a name and its exercises with their sets, theirs alone.
_Avoid_: template, routine

### Weekly update

(Programs; `programs.update`, `programs.updatedue`, `programs.updateanswer`)

A few questions a coach asks a client every day, week, 2 weeks or month, due on a day by an hour. The
client's answers and the coach's reply are a **private record** sent to that coach: the two of them read it.
One not sent by its hour is **missed**, and can still be sent **late**; one that does not count (a paused
membership, a coach on leave, the coach's word) is **excused**. Nobody under 18 is asked.
_Avoid_: check-in (arriving at the business), survey, form

### Session log

(Programs)

What a session screen logs through: the person's ticks and numbers, shown at once and sent to
the host by one queue per session and person, in order, retried until they land. A set nobody has
ticked or edited shows a **suggestion** (last time's numbers, or the set before's), greyed.
_Avoid_: draft, cache

### Allowance

What a pass or membership grants: a number of uses in all, a week or a month, or unlimited, for
what it may be spent on (a class type, a time of day), between its dates. Its record is a
**holder**; a record that spends one (a booking) is a **spender**. The host keeps the count and the
database refuses a use past it (ADRs 0493 and 0494). Unused uses do not carry over.
_Avoid_: entitlement (a hosted plan's limits, ADR 0211), credit (account credit is money)

### Make-up

(stage 182, ADR 2422)

One more class of the same kind, for someone who said in time that they can't come: an allowance holder of one
use, with a last day, in place of the class it stands for. Only its own person can use it, never a brother or
sister. Staff can add one or take one off, with a reason.
_Avoid_: token, credit, catch-up

### Use

(of an allowance)

One or more spent by a spender from a holder (as many as the spender says, ADR 2120), counted in the holder's period containing the spender's own
time (a class's start), and given back when the spender enters a state its object declares (a
cancel in time). A late cancel or a no-show keeps it. An unlimited holder still writes one, so
attendance counts. Only the spender's own Person's holder pays; a payer who is not the holder
pays for the subscription, not the use.
_Avoid_: credit, visit (a visit is what a use may pay for)

### Skill

Instructions for an agent building on the platform: a folder in `skills/` with a `SKILL.md` (plain
Markdown, linked into `.claude/skills/` and pointed at from `AGENTS.md`), in four parts: when to
use it, the steps, the rules, the check command. It points at code and at Deals and does not copy
them. The two there are `write-extension` and `add-automations-tools-dashboards`. Skills carry the
contract version they describe (`skills/CONTRACT_VERSION`), and `pnpm lint` fails when the SDK's
differs (stage 21, ADR 0405).

### Extension check (`cos ext check`)

`cos ext check <dir>` runs on a directory, outside a deployment, what `extension.check` runs
inside one: allowed imports, the type check against the SDK, the contract, formulas, automations
and a dry-run reconcile, here against an empty local database with the core schema. Both call the
same code (`@composable-os/extension-check` for source, `checkEvaluated` in core for the
manifest), so the same source gives the same issues. `cos ext test <dir>` runs the extension's
tests and first refuses an extension with a tool or automation that no test names. In the
repository: `pnpm cos ext check packs/<id>`.

### Agreed mock-up

The design a screen is built from (ADR 1770): a click-through or pictures drawn from the shared
parts in the product's real theme, which the owner has passed. The view's file says which one.
_Avoid_: frame, design file

### Board

(the Pipelines pack; a **card**, a **step**, a **move**)

A business's own pipeline (`pipelines.pipeline`): **steps** it names and orders, and one **card**
per person on each, or one per record (each quote), as the pipeline says when it is made. A **move** (`pipelines.move`) is a record naming the **signals**
of other packs that count as one thing happening ("when they book a class"); a step names the move
that brings a card to it. The pack ships no board, source or move: a product's setup makes the
first ones and the business changes them (stage 103, ADR 1370). An opened card shows the person's step,
next class, question and texts where Bookings and Forms are installed and the reader may see them;
the rest is under its **Details** (ADR 1385). Not the Deals pack's **Pipeline**.
_Avoid_: funnel, lead stage

### Follow-up plan

and **follow-up**

A plan (`core_follow_up_plan`) is what the host does after something starts it (a card reaching a
step): texts and staff tasks, each after a wait. A **follow-up** (`core_follow_up`) is one of them
due for one person. A plan's texts are marketing unless a person marks the plan as about the
person's own enquiry, quote or job; a marketing text goes only with a yes to **offers by text**. One not
sent because nobody had asked goes when they say yes, if their card is still on the step.
A reply stops the rest unless the plan says otherwise (stage 103, ADR 1370). A wait is 90 days at most (ADR 2475).
_Avoid_: sequence, drip, cadence

### Campaign

One text a person on staff sends to many people at once (`core_campaign`, one
`core_campaign_recipient` per person with what became of it). The host answers for each person
at the moment of sending: no yes, a no, STOP, no number, a child and the weekly limit each leave
them out with the reason (stage 103, ADR 1370).
_Avoid_: blast, broadcast

### Offers by text

A Person's yes or no to promotional texts on the **consent register** (`news_and_offers`, channel
text), with the words they were shown: from a form's question, from staff's record, or from
accepted terms while the business's setting allows it. The newest no and STOP always win: a no on a
form counts for everyone on file it names, signed in or not, while a yes from somebody the host
could not confirm stays on the submission. Kept with where it came from ("“Free trial” form, not
signed in").

### Weekly limit

The most automatic texts one person gets in seven days, follow-ups and campaigns counted
together. A follow-up over it waits; a campaign leaves the person out.

### Review comment

What someone reviewing the running app said is wrong with one element of a screen (stage 105, the
Feedback pack's `feedback.comment`): the words, the element's chain of names from the screen down
(ADR 1331), the screen's address, width, theme and platform, who made it and the role they were
signed in with, the console errors and failed requests just before, and a picture of the screen.
It is open, seen, working on it, fixed (saying what changed) or done; only a person marks it done,
and reopening sends it back to open. Its **replies** are its thread. Made and read only on a test
environment (local development, a staging client; ADR 1332), by staff holding `feedback:review`.
_Avoid_: feedback (Forms' answers after a class), review (the adjudicator's), issue, ticket, pin
(the mark review mode draws for it)

### Waiting for

(a comment **waits for** the reviewer)

A review comment whose latest reply asks the reviewer a question, and is not done, waits for them
until a person replies; that reply **answers** it. Derived from the replies, never set by hand:
the reply's `asks`, kept on the comment as `lastReplyAsks` with the `waiting` formula. Review mode
shows it as a dot on the pin, the first group of the side panel and the count on the Review
button, as "Waiting for you".
_Avoid_: blocked, pending, needs input, unanswered
