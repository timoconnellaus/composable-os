# ADR 1090: The builder

Status: accepted, 2026-12-02. The owner's decisions come from two interviews of 2026-12-01
(`.kim/plans/2026-12-01-a-builder-chat-for-each-customer.md` and
`.kim/plans/2026-12-01-designing-the-builder.md`, with the mockups `.kim/mockups/the-builder.html`,
`starting-a-product.html`, `publishing.html` and `the-builder-on-a-phone.html`) and one answer of
2026-12-02 (invited businesses only). The technical decisions are stage 87's
([spec](../stages/87-the-builder.md)), agreed with it. Amends ADRs
[0041](0041-extension-authoring-and-proposals.md) (Publish is the review),
[0960](0960-screens-as-published-versions-and-one-desktop-app.md) (the builder's preview runs on a
copy), [1000](1000-places-and-presets-how-a-business-sees-the-admin.md) and
[1002](1002-products-built-once-added-to-or-bespoke.md) (a business's own product, made in the
app), each with a dated note. Builds on ADRs [0340](0340-one-assistant-thread-per-user.md) (the
assistant's agent), [0032](0032-mcp-sessions-and-approval-mechanics.md) (recorded calls replayed),
[0024](0024-schema-reconciler.md) (nothing dropped), [0611](0611-one-host-a-database-per-client.md),
[0614](0614-clientdb-finished.md) and [0615](0615-every-entry-decides-the-client.md) (a database per
client; export, bookmarks; objects named by client), [0618](0618-the-operators-commands-for-a-host-of-many-clients.md)
(the operator's commands), [1003](1003-deepseek-flash-on-workers-ai-and-a-fleets-model-roles.md)
(a fleet's model roles) and [1080](1080-slices-object-roles-and-words-in-files.md) (slices, roles,
words).

## Context

Most of the machinery for a business to change its own setup already exists, in pieces:

- the Assistant (ADR 0340) acts through operations with the person's permissions;
- extension authoring (ADR 0041) lets a model write an extension into a working copy, check it and
  propose it; a person approves it from a diff (`alwaysReview`);
- products and additions (ADR 1002): a client is its product plus additions, and additions only
  add; a client that takes away or renames is bespoke, with its product in a repository;
- screens as published versions (ADR 0960, stages 75 and 77) and rules, automations and pipelines
  a business edits (ADR 1020, stage 82), both mostly not built yet.

What is missing is one place where a business says what it wants, sees it working on its own data,
and makes it live; and a way for a business to have a product of its own without a repository.

## Decision

### The owner's decisions (2026-12-01 and 2026-12-02)

1. **For the business's owner and admins only.** Changing the setup stays an admin act
   (`extensions:manage`), as it is today.
2. **Build is a place of its own:** a full-screen page, reached from a Build link every admin always
   has. The link is drawn by the frame, outside the product's menu, so no menu can remove it.
3. **Chat on the left, the real app on the right**, running on the draft against a copy of the
   business's own data. The top bar shows the draft and its number of changes, History, Changes and
   Publish. Under each reply, a short checklist says what was done, in plain words, with no code.
4. **The preview** can be viewed as Owner, Staff or Customer, on desktop or phone. New things are
   outlined until they are published. The copy of the data can be refreshed.
5. **The line is "never modify what is standard".** The builder configures anything standard
   (settings, prices, classes, pages, rules, automations, pipelines) and builds anything new: the
   business's own extensions with their records, fields, screens, tools and automations in code. It
   never edits a shipped pack, a block's code, or a product's own definition.
6. **A business builds its own product.** It starts from a product (CRM, Gym) or from nothing,
   chooses packs, lays out its menu, sets its words and adds its own. A business that changes its
   menu or words has a product of its own: ADR 1002's bespoke case, made self-serve.
7. **One shared draft per business.** Every admin sees the same draft, and Publish publishes all of
   it.
8. **Approval is a Publish button.** Anyone with access to the builder may publish. There is no
   other review step. ("Don't get clever… Don't limit it with rules.")
9. **The publish dialog** lists every change in plain words with Undo on each, shows that the checks
   passed, and says what happens to live data. **History** goes back by publishing an older version.
10. **The only gate at Publish is the checks our own builds pass:** `cos ext check`, `cos ext test`
    and the screen lint, so a build cannot break the host. A build that fails them says why in the
    chat, and the model fixes it before Publish is enabled.
11. **The business never sees files.** It sees the plain-words list of changes. The operator can see
    the files.
12. **Point at something** in the preview and talk about it in the chat.
13. **The full builder on a phone**, with Chat and Preview as two tabs.
14. **The model's sample rows exist only in the preview copy**, never in live data.
15. **Model cost is included in the plan, up to a monthly limit.**
16. **Invited businesses only, for now.** The operator creates the client on the shared host with
    the operator's commands and invites its owner. Self-serve sign-up is a later stage.
17. **Not now:** promoting one business's addition into a product for everyone.
18. **The first acceptance test** is the owner's own non-gym business, a small software
    consultancy, set up from the CRM product through the builder alone.

### The technical decisions (stage 87)

19. **The draft is a list of changes.** Each change is one recorded step with a plain-words line:
    an operation call (its name, input and result), an extension commit, a version of the
    business's own product, or (later) a screen. Changes are kept in order, with who asked for each,
    in the client's own database. The builder applies each change to the preview copy as it is
    made. Undo removes a change, and any later change that used what it made, and rebuilds the copy.
    Publish replays the list on live, in order. This is the approval queue's shape (ADR 0032:
    recorded calls, dependencies, replay as the person), applied for real on a copy rather than
    simulated.
20. **Sample rows are not changes.** The model makes them with a tool of their own, which writes
    only to the copy and is never replayed. What a person does by hand inside the preview is never
    a change either. Only what the builder records is in the draft.
21. **A builder agent per business.** `BuilderAgent`, a Durable Object on the Agents SDK like
    `AssistantAgent`, one per client, named by the client as ADR 0615 names objects. It holds the
    one builder chat the business's admins share, runs one turn at a time, uses model role `build`,
    and calls operations as an in-process MCP client, as the signed-in admin whose message it is
    answering, with every call pointed at the preview copy. Its tools are the operations marked as
    builder tools, extension authoring, the sample tool, and the product operations. The Assistant
    hands a request to change the setup to Build.
22. **A builder tool says how its change is reversed.** An operation is a builder tool only when its
    definition says how its change is undone once live: as a record change (the values it replaced,
    the record it made), as a setting (the earlier value), or by a named reverse operation. An
    operation whose change cannot be reversed is not a builder tool. Outbound operations (anything
    that sends) are never builder tools.
23. **The preview copy is a second database.** On the shared host it is a second `ClientDb` object
    for the client, filled from live with the export and import code of ADR 0614 under its hold. A
    request on the client's preview hostname, carrying a preview ticket, runs in the client's scope
    with the copy as its database. Every other store the scope reaches (files, key-value, search,
    live rooms) gets the draft's own prefix, reading live files where the draft has none. Nothing
    sends from a draft: every gatekeeper call made in a draft scope is refused and shown in the
    preview as "would have sent". Undo restores the copy to the bookmark taken when it was filled
    and replays the rest. The copy is thrown away at Publish and at Discard.
24. **The preview's three viewers are made on the copy:** the admin as Owner, and a sample staff
    member and a sample customer that exist only there.
25. **Publish is a human-only operation** (`build.publish`, `extensions:manage`). Before it applies
    anything, it refreshes the copy, replays the whole draft onto it and runs the checks, so what is
    published is known to apply to today's live data. It then replays each change on live as the
    person publishing, with the change and its author in the audit origin. A change that fails on
    live stops the publish there: what applied is a published version, and the rest stays in the
    draft with the reason.
26. **History keeps every published version** with its changes and, for each, what undoes it.
    Going back to an older version makes a draft of the reverses of every later change, which the
    person sees in the publish dialog and publishes. An extension goes back to its earlier commit;
    its tables and fields are never dropped (ADR 0024): a field the earlier version lacks is hidden,
    with its data kept.
27. **A business's own product is data, versioned.** It has the `Product` shape, is checked by
    `checkProduct` at every change and at Publish, and is stored as published versions in the
    client's own database. A business that only adds stays on its product and follows the product's
    updates; its first change to the menu or words makes it a product of its own, copied from its
    product at that moment, which follows nothing after. Starting from CRM, Gym or Nothing is
    offered only while a business has published nothing; the operator creates an invited business
    on `blank`, a new product with people and organisations only. Packs a business chooses must be
    packs the host's release offers. A pack its own product stops listing is retired as ADR 1002
    says: kept installed, never dropped. The registry is not written: the host reads the client's
    product and packs from the registry and the published build together.
28. **Checks.** `extension.check` runs on the host what `cos ext check` runs (the same code,
    `@composable-os/extension-check` and `checkEvaluated`). `cos ext test` and the screen lint need
    Node, so they run in a Cloudflare Sandbox (a container) built for each release from the
    repository's own checkout, with the extension's files and no network. Its answer is pass or
    fail with the issues. Extension code is still compiled and run where it is today: the runner,
    under Worker Loader, with no network (ADR 0043).
29. **Pointing at something** sends the names the page already knows (the place and tab, the list's
    object and view, the record's id, the field, the block and, once stage 77 builds them, the
    region) with the next message, in the turn's tail as the Assistant's page context is
    (ADR 0340).
30. **The monthly limit** is counted from the client's own model usage (`core_ai_usage`, role
    `build`), priced at the role's peak price as agent budgets are. The operator sets it per client
    (a registry setting) over a default in the host definition. At 80% the builder says so; at the
    limit it takes no more turns until the month turns. The draft, the preview, Undo, Publish and
    History keep working.
