---
name: add-automations-tools-dashboards
description: Add tools, automations and dashboards to a Composable OS extension that already exists, the way Deals and Leads do - a tool with its risk class and an optional button on a record page, an automation with its trigger, conditions and declared steps (what each step reads, writes, notifies and calls, and the permissions those need), a dashboard of read-only SQL over the rec_* views with a chart mapping and a click-through, and a test for every tool and automation. Use when asked for an action on a record, something that happens on its own (a reminder, a follow-up task, a daily scan) or charts and numbers over an extension's records. Write the extension first with write-extension.
---

# Add tools, automations and dashboards

Describes extension contract version 1 (`CONTRACT_VERSION` in `packages/sdk/src/contract.ts`).

## When to use it

Someone asks for something an extension does rather than stores: an action on a record ("convert
this lead"), work that happens on its own (remind the owner, create follow-up tasks every
morning), or numbers and charts over its records. The extension and its objects exist already;
if not, start with `write-extension`. It is for a shipped extension, a pack, in `packs/<id>/`.

- A **tool** is an operation `x.<id>.<tool>` that a person, the assistant or an MCP client
  calls, and can be a button on a record page.
- An **automation** runs by itself after a change, on a schedule or from a button.
- A **dashboard** is read-only charts over the records. It changes nothing.

## The steps

Read these before writing. They are the source of truth; this skill only gives the order.

- `packages/sdk/README.md`: "Host modules (`ctx`)", "Testing an extension", "Testing an
  automation", "Automations", and the `tools` and `dashboards` rows of the contract table.
- `packages/sdk/src/contract.ts`: `ToolSpec`, `RecordActionSpec`, `TOOL_RISKS`,
  `ExtensionContext`, `PermissionsSpec`, `DashboardDeclaration`, `WidgetDeclaration`.
  `automation.ts`: `AutomationSpec`, `AutomationTrigger`, `AutomationStep`, `WriteIntent`,
  `NotifyIntent`, `Recipient`. `automation-check.ts` is what the check refuses.
- `packages/core/src/dashboards/spec.ts`: the spec shipped dashboards are validated against
  (filter types, `widgetMappingSchema`, `widgetOptionsSchema`, `clickThroughSchema`,
  `SYSTEM_PARAMS`). `click-through.ts` beside it turns a click into a list filter.
- The worked examples: `packs/deals/` (`tools.ts`, `automations.ts`, `dashboards.ts`,
  `test/`) and `packs/leads/` (`tools.ts`, `automations.ts`, `dashboards.ts`).

Each kind has its own file, wired into `defineExtension` (Deals: the last keys of `index.ts`).

1. **Write a tool** with `defineTool`: a camelCase name, a `description` written for a model
   (what it does, when to use it, its side effects), zod `input` (a `z.object`) and `output`, and
   `handler(input, ctx)`. Reach data only with `ctx.ops.call`; fail with `OpsCallError` and a
   code (Leads: `convert` throws `conflict`). See Deals: `stageMetrics`; Leads: `convert`.
2. **Choose its risk.** `risk` is one of `TOOL_RISKS` and defaults to `write`: `read` when it
   only reads, `write` for ordinary changes, `bulk-write` for many records in one call,
   `destructive` for deletes and anything that cannot be undone. The approval gate decides on
   it (`docs/adr/0018-invocation-pipeline-and-gate.md`), so never understate it.
   A tool that a pack role should be able to call (a door role checking tickets in, ADR 0436)
   declares `permission: "<id>:<word>"` (or a list, any one of which opens it, ADR 0600); the role
   lists it. Admins and members call it as they call any tool. A tool that only a person on the staff may call (giving something free by hand)
   declares `humanOnly: true`: the host refuses the assistant, MCP clients, automations and other
   extensions' code (Memberships: `givePass`, ADR 0512). A tool whose input carries something the
   audit log must never keep (a note about someone's leave) lists those fields in `redact`
   (Rostering: `away`); one whose answer holds a secret shown once (a batch of single-use codes)
   lists those keys in `redactResult` and is `humanOnly`, since an approved call's answer reaches
   nobody (Offers: `generateCodes`, ADR 0699). A read whose every call must be in the audit log,
   a person's too (a download of what customers owe), declares `auditReads: true`; reads are
   otherwise counted, not audited one by one (Jobs: `exportUnbilled`, ADR 0756). What an AI may propose but a person decides
   (making a discount live) is `personApproves: true` with a `permission` (Offers:
   `activateDiscount`, Bookings: `cancelClass`). A tool only admins and accounts granted it should call names a
   **restricted** permission (see `write-extension`, Roles; Rostering's `rostering:manage`).
   In a shipped pack only (ADR 0652): a `humanOnly` tool every staff account should reach, pack
   roles included, because its host operation decides who may (Daily checklists' `tick`), declares
   `anyStaff: true` and no permission; a tool only holders of a grantable core permission should
   call declares `corePermission` (Daily checklists' `history`: `"checklists:write"`).
   A tool that exists to build or review the product and must never run on a live client
   declares `testOnly: true`: the host refuses it outside a test environment (local development,
   a staging client), before it runs (Feedback, ADR 1332). A read that waits for something new (an
   agent waiting for the next review comment) declares `waits: { until, maxSeconds, everySeconds }`
   and takes an optional `waitSeconds`: the host runs it again until the answer's `until` key is
   not empty or the time is up (at most 60 seconds), so the tool itself only reads once and never
   sleeps (Feedback: `commentWait`).
   `ctx.caller` says who started a tool (`{ kind: "staff", userId, name, actor }`, a
   customer or the public), from the host and never from the input: record who did something
   with it (Ticketing: `checkIn` sets `usedBy`). `actor` (`human`, `assistant`, `mcp`) tells a
   person from an agent acting for them at the same account (Feedback's replies), for recording
   only: who may do what is `humanOnly` and the declared moves. Extensions cannot read users (`user.*` is never
   granted), so keep a name you need to show later on the record.
   A tool open to the public that shows records (an event page) reads them with `public.list`
   and `public.get`, which answer with what the object's `public` declaration allows (see
   `write-extension`); it adds no filter of its own on what is public (Ticketing:
   `eventsOnSale`). A price comes with its currency from the host: `public.list`, `public.get`,
   `my.list` and `my.get` return `currency` beside a sellable object's records; pass it on beside
   each price and never ask the client for it (staff tools read `order.settings.get`). A tool that
   shows a customer what their own records point to (a ticket's event) reads those with `my.list`
   and an `id in [...]` filter, which the object's `customerVia` answers (see `write-extension`;
   Ticketing: `myTickets`). A host refusal a tool lets escape (`not_found`, `conflict`, `invalid_input`)
   is the caller's, not the tool's: it does not count towards quarantine.
   A tool that generates many records of one object (the dated sessions of an assignment) writes
   them with `record.createMany` (up to 50 a call, all or none, `bulk-write`; ADR 0448), in
   batches, after finding what an earlier run made (a key field), and sets the "done" state last.
   A tool open to staff and customers branches on `ctx.caller.kind`: `my.*` for a customer (who
   never names a person), `record.*` for staff (who do). `my.update` takes `from` as
   `record.update` does (Programs: `sessionComplete`).
3. **Make it a button** if the request says so: `recordAction` with `object`, `label`,
   `idInput`, and `confirm`, `ask` (one choice first) or `hideWhen` as needed. An output with
   `open: { object, id }` opens that record afterwards. See Leads: `convert`, `disqualify`.
4. **Write an automation** with `defineAutomation`: `label`, `description`, a `trigger`
   (`AutomationTrigger` lists every type; the README's "Triggers" table explains each),
   `conditions` on the trigger record when only some records should start a run, `steps` and
   `run`. A `dateRelative` trigger's `offsetDays` is negative before the date and positive
   after it, in days (a month before is `-30`); its field may be a `formula` whose value is a
   date or a time (a procedure's next review: its last publish plus its review period, ADR 0706),
   which is empty, and so starts nothing, while the formula's inputs are. For hours or minutes, give `minutesBefore` or
   `minutesAfter` a datetime field instead: a number, or `{ field, setting }` read per record (a
   class type's reminder, else the organisation's setting; each declaring a `max` of at most a
   week), run within a minute of the moment, once per record and time (Bookings:
   `classReminder`; ADR 0570). When the record's days belong to its own place (an
   event abroad), add `zoneField: "<a timezone field>"`: days are then counted in each record's
   zone, and the run starts in the first hour of that local day (ADR 0460; Ticketing:
   `eventReminder`, `eventEnded`). An automation the request itself asks for
   ships on; one you added as an extra ships off with `enabled: false` (Leads). An automation
   that needs another pack the rest of the extension does not (a review ask after the Nth
   attended booking) says `onlyWith: ["bookings"]`: the extension installs without it, the
   automation is listed as waiting and starts no run until that pack is installed and on, and
   its trigger, steps and `permissions` may name that pack's objects (ADR 0812). Spell them
   exactly: without the pack the host cannot check them, and a wrong one shows the automation
   as broken once the pack is installed. Run `cos ext check` with the pack beside yours. When the
   whole extension needs the pack, use `requires` instead.
5. **Declare every step and its intents.** A camelCase `name` each. A `do` step lists `reads`
   (objects), `writes` (`WriteIntent`: object, action, count, titles, assignee), `notifies`
   (recipient and the message as written) and `calls` (other operations, such as `query.sql`).
   Waits are `kind: "sleep"` or `"waitForEvent"`; a branch taken in code is `kind: "condition"`.
   The host draws the summary, the step diagram and the approval screen from these, never from
   the code. See Deals: `wonOnboarding` (every kind) and `stalledDeal` (`calls`).
6. **Grant what the steps need.** An object in `reads` needs `permissions.read`, one in `writes`
   needs `permissions.write` (own objects need neither); `notifies` needs `"notification.send"`
   in `permissions.operations`; every operation in `calls` goes in `permissions.operations`;
   `ctx.ops` needs `"ops"` in `modules`. An outside service is a gatekeeper: a `connections`
   entry and its module in `permissions.modules`. See Deals: `permissions` in `index.ts`.
7. **Write `run(event, step, ctx)`.** Call `step.do`, `step.sleep` and `step.waitForEvent` only
   with declared names of the matching kind, each once. Notify with `ctx.notify` inside the step
   that declares it. Before calling an operation, read its input schema and field descriptions
   in `packages/core/src/operations/` (`task.create`: `assigneeId: null` is unassigned, leaving
   it out assigns the caller). See Deals: `wonOnboarding.run`.
8. **Add a dashboard** typed `DashboardDeclaration`: `title`, `description`, `filters`, `widgets`
   (`home: true` on at most one, to make it the default Home). A filter's `id` names its SQL
   parameters (a dateRange `date` binds `:date_from` and `:date_to`; a user filter `owner` binds
   `:owner`; a location filter `location` binds `:location`, null for every one, and is drawn only
   with more than one location); `:now`, `:today`, `:zone` and `:me` are always there. Each data widget is one read-only
   `SELECT` over the `rec_*` views (`rec_x_<id>_<object>`, columns in snake_case: `closedAt` is
   `closed_at`), in Postgres's SQL: a parameter's date is `CAST(:today AS date)`, a month
   `date_trunc('month', …)` or `to_char(x, 'YYYY-MM')` (of a time, in the business's zone:
   `timezone(:zone, x)` first, since the statement runs in UTC), a flag `true` or `false`, and only the
   functions the validator allows run (a refused one names what to write instead; Leads:
   `converted-this-month`). An object's places (`capacity`) are not columns of its view: join
   `rec_capacity` on `object_type` and `record_id` for `places`, `held`, `taken` and
   `available` (Ticketing: `ticketSales`). `mapping` names the result columns the chart uses (`value` for a kpi, `x` and
   `y` for bar and line, `label` and `value` for donut and leaderboard, `columns` for a table).
   `clickThrough` opens exactly the records the widget counted: `{ object, filter }` with
   `{ $row: "<column>" }` and `{ $param: "<name>" }` placeholders; one that resolves to null drops
   its condition. See Leads: `leadsDashboard` (the smallest), then Deals: `salesOverview`.
   An email about a record a person has (a booking's confirmation, a reminder, a receipt) is
   **routine mail** (below) in a shipped pack: the host words it, addresses it and asks the
   person's contact choices itself. Any other email an automation or a tool sends to people (a
   follow-up, "we have not seen you", news) goes through the `email-send` gatekeeper and **must
   declare what it is for**: declare `connections: [{ id, gatekeeper: "email-send", purpose }]` and
   the module, and call `ctx.gatekeeper("email-send").call(id, resource, "send", { to, subject,
   text, purpose: "follow_up" })` in a step (`"news_and_offers"` for anything promotional, which
   goes only to people who said yes). The host asks each recipient's contact choices before the
   send is queued, whatever the approval preset (ADR 0678): who stopped is left out and the
   receipt's `dropped` says how many (never who); when nobody is left the call throws
   `recipient_stopped` (nothing was sent: do not retry it, and never try another way to reach
   them). Each recipient gets their own copy ending with their own stop link, which the host adds:
   never write a link or a "to stop" line yourself. Without a `purpose` an email to anyone the CRM
   knows is refused (`purpose_required`); a person's own one-to-one email needs none. Only
   email-send takes a purpose: an automation's email through a mailbox connection (Gmail,
   Outlook), its calendar invitation, or a connected server's tool call naming a person's address
   or number is refused, whatever the preset. Each refusal is recorded for staff. A person
   binds the connection, and each send is an outbound action the approval policy decides. Use `to`
   only (no `cc` or `bcc`), and read an address from `person.get`'s `emails` (the one marked
   `primary`). For "add to calendar", pass `calendar: { uid, start, end, title, location?, url?,
   sequence?, cancelled? }`: the gatekeeper makes the `.ics` file (ADR 0571); nothing else can be
   attached (Bookings: `bookingConfirmed`). Give each email an `idempotencyKey` stable across
   retries (`${event.runId}:${n}`), so a step retried after a failure part way sends nothing twice
   (ADR 0574). Texts have no such path: only routine messages text a person.
   **Routine mail** (ADR 0590) is the way for a record's own messages, and only for a shipped pack (a pack in this
   repository's `packs/`, or an org's own repository): a fixed email to the person a record belongs
   to (a booking's confirmation, a reminder) that the host sends without approval. Declare it in
   the manifest's `routineMail` (a kind about one of your objects or an `order`, its messages'
   subject and text with `{slot}`s and optional parts `[...]`, a `guardian` version naming
   `{member}`, and calendar events), each slot a field the host reads (`class.title`, a time in
   `class.timezone`), one line per pointing record (`each`), a link to a text setting, a staff
   member's name (`{ staff: "<user field>" }`), a setting's own words (`{ setting }`, one that says
   `personApproves`; ADR 2363), or a `choice`, `at`, `count` or `flag` the automation passes; add `"routine-mail"` to `modules`; and
   in a step call `ctx.routineMail.send({ kind, record, message, values })`. Never an address and
   never words: the host decides who it goes to and fills the rest, holds anything unusual for a
   person, and keys each email so a retried step sends nothing twice. Keep the `email-send`
   connection declared: a person binds it, which is their consent. An extension written in the
   app cannot declare it (the check refuses it). See Bookings: `routine-mail.ts` and
   `bookingConfirmed`; Ticketing: `ticketsByEmail` (about an order, one line per ticket).
   A `record` trigger's updates of one record within 30 seconds coalesce into one run, whose
   `event.change` is the first: an automation that reads the change sets `rails: {
   debounceSeconds: 0 }`.
   Besides your own objects and the core ones, an automation may be started by an `order`
   (`fieldChanged` on `state`, from `{ in: ["pending", "expired"] }` to the first payment),
   with `order.get` in `permissions.operations` (Ticketing: `ticketsByEmail`).
9. **Test every tool and automation** in `test/` with `createTestHost(extension, { records,
   users, operations })` from `@composable-os/sdk/testing`. `host.runTool(name, input, { caller })` returns
   the output (`caller` defaults to the staff user `usr_admin`); pass `operations: {
   "query.sql": ... }` for operations it does not fake. Core objects' `.get` fakes answer with a
   record (`values`), where the host's `person.get` answers with the person's own fields: fake
   `person.get` yourself when a tool reads `displayName` (Ticketing's test). The test host checks
   document fields against their schemas, starts a record with `states` in its initial state, and
   publishes a version as a person would with `host.publish(object, id)`, which `record.version`
   then reads (Programs' test).
   `host.runAutomation(name, { record, period, ... })` runs it start to finish: assert
   `run.undeclared` is empty, then `run.steps`, `run.writes` and `run.notifications`. Test the
   case where the conditions do not hold too. A gatekeeper the extension declares is faked in
   memory: pass `gatekeepers: { "email-send": (call) => ... }` for its answers, and assert
   `host.gatekeeperCalls` (each with its step) and that each send names its `purpose`; answer one
   with `{ status: "pending", id: 1, dropped: 1 }`, and throw `recipient_stopped` for another, to
   test what the automation does when someone cannot be contacted. Routine mail is recorded in `host.routineSends`
   (the kind, record, message and values asked for; `routineMail: (send) => ...` for answers);
   render a message's words with `renderTemplate` to test them (Bookings' test). The test host does not evaluate the trigger: assert
   its declared shape (the sign of `offsetDays`), and pass `period` for `schedule` and
   `dateRelative` runs and assert the dates taken from it. See Deals: `test/automations.test.ts`.
10. **A headless entry, for client apps (optional, stage 23, ADR 0418).** A pack whose tools a
    phone or a site calls may ship `client/index.ts`, exported as `<package>/client`: functions and
    hooks over the typed client, with no markup. Type the operations it calls from the tools' own
    schemas (`z.input<typeof tool.input>`, `z.output<typeof tool.output>`), take the client as an
    argument (a structural interface the generated client fits), and build hooks from the app's
    own `useQuery` rather than importing React or TanStack Query. It holds no rules: those are
    the host's. See Deals: `client/index.ts` and `test/client.test.ts`.
    **Hooks over a client that holds only some operations (ADR 0453).** A customer's client, a
    pack role's client and the staff client each hold a different set. Write the hooks once, over
    `PackClient<YourOperations>` (`@composable-os/client`), list the operations each hook calls in
    a `<PACK>_HOOKS_CALL` map (an empty list for one that calls none), and return them through
    `packHooks(client, CALLS, (api: YourClient) => ({ ... }))` from a
    `create<Pack>Hooks<C extends ClientHolding>(react, client: C)`. A client then gets exactly the
    hooks it can back, at run time and in its type. Export the full set as
    `type <Pack>Hooks = ReturnType<typeof all<Pack>Hooks>`. Every block takes only the hooks it
    calls: `ticketing: Pick<TicketingHooks, "useCheckIn">`, never the whole set. See Ticketing:
    `client/index.ts` and its door scanner block.
11. **Check, fix, repeat** (last section), then run `pnpm lint`, `pnpm typecheck` and `pnpm test`
    at the repository root.

## The rules

- **No writes to the database.** Data is reached only through `ctx.ops.call`, so permissions,
  approval and audit apply to everything a tool or automation does.
- **No outside access except through a gatekeeper.** The sandbox has no network; a gatekeeper is
  where credentials, limits and review of outbound traffic live.
- **No change to identity or approval policy.** `extension.*`, `policy.*`, `user.*` and `audit.*`
  can never be granted, so code an AI may write cannot widen its own authority.
- **No hook on a write.** An automation reacts after a change commits and cannot veto it; a rule
  on writes is a behaviour in the host, so it holds for every actor.
- **No UI.** Tools, automations and dashboards are declared and the host renders them, so they
  keep working when the host changes.
- **A tool is not a transaction.** Each `ctx.ops.call` is its own operation, and a run can stop
  between two of them. Write the tool so it is safe to run again: find what an earlier run made
  before creating it, and set the "done" state last (Leads: `convert`). Two calls of one tool
  can also run at once: a move two people may make together (a check-in) passes `from` to
  `record.update`, so the host makes it once and refuses the other with a `conflict` the tool
  reports (Ticketing: `checkIn`). Reading the state first and then writing is the race itself.
  `ctx.together` saves several calls all or none (ADR 2601), but only for a pack this release runs
  in the host process, and a tool that uses it no longer works in the sandbox. Do not use it in an
  extension that is installed or written by AI: there it throws and saves nothing.
- **An automation takes only the steps it declared.** An undeclared step name fails the run, and
  an undeclared write or notification is flagged; the declarations are what people approve.
- **Side effects go inside `step.do`.** `run` is replayed from the start on every resume, and
  only a `step.do` result is stored; a write outside it would happen again.
- **"Today" is the organisation's day, never UTC's.** `new Date().toISOString().slice(0, 10)` is
  yesterday for a Sydney business until mid-morning. `businessDay(ctx)` answers today's date in
  the organisation's time zone (Leads and Lifecycle do), and `businessZone(ctx)` the zone alone,
  for `dateIn(instant, zone)` (Equipment does). Both read `settings.get`: list it in
  `permissions.operations`, and in the `calls` of an automation's step.
- **Tests are required.** At least one per tool and one per automation, with `createTestHost`,
  and every automation test asserts `run.undeclared` is empty.

<!-- platform-repo -->
**When something is missing.** If the work needs something the platform, the contract or this
skill does not have (a trigger, a gatekeeper, a core operation, a widget type), changing them is
part of the work, done properly, with an ADR where `AGENTS.md` asks for one and this skill
updated to match. Never fake it in extension code with a shortcut or a workaround (a rule enforced
in a tool, a write past an operation, a call past a gatekeeper). If the change is too large
for the request, say so and stop; do not ship the workaround.
<!-- /platform-repo -->
<!-- client-repo
**When something is missing.** In a client repo you cannot change the platform. When the work
needs something the platform, the contract or this skill does not have (a behaviour, an
operation, a gatekeeper, a trigger), stop that part and say exactly what the platform needs and
why, then build the rest. Never work around it in the extension or in an app (a rule enforced in
a tool or a screen, a write past an operation, a call past a gatekeeper, a database opened).

In a client repo the worked examples are the packs as installed:
`node_modules/@composable-os/pack-deals/` and its siblings. Your extension lives in
`extensions/<id>/`; check it with `pnpm cos ext check extensions/<id>` and test it with
`pnpm cos ext test extensions/<id>`. `cos deploy` installs it.
-->

## The check command

```bash
pnpm cos ext check packs/<id>
```

```bash
pnpm cos ext test packs/<id>
```

`check` reads issues in the format `write-extension` describes. Automation and dashboard issues
are `contract` issues, and their path is exact: `automations.<name>.steps.0.writes.0.object`
is the first write of the first step, and `dashboards.<name>.widgets.2.mapping` the third
widget's mapping. A missing permission names what to add, for example
`Step writes task: add "task" to permissions.write`, or
`Automation <name> notifies people: add "notification.send" to permissions.operations`. Add
the permission the step needs; do not drop the intent to silence it. The check validates a
dashboard's shape, not its SQL, which first runs when the dashboard is shown: keep each query
to the `rec_*` views and the parameters its filters bind.

`test` first refuses to run while a tool or automation is named in no test file
(`No test names automation <name>.`), then runs the extension's Vitest tests. Do not finish with
either command failing.