31. **Invites reuse the operator's commands** (`cos client add … --product blank --admin …`, ADR
    0618's first admin). What is new: `cos client add` attaches the client's preview hostname
    beside its staff and desk hostnames, and the first admin's link opens Build's first screen while
    the business has published nothing.
32. **A single-client deployment** (local development, the e2e suite, a self-hosted install) binds a
    second D1 database for the copy. A client in its own account gets the builder through it too.

## Considered and rejected

- **Simulate the draft instead of copying the data** (the approval queue's dry run, ADR 0032). It
  cannot show an extension's new record working, sample rows, or an automation firing. It is what
  step 1 uses until the copy exists, and no more.
- **The preview on live data** (ADR 0960's rule for screens). A new record, a changed price or a
  new automation on live data is not a preview.
- **Staging environments per client** (ADR 0450). A second environment per hosted business is a
  second registry row, second hostnames and a second set of secrets, kept up to date by hand.
- **A draft per admin.** The owner chose one shared draft.
- **A diff or code review before Publish.** The owner chose the Publish button; the checks are the
  only gate.
- **The business's own product as rows in the registry.** ADR 1002 rejected it; the registry stays
  the operator's. The product is versioned in the client's own database, checked, and published.
- **The business's own product in a repository.** That is the bespoke case as it stands, and needs
  a developer. The owner wants it self-serve.
- **A separate builder Worker.** The builder is a client of the host's operations like the
  Assistant, so nothing it does can skip a check the host makes.
- **Running `cos ext test` inside the runner.** The tests are Vitest under Node, which a Worker
  cannot run.

## Consequences

- A business's own product does not follow its starting product's later menu or words. New packs
  the starting product gains are offered in the builder, not added.
- Each draft costs a second database for as long as it lives, and each copy holds live writes still
  for as long as the export takes (measured in stage 87 step 2).
- Every operation that becomes a builder tool needs its reverse declared. A test lists them.
- `extension.apply` called by `build.publish` is not queued (the note on ADR 0041).
- A new Durable Object class (`BuilderAgent`) decides its client in ADR 0615's table, and the draft
  scope is a new kind of client scope that every kept-apart store's wrapper honours.
- Containers need the Workers Paid plan on the fleet's account.
- Promoting a business's addition into a shared product, self-serve sign-up and a business's own
  web app built in the builder are later stages.

## Amendment, 2026-12-02: the builder is for the app's design only

The owner, the same day (plan `.kim/plans/2026-12-01-the-builder-is-where-all-customisation-happens.md`):
"The builder wouldn't change prices etc. The builder is just for the app's design. The in app chat
would be able to do that sort of stuff." So:

- **The builder changes the app's design only:** records, fields, screens, views and dashboards,
  the menu, words and packs. "Configure anything standard" is withdrawn from it.
- **Running the business stays where it is:** prices, classes, the timetable, settings, records,
  and stage 82's rules, automations and pipelines are changed on their normal screens and through
  the in-app Assistant. `settings.update`, `extensionSettings.update`, `record.*`, `journey.*` and
  `automation.*` are not builder tools.
- **Customisation happens nowhere else in the app.** Plugins (ADR 0347) are withdrawn. Extension
  authoring is no longer exposed over MCP or offered to the Assistant; the builder and the
  operator's commands call it. The extension proposals screen goes. A person's own routines stay in
  the Assistant: they are one person's, not the business's setup. Stage 87 step 10 builds this.

## Amended 2026-12-10 (stage 67, ADR 1101): Postgres, not D1

The builder's preview copy is a second Postgres schema, not a second D1 database.

## Amended 2026-12-15 (stage 72 step 3, ADR 1313): rows, not an object

The builder's chat no longer lives in a `BuilderAgent` Durable Object: it is rows in the client's
schema (`core_build_message`, `core_build_turn`), with one turn at a time by a Postgres advisory
lock. A message sent while a turn runs waits for it in the same web process and is refused by
another.

## Amended 2026-12-22 (ADR 1420): a product may turn Build off

Decision 2 stands for menus: no product's menu can remove the Build link. A product itself may
turn Build off whole (`build: false` in its `product.ts`, [ADR 1420](1420-a-product-may-turn-build-off.md)),
as the gym does: then the frame draws no link, `/build` is not found, the builder's chat and every
`build.*` operation are refused by the host, and the Assistant hands nothing to Build. Saved views
and dashboards stay, made on their own screens and by the Assistant. What was published stays live.
