# @composable-os/sdk

The extension contract (ADR 0005, ADR 0023). Shipped extensions (packs, `packs/<id>/`) and runtime
extensions (written by AI into the extension workspace) are written against it and run the same
way: in a sandboxed Dynamic Worker with only the host modules they declare (ADR 0025).

```ts
import { defineExtension, defineTool, z } from "@composable-os/sdk";

export default defineExtension({
  id: "example",              // 2–30 lowercase letters/digits, starting with a letter
  version: "1.0.0",           // semver
  contractVersion: 1,         // the host runs the current and previous contract versions
  label: "Example",
  permissions: { read: ["organisation"], write: ["organisation"], modules: ["ops", "log"] },
  objects: {
    project: {
      label: "Project", plural: "Projects", icon: "folder-kanban", titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        budget: { type: "currency", label: "Budget", currency: "USD" },
        spent: { type: "currency", label: "Spent" },
        organisation: { type: "relation", label: "Organisation", to: "organisation" },
        remaining: { type: "formula", label: "Remaining", expression: "coalesce(budget, 0) - coalesce(spent, 0)" },
      },
    },
  },
  fields: { organisation: { tier: { type: "select", label: "Tier", options: ["gold", "silver"] } } },
  views: { big: { label: "Big projects", object: "example.project", filter: { field: "budget", op: "gt", value: 10000 } } },
  tools: {
    setTier: defineTool({
      description: "Set an organisation's tier. Writes the organisation.",
      input: z.object({ organisationId: z.string(), tier: z.enum(["gold", "silver"]) }),
      output: z.object({ ok: z.boolean() }),
      risk: "write",
      async handler({ organisationId, tier }, ctx) {
        await ctx.ops.call("record.update", { object: "organisation", id: organisationId, values: { "example.tier": tier } });
        ctx.log.info("tier set", { organisationId, tier });
        return { ok: true };
      },
    }),
  },
});
```

The entry file is `index.ts`; it may import its own files (`./tools.ts`) and `@composable-os/sdk`, nothing
else (no `node:*`, other packages, `import()` or `require`). It never imports host modules: tools
get them as `ctx`.

## Writing one in a deployment

A developer writes extensions in a client repository and checks them with `cos ext check`. Inside
a deployment, the builder writes a business's own (stage 87, ADR 1090) with the authoring
operations (ADR 0041); they are not exposed over MCP or offered to the Assistant:

1. `extension.list` shows what is installed, what is in the workspace and the shipped ids;
   `extension.read { id: "deals" }` shows a complete, working extension to copy from.
2. `extension.write { id, files: { "index.ts": "…" } }` writes the **working copy**. Nothing is live.
3. `extension.check { id }` runs every check and returns `{ ok, issues, manifest, plan }`. Each
   issue has a `stage` (`typecheck`, `contract`, `formula`, `reconcile`), a `code`, a `path` (a
   file for source issues, a manifest path such as `objects.project.titleField` otherwise), a
   `message` and often a `suggestion`. Fix them all; check again until `ok` is true.
   `extension.check` with `files` stays on MCP (`extension_check`): it changes nothing.
4. `build.extension { id }` (the builder's) commits the working copy, checks the commit and records
   it in the draft, installed on the preview copy; Publish installs it on live.
   `extension.propose` (the operator's) commits and queues it for a person to approve. Bump
   `version` for every change. Tests (`*.test.ts`) may sit beside the source: the check leaves
   them out of the build.

Rules worth knowing before the first check:

- **TypeScript is checked strictly** against this package's types (ES2022, no DOM). `ctx.ops.call`
  returns `unknown` unless you type it: `ctx.ops.call<{ name: string }>("organisation.get", { id })`.
- **Each call is saved on its own.** A shipped pack running in the host process may save several
  together, all or none: `ctx.together(async (ops) => …)` (ADR 2601). In the sandbox, where every
  extension you install runs, it throws and saves nothing.
  `catch (error)` binds `unknown`: narrow it (`const e = error as { code?: string }`). There is no
  `fetch`, `Buffer` or Node API.
- **Ids and names**: the extension id is 2–30 lowercase letters or digits (`projects`, not
  `my-projects`); objects lowercase (`project`); fields, tools and views camelCase (`renewalDate`).
- **Fields on people and organisations** go in `fields: { organisation: { renewalDate: { … } } }`,
  not in `objects`. Their registry name is `<ext>.<field>` (`renewals.renewalDate`), which is what
  `record.update`, filters and views use.
- **Permissions**: declaring `read`, `write` or `operations` needs `"ops"` in `modules`. Your own
  objects need no permission. Asking for more than the installed version is shown to the reviewer
  as a widening.
- **Formulas** see only the same record's fields, by name, and must type-check (see below):
  join text with `&`, move dates with `dateAdd`, compare with null via `isBlank`.
- **Shipped extensions** (`deals`) can be extended from your own extension (fields on
  `deals.deal`, views over it, tools that write it with `permissions.write`), but not edited in
  place unless an admin's `extension.eject` hands it over (it then stops receiving upstream
  updates).
- Removing a field hides it (data kept 30 days); renaming needs `renamedFrom`.

## Contract

| Key | What |
| --- | --- |
| `tier` | `"general"` or `"domain"` (ADR 0980): would a business of a different kind install it unchanged? Every pack in `packs/` declares one (`pnpm lint`). A general pack never requires a domain pack, nor names a domain pack's object outside a part that needs it (an automation's `onlyWith` is such a part): `cos ext check` and the install refuse both, naming the two packs (`tierIssues`). |
| `objects` | New record types. Stored in `x_<ext>_<object>`, read through `rec_x_<ext>_<object>`. Registry name `<ext>.<object>`. They get list and record pages, timelines, history, search, saved views, CSV export and Trash. |
| `fields` | Fields on other objects, keyed by target (`person`, `organisation`, `activity`, `task`, `<otherext>.<object>`). Stored in a 1:1 side table `x_<ext>_<target>`, joined into the target's `rec_*` view as `<ext>__<column>`. Registry name `<ext>.<field>`; write them with `record.update`. |
| `views` | Saved views shipped with the extension, shared and read-only (ADR 0103): `{ label, object, type?: "table" \| "board" \| "calendar" \| "gallery", filter?, sort?, columns?, groupBy?, sumField?, dateField?, mode?, imageField?, cardFields? }`. A board may group by a select or by a relation to one of your objects (a deal's stage). Filter values may be relative: `{ $relative: "me" \| "today" \| "startOfMonth" \| "startOfNextMonth" \| "startOfQuarter" \| "startOfNextQuarter" \| … }`. |
| `dashboards` | Dashboards shipped with the extension (ADR 0103): `{ title, description?, home?, filters, widgets }` in the dashboard spec's shape (ADR 0057: widgets with read-only SQL over `rec_*` views, named params, a chart mapping and a click-through). Read-only, copyable; `home: true` makes it the default Home. |
| `recordTabs` | Tabs on another object's record page (ADR 0058): `{ label, on, view, order? }`. `on` is the page's object; `view` is `{ type: "table" \| "board" \| "calendar" \| "gallery", object, relation, filter?, sort?, columns?, groupBy?, sumField?, dateField?, mode?, imageField?, cardFields? }`, listing `object` records whose `relation` field equals the shown record's id. `link: true` on a table offers "Link a <record>": one of your object's records the person may change gets its single `relation` set to the shown record. The host renders it; extensions ship no UI. |
| `recordPanels` | The same shape, shown as a card in the record page's side panel. |
| `settingsPlace` | The place key the extension's `settings` are about (ADR 1000), so Settings can show them under that place. Only with `settings`. |
| `settings` | Typed settings, edited by admins in Settings → Your business, under the place `settingsPlace` names: `{ type: "text" \| "number" \| "boolean" \| "select", label, description?, required?, default?, min?, max?, options? }`. Read them with `extensionSettings.list`. |
| `tools` | Operations named `x.<ext>.<tool>` (zod input/output, description, risk `read`/`write`/`bulk-write`/`destructive`). They run in the sandbox. `permission: "<ext>:<word>"` names the tool for a role (below); `humanOnly: true` lets only a person call it (ADR 0512); `redact` lists input fields the audit log never keeps (ADR 0626); `ctx.caller` says who started it (ADR 0436). |
| `public` | On an object (ADR 0438): `{ read, when? }`, the fields the public may read, of the records whose state (`when: { field, in }`, or `{ via, field, in }` through one relation) is one of `in`; no `when`, every live record. Nothing is public by default. A customer reads it too. The public reaches it only through a tool calling `public.list` / `public.get`. Not with `customer` on the same object. Only a pack or the org's own extension may declare it. |
| `roles` | Fixed staff roles (ADR 0436): `{ label, description, permissions, read }`, the permissions of your own tools and your own objects a holder may read with `record.get` and `record.list`. A human admin gives one to a staff account (`user.setPackRole`); while held it is all the account may do. Only a pack or the org's own extension may declare one. |
| `deviceRoles` | Device roles (ADR 0781): `{ label, description, permissions, screen: { block, export } }`, for the business's own enrolled device (a check-in tablet), signed in as nobody. Its `permissions` are those of your own tools declared `audiences: ["device"]` (open to nobody else, risk `read` or `write`); an admin enrols a device for the role (`device.enrol { use: "role" }`), and its credential calls exactly those tools and `device.heartbeat`, on the desk origin only. `ctx.caller` is then `{ kind: "device", deviceId, name }`, and the tool's own calls run as the extension. `screen` is a web block of your pack. Only a shipped pack may declare one. |
| `restricted` | Tool permissions held by admins and by a grant only (ADR 0625): a member or viewer does not hold a tool naming one through their role, no role holds one, and no automation or other extension's code calls it. Declare it `grantable` too so an admin can give it. Only a pack or the org's own extension may declare it. |
| `staffing` | The roster's rules for the host (ADR 0626): `{ rosters, settings?: { offerCutoffMinutes?, uncoveredDays? } }`, the restricted permission whose holders (and admins) roster, and the number settings the host reads. Rostering's. Only a pack or the org's own extension may declare it. |
| `journeySignals` | Moments about a Person a journey can start or stop on (ADR 0802): `{ label, object, person?, enters?, from?, created?, counted?, leaves?, day?, says?, startsOver?, sameRecord? }`, a record of the object created or entering a state. `counted` also keeps a tally per Person per day (stage 82); `leaves` names states whose entry from `enters` takes one off; `day` the date it is about (`class.startsAt`), the day it counts on; `says` a text field that says what happened in the record's own words; `startsOver` that each record is a matter of its own, so a card already on the step that waits for it starts that step again; `sameRecord` that it is only about its own record, so a card another record of the object brought is not moved. Only a shipped pack may declare them. |
| `measures` | Figures about a Person a business's rules are built from (stage 82, ADR 1020): `{ label, description?, comparisons?, shape, ... }`, one of `daysSince` (`signal`, `baseline?`), `countIn` and `usualRate` (a counted `signal`, `unit`), `state` (`object`, `yes?`, `within?`), `figure` (`failedInRow`, `trialDaysLeft`, `daysInState`, `usesLeft`) and `answer`. Never SQL: the host owns each shape's query. Only a shipped pack may declare them; `cos ext check` lists them. |
| `automations` | `defineAutomation({ label, description, trigger, conditions?, steps, onRejected?, rails?, connections?, enabled?, run })`: see Automations below. |
| `permissions` | `read` / `write` (objects; write implies read), `operations` (exact names, e.g. `task.create`, `search.global`), `modules` (`ops`, `storage`, `log`, `ai`, and gatekeepers by name, e.g. `email-send`). Own objects are always allowed. `extension.*`, `policy.*`, `user.*` and `audit.*` can never be granted. Destructive operations must be listed in `operations`. |

### Object behaviour (ADR 0100)

On `objects.<name>`, next to `fields`:

| Key | What |
| --- | --- |
| `stages` | A stage behaviour, enforced by the host in `record.create`, `record.update` and CSV import for every actor. `field` (a relation to your stage object), `stage: { type, order, requiredFields?, probability?, group? }` (fields of the stage object: a select with `open`/`won`/`lost`, a number, a multiSelect of this object's field names, a number/percent, a relation to the group object), and optionally `group`, `probability: { field, overridden }`, `closedDate` and `status` (read-only fields) and `requiredByType: { lost: ["lostReason"] }`. A stage's required fields and `requiredByType` may name a read-only field (not one the behaviour keeps: `status`, `closedDate`, the probability fields), a host fact such as `acceptedAt`: no caller can enter the stage until it is set, only the host or your tool that only a person may call or approve (`humanOnly`, `personApproves`) sets it, and your stage records are then changed only by an admin in person (ADR 0750). Entering a stage with a required field empty fails with `invalid_input` and `details: { rule, field, fields, labels, stage }`, plus `setByHost` (named first in `fields`) for missing read-only fields. Moves are kept in `rec_stage_history` and, with `track: "timeline"` on the stage field, posted as "Moved to <stage>". See `packs/deals/index.ts`. |
| `capacity` | A limited number of places the host never gives out twice, for every actor (ADRs 0430 to 0433). `places` (a number field; empty is unlimited), optionally `pool` (a relation to another of your objects that declares a capacity and no pool: its places are drawn on too), `show` (`exact`, `low` with `lowAt`, or `availability`, the default: what customers and the public are told) and `releaseOnRefund` (default true). Lowering places below what is held and taken fails with `invalid_input` and `details: { rule: "capacity", object, record, places, held, taken }`. Records get read-only `held`, `taken` and `available`. Claims are made by the host in the write that needs them (an order), never by a tool. See `CapacitySpec` in `capacity.ts`. |
| `sellable` | Records that can be put on an order (ADR 0435); only an object that declares it can be bought. `price` (a currency or number field, in the major unit), optionally `currency` (ISO 4217; default the price field's, then the deployment's), `saleWindow: { from?, until? }` (date or datetime fields), `maxPerOrder` (a number field), `deposit: { amount, balanceDue }` (both: a currency or number field and a date field) and `grants: { object, set, void }`. The host reads all of them from the record when an order starts: a line outside the window fails with `details: { rule: "sale_window", line, from, until }`, over the limit with `{ rule: "max_per_order", line, max, asked }`, and no order exists. `grants` creates one record of another of your objects (which declares `states`) per unit bought, as the host, in the batch that marks the order paid (or part paid, for a deposit): `set` maps its fields to `item`, `item.<field>`, `order`, `order.person`, `order.email`, `line`, `line.title`, `line.unitPrice` or `code` (the host's unguessable code, in a read-only text field). Refunded in full, or cancelled after a deposit, the order's grants move to `void`, which every state but the final ones must reach by a `host` move. The granted object has no `owner`, and no `requireOneOf` or choice `requires` the grant does not always fill. A granting line holds at most the record's `maxPerOrder` (10 when unset), and an order at most 100 grants. `goods: { soldIn? }` marks goods (sold `online`, `in_person` or `both`, from a select, through relations allowed; ADR 0682): an order with goods needs exactly one `delivery` and each goods line must be sold in the order's channel (`rule: "not_sold_here"`). `delivery: { kind, freeOver?, countries?, active? }` marks delivery options (`post`, `collect`, `here`), chosen in `order.start`'s `delivery` and priced by the host (ADR 0685). Only a pack or the org's own extension may declare `sellable`; a runtime extension is refused (`outside_audience`). See `SellableSpec` in `sellable.ts`. |
| `states` | A fixed state machine (ADR 0425), for a lifecycle whose states are set in code and not edited by admins; an object has `stages` or `states`, not both. `field` (a select whose options are the states; not read-only, no `editableOptions`), `initial`, and `moves: [{ from, to, by, requires?, final? }]`. `from` is one state or a list; `by` lists who may make the move: `staff` (people, MCP clients, automations and extensions, your own code included), `customer`, or `host` (platform code only: no caller can make it); `requires` names fields that must have a value; `final` ends the lifecycle in `to`. A record starts in `initial`. A write that makes an undeclared move, a move its caller is not listed for, or a move with a required field empty fails with `invalid_input` and `details: { rule, field, fields, labels, state, from }` (`rule` is `state_move_not_declared`, `state_move_not_permitted`, `state_final`, `state_required_fields` or `no_state`). Moves are kept in `rec_state_history` (`state`, `is_final`, `entered_at`, `left_at`, `is_current`, `days_in_state`, `entered_by`, `entered_as`) and, with `track: "timeline"` on the state field, posted as "Moved to <state>". |
| `publishable` | A working copy and published versions (ADR 0446): `content` names the fields a version keeps. `record.publish` (a person with `records:publish`; never an AI actor or extension code) makes the next version current; `record.version` reads one (default the current), `record.versions` lists them, `record.restoreVersion` copies one into the working copy. Records get read-only `publishedVersion` and `publishedAt`. |
| `signedIn` | What every signed-in customer may read (ADR 0447): `{ read, when? }`, the shape of `public`, never read by the public. Beside `customer` it shares the records meeting `when` next to each customer's own (`read` a subset of `customer.read`); alone it opens records to read. Read with `my.list` and `my.get`. Only a pack or the org's own extension may declare it. |
| `claims` | A capacity claimant (ADR 0501): `{ on, held?, confirmed? }`. Its records' states hold (`held`), take (`confirmed`) and give back one place on the record the relation `on` points to, which declares a `capacity`, in the write's batch; the database refuses one past the places (`rule: "capacity"`). Needs `states`; no move from a confirmed state back to a held one. See `ClaimsSpec` in `capacity.ts`. |
| `ages` | Who something is for by their age (ADR 2041): three of the object's own fields, `{ from, to, in }` (`ageFields()` gives them, `AGES` names them): the youngest, the oldest (included) and `years` or `months`. All empty: everyone. |
| `agesOf` | A record checked against the ages of what it is for: `{ person, of, on?, zone?, enter, anyway? }`. `person` is whose age counts, `of` the path to the record with `ages` (`class.classType`), `on` the moment whose day the age is counted on (left out: today), `enter` the states whose entry is checked. The host refuses with `invalid_input` and `details: { rule, personId, name, self, title, words, … }`, the rule `ages` or `birth_date_needed`. `anyway` is a read-only multi-select (`anywayFields()`) your staff tool writes to let someone past; the host takes it only from a call a person made. See `AgesSpec` and `AgesOfSpec` in `ages.ts`. |
| `needs` | What somebody must have first (ADR 2170): `{ field }`, a document field `needsField()` gives and `NEEDS` names: levels or skills, all or any, for everyone or people under an age. The host asks it of a record that declares `agesOf`, and when the thing is bought, right after the ages. It refuses with `invalid_input` and `details: { rule: "needs", personId, name, self, title, words, from }`, which `needsRefusalOf` reads; `from` is where they get it. A person on the staff passes it with `anyway`. See `needs.ts`. |
| `needed` | Records of this object are something a person can have, and something else can need (ADR 2170): `{ by, as, person, states, until?, in?, order?, from? }`. `by` is the object whose record says a person has it, `as` and `person` its relations here and to the Person, `states` when it counts, `until` the first day it no longer does. With `in` and `order`, a higher one of the same group counts as this one. `from` names the relations to where people get it. The host holds one out of the Trash while something needs it. See `NeededSpec` in `needs.ts`. |
| `stock` | Things counted on a shelf, kept by the host from an append-only ledger (ADR 0680); a sold one declares `sellable.goods`: `{ reorderAt?, reorderQty? }` (number fields: the reorder level and how many to order), `show` and `lowAt` as `capacity`'s. Not beside a `capacity`; no `sellable.deposit`, `recurring` or `moves`. An order's line holds while unpaid and sells when paid, refused by the database past what is available (`rule: "stock"`); a refund changes nothing in stock. Records get read-only `onHand`, `held` and `available`. Opening stock and corrections are `stock.opening` and `stock.adjust`, never a field. A record sold from one place may be counted as a record kept at places (`stock.countAs`, ADR 1930): its numbers are then that record's. A runtime extension cannot declare it. See `StockSpec` in `stock.ts`. |
| `stockMoves` | A record's state moves stock (ADR 0681): `{ move: "add" \| "remove" \| "set", on, quantity, when, through?, kind?, unitCost?, note? }`. Entering `when` (a state no move leaves, entered only by the host through the pack's person tools, never created in) writes a movement of `quantity` on the stock record `on` points to, in the move's batch; with `through`, another record's state moves all its lines (a count applied). `set` makes on hand the number counted. What moved stock cannot change afterwards. `stock.notify` names the tool permission whose holders are told of low stock. A runtime extension cannot declare it. See `StockMovesSpec` in `stock.ts`. |
| `unique` | `[{ fields, states?, fold? }]` (ADR 0502): no two live records in `states` share `fields`, refused by a partial unique index (`conflict`, `rule: "unique"`). `fold: true` (ADR 0864): text fields kept trimmed, without invisible characters and upper case (filters folded too), so case and outer spaces never count; never on names. See `UniqueSpec` in `unique.ts`. A field's `lockedIn: [states]` (ADR 0865): it does not change in those states but by the extension's own tools. |
| `recurring` | A schedule in local time that makes another object's records ahead (ADR 0500): `{ generates, link, rule: { weekdays?, time, length?, from, until?, zone?, unit?, every?, day?, month?, lengthDays? }, into: { starts, ends?, zone?, changed? }, copy?, cancel, ended?, closures?, horizonDays?, horizonAtLeast?, horizonSetting? }` (`horizonSetting`: a number setting, in days, that sets the horizon when it holds a value, ADR 0626). Weekly without `unit`; with it (a select of `week`, `month`, `year`, ADR 0860), every `every` weeks on the weekdays, months on `day` (the last day when shorter) or years on `month` and `day`, fixed on the calendar from `from`; `lengthDays` is a length in days instead of minutes. Made by the host from the minute cron, keyed on the series and local date; a record staff edited is left alone. See `RecurringScheduleSpec` in `recurring.ts`. Not `sellable.recurring` (a plan paid every period) or its `grants` (what its subscription gives, ADR 0510). On `states`, a move's `window` and `staffOnly`, and `states.create` and `states.requests`, are ADR 0503's (see `StatesSpec` in `states.ts`). |
| `calendar` | The date an object's records are about (ADR 1051): `{ date, end? }`, date or datetime fields. Its list then offers a calendar laid out by it; without it there is none, whatever date fields the object has. A board needs a state, a stage or a field with `board: true` (one its records move through, a select or a relation to one record); a gallery needs an `image` field. A view of a type its object does not support is refused, by the check and by the host. |
| `byHand` | How a person makes one by hand in the admin (ADR 1050): `{ label, help?, fields, narrow?, set?, tool?, times? }`. `label` is the job and the New button's words ("Give a ticket"), `help` a line for that person (never the model-facing description), `fields` the few fields asked, `narrow` a relation's choices narrowed by another field of the form (`{ tickettype: { event: "event" } }`), `set` values written without asking (`{ source: "staff" }`), `tool: { name, input, made }` one of your tools that makes it instead of `record.create` (ADR 1052: each field asked maps to an input, `made` is the output holding the new id, `result: "refused"` shows its `message`), `times: { weekdays, time, length }` the fields that say when a weekly record is on, asked as rows: one row per time with its days as buttons, and a record made for each row, all of them or none (a class at 6 am and 6 pm is two rows). Without it the object's list has no New button. The check refuses asking or setting the state field, a stage, a read-only, formula, snapshot or internal field, or a field a move `requires`, and leaving out a required field nothing fills. |
| `timelineLinks` | Relation fields whose records also get this object's timeline posts (`["organisation"]`). |
| `live` | Fields whose values are live topics (ADR 1030): a relation to one record or a user field (`["person"]`). After every commit the host tells whoever read a record by one of those values that it changed, never what, and their app reads again. A read tool declaring `live: true` names what it read with `ctx.live.watch(object, field, value)`; the host refuses a field the object does not declare. Only a shipped pack may declare it. |
| `indexes` | `[["stage"], ["owner", "status"]]`: indexes on own single-valued fields (or `createdAt`/`updatedAt`), live rows only. Declare one for each field your lists filter or sort by. |
| `seed` | `{ key: { field: value } }`: records created once when the object is installed; `{ seed: "key" }` points a relation at another seed record. |
| `place` | `{ key, order? }`: the place the object's list is suggested for (ADR 1000). `key` is a neutral camelCase word packs share (`people`, `sales`, `bookings`, `team`): the menu shows one place per key; `order` is the position among what else suggests it (default 100). Left out, the object is in no menu: reached by links and search only. |
| `navigation` | `settings` (a set-up list, in Settings, under its `place` when it names one) or `none` (the default). `main` and `navigationOrder` are refused: `place` replaced them. |
| `archetype` | The archetype the object took (stage 89, ADR 1140): `{ name, fields? }`, set by `adopt`, never by hand. `fields` maps each of the archetype's parts to the object's field playing it where the names differ. A mark only: the host inherits nothing at run time. `schema.objects` reports it. |

A field may be `readOnly: true`: set only by the host (a stage behaviour's status or closed date),
refused by record operations.

Names: objects `[a-z][a-z0-9]*` (not `person`, `organisation`, `activity`, `task`, …), fields and
tools camelCase. `id`, `createdAt`, `updatedAt`, `createdBy`, `deletedAt`, `deletedBy` and `tags`
are reserved. Rename with `renamedFrom: "<old name>"`; without it a missing field is removed
(hidden, its data kept 30 days).

## Field types

| Type | Stored as | Value | Filter operators | CSV |
| --- | --- | --- | --- | --- |
| `text` | TEXT | string ≤ 1000 | text ops (eq, contains, starts_with, …) | as is |
| `longText` | TEXT | string (Markdown) | text ops | as is |
| `email`, `phone`, `url` | TEXT | validated string | text ops | as is |
| `timezone` | TEXT | an IANA zone the runtime knows (`Asia/Bangkok`) | text ops | as is |
| `country` | TEXT | an ISO 3166-1 alpha-2 code in capitals (`AU`) | text ops | as is |
| `number`, `currency`, `percent` | REAL | number | eq … between, in | `1,200.50`, `$5`, `12%` parse |
| `date` | TEXT | `YYYY-MM-DD` | comparisons | `YYYY-MM-DD` |
| `datetime` | TEXT | ISO-8601 with zone | comparisons | any parseable timestamp |
| `boolean` | INTEGER 0/1 | boolean | eq, neq | true/false/yes/no/1/0 |
| `select` | TEXT | one option value | eq, neq, in, not_in | the value |
| `multiSelect` | TEXT (JSON array) | option values | has a value (eq, in, …) | `a; b` |
| `relation` | TEXT id, or JSON array with `many: true` | record id(s) of `to` | id ops / has a value | ids, `; `-separated |
| `user` | TEXT | a user id | eq, neq, in | the id |
| `formula` | none (computed in the view) | its result type | its result type's ops | the value |
| `document` | TEXT (JSON) | one JSON value checked against the field's `schema` | none: declare `paths` | the JSON |

A street address is one thing a person types once (ADR 1690): the text field holding its first
line takes `format: "address"` and `addressFields: { line2, city, region, postalCode, country }`,
each naming the field of the same object that holds that part (leave out what the object does
not keep). The staff app then draws the one address field for all of them, with the host's
suggestions. Each part keeps its own type and format.

Where something is, a value with a known set, is never a plain `text` field (ADR 0023, note of
2026-12-01): a country is a `country` field (left empty on a new record, the business's country
when Settings → General has one), and a state or a postcode of it is a `text` field with
`format: "region"` or `format: "postcode"` and `countryField: "<the country field>"`. The host
checks a region against the country's list (AU, CA, NZ, US: the ISO 3166-2 code without the
country, `NSW`) and a postcode against the country's format, where it keeps them, when either or
the country is written; the admin picks them from the same lists. A country or a region written
by its name ("Australia", "Otago", "nsw") is stored as its code; only what names nothing is
refused.

A `datetime` field is entered and shown on the admin's record form and page in its record's time
zone (ADR 0460, note of 2026-12-08): the object's only `timezone` field, else the business's zone.
An object with two or more `timezone` fields names a datetime's with `zoneField: "<the timezone
field>"`; without it, that datetime is in the business's zone.

A `number`, `currency` or `percent` field may declare `min`, `max` and `step` (a multiple of
`step` from `min`, or from 0): a value outside them is refused with `invalid_input`, the message
naming the bound (`rpe: At most 10`), for every actor, in imports and in the dry run.

A `document` field (ADR 0445) declares `schema: { root, defs? }`, a tree of nodes (`object`,
`array` with a `max`, `text`, `number`, `boolean`, `choice`, `ref` to a record of an object,
`union` with a `tag`, `use` of a named definition; see `document.ts`), and optionally `maxBytes`
(default 65,536, at most 524,288) and `paths: { <name>: { label, path, count? } }`: read-only
columns of the `rec_*` view at a path of keys (`title`, `meta.level`), or a list's length with
`count`. A value that breaks the schema is refused with `invalid_input`, the message naming the
path of the first fault and `details.issues` listing each (`path`, `message`); a `ref` must name a
live record. An `object` node with `private: true` (or `{ unless: "<boolean key>" }`) is removed
from what customers and the public read. No default, no timeline, no formula reads it.

A `select` option may list `requires: ["field"]` (a stage rule, ADR 0058): `record.create` and
`record.update` refuse a record holding that choice without a value in each field, with an
`invalid_input` error whose `details` are `{ field, fields, reason: "required_by_choice",
choiceField, choice }`. A board view drag reads `details.field` to ask for the missing value and
retry.

```ts
recordTabs: {
  projects: {
    label: "Projects",
    on: "organisation",
    view: { type: "table", object: "example.project", relation: "organisation" },
  },
},
recordPanels: {
  projectBoard: {
    label: "Projects by status",
    on: "organisation",
    view: { type: "board", object: "example.project", relation: "organisation", groupBy: "status", sumField: "budget" },
  },
},
settings: {
  defaultStatus: { type: "select", label: "Status of new projects", options: ["planned", "active"], default: "planned" },
},
```

Lossless type changes only: `text → longText`, `number ↔ currency/percent`, `date → datetime`,
`select/email/phone/url → text/longText`. Anything else is refused by `check` with a suggestion
(add a new field, copy values with a tool, remove the old one).

## Formula language

A formula is an expression over fields of the **same record** (no cross-record rollups). It is
parsed and type-checked by `extension.check`, compiled to a Postgres expression and computed in the
object's `rec_*` view, so formula fields can be filtered and sorted like any other field. They are
read-only.

```
expr       := or
or         := and ( ("or" | "||") and )*
and        := not ( ("and" | "&&") not )*
not        := ("not" | "!") not | comparison
comparison := concat ( ("=" | "==" | "!=" | "<>" | "<" | "<=" | ">" | ">=") concat )?   -- no chaining
concat     := additive ( "&" additive )*
additive   := term ( ("+" | "-") term )*
term       := unary ( ("*" | "/" | "%") unary )*
unary      := ("-" | "+") unary | primary
primary    := number | string | true | false | null | field | function "(" args? ")" | "(" expr ")"
string     := '…' or "…"   (escapes: \' \" \\ \n)
field      := a field name of the record, case-sensitive (e.g. budget, dueDate, name)
```

Types: `number`, `text`, `boolean`, `date`, `datetime` (and the literal `null`). Fields read as:
text/longText/select/email/phone/url/user/relation (one) → `text`; number/currency/percent →
`number`; boolean → `boolean`; date → `date`; datetime → `datetime`. Other formula fields can be
used (cycles are reported); multiSelect and many-relations cannot. On core objects, core fields can
be read too (e.g. `name`, `currentPeopleCount` on organisation; `displayName`, `jobTitle` on person).
Every record's `createdAt` and `updatedAt` can be read, and on a `publishable` object `publishedAt`
(datetime) and `publishedVersion` (number), the current version's, empty while it is not published
(ADR 0706): `dateAdd(publishedAt, reviewEvery, "month")`. A date-relative trigger may name a formula
whose value is a date or a datetime.

| Function | Result |
| --- | --- |
| `if(condition, then, else)` | type of the branches (must match; `null` fits either) |
| `coalesce(a, b, …)` | first non-null; arguments share a type |
| `isBlank(x)` | boolean; empty or whitespace text counts as blank |
| `concat(a, …)`, `a & b` | text; null joins as empty, numbers without `.0` |
| `length(t)`, `lower(t)`, `upper(t)`, `trim(t)` | number / text |
| `round(n, digits?)` (digits a literal 0–10), `floor(n)`, `ceil(n)`, `abs(n)`, `min(a, b, …)`, `max(a, b, …)` | number |
| `today()`, `now()` | date / datetime (evaluated when read) |
| `dateAdd(date, amount, "day" \| "week" \| "month" \| "year")` | date (or datetime) |
| `dateDiff(start, end, "day" \| "week" \| "month" \| "year")` | number: end − start, whole units |

Rules worth knowing: `+` is for numbers only (join text with `&`); move dates with `dateAdd`, not
`+`; `/` by zero gives null; compare with null using `isBlank(x)`; a date argument may be a literal
like `"2026-03-01"`; units are quoted literals. Examples:

```
coalesce(budget, 0) - coalesce(spent, 0)
if(remaining < 0, "over budget", "ok")
dateDiff(today(), renewalDate, "day")
name & " (" & coalesce(tier, "untiered") & ")"
round(spent / budget * 100, 1)
```

Errors come back from `check` as `{ stage: "formula", code, path, message, span }` with codes
`formula_syntax`, `formula_type`, `formula_unknown_field`, `formula_unknown_function`,
`formula_cycle` and `formula_too_complex`; `span` is the character range in the expression.
Safety: the lexer refuses any character outside the grammar, field names must exist, functions
come from a fixed table, numbers are re-printed and strings are quoted with `''` escaping, so
nothing from a formula reaches SQL verbatim.

## Host modules (`ctx`)

| `ctx.` | Module | |
| --- | --- | --- |
| `ops.call(operation, input)` | `ops` | Any operation the extension's permissions allow, as principal `extension:<id>`, actor `extension`, through the approval gate (like an automation). Failures throw `OpsCallError` with the pipeline's `code`; a call the gate sends to review is queued for approval and throws code `pending_approval` (`details.actionId`). |
| `live.watch(object, field, value)` | always | In a read tool declaring `live: true` (ADR 1030): names a topic its answer read, a field `object` declares in `live` and its value. The caller's answer then carries a ticket for the live socket. Anywhere else the host refuses the answer. |
| `storage.get/set/delete/list` | `storage` | Per-extension key-value storage (JSON values ≤ 128 KB). |
| `log.info/warn/error(message, data?)` | `log` | Shown in the extension's run history. |
| `ai.summarise/extract/classify` | `ai` | Model roles (ADR 0009); Workers AI by default, through AI Gateway when configured. Fails with a clear error when the deployment has no AI binding. |
| `gatekeeper(name).connections/call/types` | a gatekeeper (`GATEKEEPER_MODULES`: `google`, `microsoft`, `email`, `email-send`, `webhook`) | The only way out to an external service (ADR 0050), where the host offers it. `call(connectionId, resource, method, ...args)` goes through the connections process as the connection's owner; reads are observations, and side effects come back in `pending` as outbound actions until a person approves them. Declare the gatekeeper's name in `permissions.modules`. |

There is no network: `fetch` fails (`globalOutbound: null`). An external service is reached only
through a gatekeeper. A module the extension did not declare is absent from `ctx`, and
`ctx.gatekeeper(name)` of an undeclared gatekeeper fails.

One version of an extension may serve many runs from the same warm sandbox (ADR 0043), so
module-scope variables can outlive a run. Keep per-call state inside the handler, and persist
anything that must last in `ctx.storage`.

## Checking an extension in a checkout

A shipped extension (a pack, `packs/<id>/`) is checked without a deployment by the `cos` command
(ADR 0405): `pnpm cos ext check packs/<id>` runs the checks `extension.check` runs (imports,
types, contract, formulas, automations, a dry-run reconcile on an empty local database) and
prints each issue with a file, the manifest path, the message and the fix where there is one;
`pnpm cos ext test packs/<id>` runs its tests and refuses a tool or automation that no test
names. The skills in `skills/` give the order of work.

## Testing an extension

`@composable-os/sdk/testing` runs tools with in-memory host modules and the host's permission rules:

```ts
import { createTestHost } from "@composable-os/sdk/testing";
import extension from "../index.ts";

const host = createTestHost(extension, {
  records: { organisation: [{ id: "org_1", name: "Acme" }] },
});
expect(host.issues).toEqual([]);                       // contract + formula checks
await host.runTool("setTier", { organisationId: "org_1", tier: "gold" });
expect(host.calls).toContainEqual(expect.objectContaining({ operation: "record.update", allowed: true }));
```

It fakes `record.create/get/update/delete/list` (every filter op), `<core>.get`,
`task.create/get/update/complete/list` and `notification.send`; pass `operations: { "query.sql":
(input) => … }` for anything else, `users` for who `notification.send` resolves, and `ai` to
replace the stand-in AI.

### Testing an automation

`host.runAutomation(name, options)` runs an automation in memory, start to finish:

```ts
const host = createTestHost(extension, {
  records: { "deals.deal": [{ id: "d1", name: "Acme", status: "won", owner: "usr_sarah" }] },
  users: [{ id: "usr_sarah", role: "member" }, { id: "usr_admin", role: "admin" }],
});
const run = await host.runAutomation("wonOnboarding", { record: { object: "deals.deal", id: "d1" } });
expect(run.error).toBeNull();
expect(run.undeclared).toEqual([]);                          // every effect was declared
expect(run.steps.map((s) => s.name)).toEqual(["createTasks", "notifyOwner", "wait", "notifyManager"]);
expect(run.steps[2]?.skippedMs).toBe(3 * 86_400_000);       // waits are skipped, and recorded
expect(run.notifications[0]?.userIds).toEqual(["usr_sarah"]);
```

Declared `conditions` are checked on the trigger record first (`matched: false` and nothing runs
when they fail). `step.do` runs its function; `step.sleep` and `step.waitForEvent` return at once
(pass `events: { <step>: payload }` for a wait's payload; default `null`, a timeout). A step name
that is not declared with the matching kind, or that runs twice, fails the run with
`undeclared_step`, as on the host. Options: `record`, `change`, `period`, `manual`, `approval`,
`events`, `runId`, `test`. The result lists `steps`, `writes`, `notifications`, `undeclared` and
`value`.

## Automations (`defineAutomation`, ADR 0028, ADR 0131)

An automation lives in `automations` of `defineExtension`. It declares what starts it, what it
checks, and every step it may take; the host renders the plain-English summary and step diagram
from those declarations (never from the code) and runs `run` durably on Cloudflare Workflows,
each `step.do` in the sandbox as actor `automation` under `extension:<id>`.

```ts
import { defineAutomation, defineExtension } from "@composable-os/sdk";

const wonOnboarding = defineAutomation({
  label: "Won deal → onboarding",
  description: "Creates onboarding tasks for the owner of a won deal and tells them.",
  trigger: { type: "fieldChanged", object: "deals.deal", field: "stage", to: { stageType: "won" } },
  steps: [
    {
      name: "createTasks",
      label: "Create onboarding tasks",
      writes: [{ object: "task", count: 2, titles: ["Kick-off call", "Set up account"],
                 assignTo: { field: "owner" }, linkedToTrigger: true }],
    },
    { name: "notifyOwner", notifies: [{ to: { field: "owner" }, message: "Deal won 🎉" }] },
    { name: "wait", kind: "sleep", duration: "3 days" },
    { name: "anyOpen", kind: "condition", label: "Any task still open?",
      clause: "any of those tasks are still open" },
    { name: "notifyManager", reads: ["task"],
      notifies: [{ to: { managerOf: "owner" }, message: "Onboarding not started for {record}" }] },
  ],
  async run(event, step, ctx) {
    const deal = event.record!;
    const ids = await step.do("createTasks", async () => { /* ctx.ops.call("task.create", …) */ });
    await step.do("notifyOwner", () => ctx.notify({ field: "owner" }, { title: "Deal won 🎉" }));
    await step.sleep("wait", "3 days");
    await step.do("notifyManager", async () => { /* check the tasks, then ctx.notify(...) */ });
  },
});

export default defineExtension({
  id: "acme", version: "1.0.0", contractVersion: 1,
  permissions: { write: ["task"], operations: ["notification.send"], modules: ["ops"] },
  automations: { wonOnboarding },
});
```

**Triggers.**

| `type` | Fields | Fires |
|---|---|---|
| `record` | `object`, `on: ["created" \| "updated" \| "deleted" \| "restored"]`, `includeBulk?` | after a record change commits (bulk changes only with `includeBulk`) |
| `fieldChanged` | `object`, `field`, `from?`, `to?`, `includeBulk?` | when the field changes; `from`/`to` are a value, `{ in: [...] }` or, on the object's stage field, `{ stageType: "open" \| "won" \| "lost" }` |
| `schedule` | `cron` (5 fields) | in the automation timezone (Settings → Automations) |
| `dateRelative` | `object`, `field` (date/datetime), `offsetDays` (−365…365) | once a day for each record, `offsetDays` days after its date (positive) or before it (negative: `-30` is 30 days before); 0 is the day itself |
| `dateRelative` in minutes | `object`, `field` (datetime), `minutesBefore` or `minutesAfter`: a number (0…10,080) or `{ field?, setting? }` (a number field of the record or one relation away, else a number setting; each with a `max` of at most 10,080) | within about a minute of that moment, once per record and value of the field; a moment missed by more than 15 minutes is not run (ADR 0570) |
| `manual` | `object`, `label`, `bulk?` | a button on the record page (and a bulk action on lists) |
| `approvalDecided` | `decision?`, `operation?`, `object?` | when a pending action is approved or rejected |
| `webhook` | `endpoint` (the id an admin set up), `events?` | on a verified delivery to that inbound webhook endpoint (the `webhook` gatekeeper, ADR 0113); the typed event is in `event.integration` |
| `syncEvent` | `event` (`SyncEventType`), `from?: "person" \| "organisation" \| "either"` | when email or calendar sync writes, changes or removes an activity (ADR 0112); the trigger record is that activity, and the extension needs `"activity"` in `permissions.read` |

**Connections.** An automation that reaches an external service declares `connections: [{ id,
gatekeeper, purpose }]` (`AutomationConnection`) and the gatekeeper in `permissions.modules`. A
person binds each one when the automation is approved or installed; until all are bound it does
not run. Steps call `ctx.gatekeeper(gatekeeper).call(id, resource, method, ...args)`.

**On or off.** `enabled: false` installs the automation turned off, for a person to turn on under
Automations. Only the first install reads it.

**Conditions.** `conditions` is a view filter (`{ field, op, value }`, `and`, `or`) on the
trigger record, checked before a run starts and shown in the summary ("if its status is Open").

**Steps and intents.** Each step has a camelCase `name` (unique) and an optional `label`:
- `do` (default): `reads`, `writes` (`{ object, action?, count?, titles?, assignTo?,
  linkedToTrigger? }`), `notifies` (`{ to, message, body? }`: the title and body as written, `{record}` = the trigger record's title; the host summary quotes them),
  `calls` (other operations);
- `sleep`: `duration` (`"3 days"`, `"90 minutes"`, ms);
- `waitForEvent`: `event` (letters, digits, `-`, `_`), `timeout?` (default 7 days);
- `condition`: `label` (the question on the diagram) and `clause?` (how the summary says it).

Recipients: `{ field }` (a `user` field of the trigger record), `{ managerOf }` (that user's
manager: the admins while users have no manager field), `{ userId }`, `"admins"`, `"actor"` (who
started a manual run).

**`run(event, step, ctx)`.** `event` has `automation`, `runId`, `trigger`, `record` (`object`,
`id`, `data`, `title`), `change` (`action`, `diff`), `period`, `manual`, `approval` and `test`.
`step.do(name, fn)` runs `fn` once and stores its result (a resumed run gets the stored value; a
throw is retried with backoff); `step.sleep(name, duration)` and `step.waitForEvent(name)` are
durable waits. Only declared names of the matching kind are allowed. Keep side effects inside
`step.do`: `run` itself is replayed from the start on every resume. `ctx` is the tool `ctx` plus
`ctx.notify(to, { title, body?, link?: "record" | "run" })`, which calls `notification.send`
(needs it in `permissions.operations`) with a per-step dedupe key, so a retried step notifies once.

**`onRejected`.** When a write in a run needs approval the run pauses; if a person rejects it the
run follows `onRejected`: `"stop"` (default, run cancelled), `"continue"`, or `{ notify, message? }`.

**Rails.** Host maxima: 60 runs/minute and 500 writes/hour per automation. Runs over the minute's
rail wait their turn and start on the next ticks, never dropped (ADR 0573); more writes in an hour
pause the automation and notify admins (the runs it held back start once it is resumed). Cascade
depth 3, no self-retrigger on the same record in one cascade,
updates to one record debounced. `rails` may only be stricter (`maxRunsPerMinute`,
`maxWritesPerHour`, `debounceSeconds`).

**Test mode.** `automation.test { id, record }` (also an MCP tool) dry-runs the automation against
a real record through the simulation overlay: nothing is written, waits are skipped and shown, and
the report lists the writes, notifications and approvals the real run would make.

**Checks.** `extension.check` reports, among others: unknown objects or fields, a `dateRelative`
field that is not a date, `{ stageType }` off the stage field, an invalid cron, repeated or
non-camelCase step names, recipients that are not user fields, writes without write permission,
notifying without `notification.send`, and waits adding up to more than 365 days.

### Archetypes (ADR 1140)

An archetype is a shape an object spreads: `archetypes.<name>(options)` returns an `ArchetypePart`
(fields and behaviours, written with the object's field names), and `adopt(part, own)` merges the
object's own parts onto it, returning a plain `ObjectSpec` with an `archetype` mark. The result is
exactly what you could write by hand.

- **Only add.** `own` adds fields, settings the archetype left out, appended list items (more
  `indexes`, more `requiredByType` fields), states (`states: { add: [{ value, label }] }`) and
  moves (`states: { moves }`). Naming one of the archetype's fields, states, moves (the same `to`
  from a same `from`) or behaviour settings again throws `ArchetypeAdoptError`, naming each.
- **Field maps.** An object already holding data keeps its names: `archetypes.held({ …, fields:
  { holder: "person" } })`. `own.order` lists every field once to keep the order the object had.
- **What goes with the object.** An archetype may also give, in `alongside`, set-up objects (a
  staged record's `pipeline` and `stage`), views and record tabs it offers, and the settings its
  behaviours read. `adoptAlongside(part, own)` takes them: every set-up object, under its name,
  with `own.objects.<name>` added as `adopt` adds (its label, description, place and seeds are the
  pack's); each offered view or tab the pack names in `own.views` / `own.recordTabs`, under the
  `key` it gives, with its words and columns added; and the settings. Spread the result's
  `objects`, `views`, `recordTabs` and `settings` into the manifest. It only adds, as `adopt`.
- **Writing one.** `defineArchetype({ name, parts, build: (options, field) => object, alongside?:
  (options, field) => ({ objects, views, recordTabs, settings }) })` in `src/archetypes/<name>.ts`,
  exported from `src/archetypes/list.ts`. `build` and `alongside` name every field through
  `field(part)`.
- **Built:** `archetypes.staged({ object: "<pack>.<object>", noun, defaultPipeline?, lostReasons?,
  requirable?, stageObject?, words?, fields? })` (stage 89 step 2, ADR 1920): the record's
  `pipeline`, `stage`, read-only `status` and `closedAt`, `lostReason` and `owner`, wired to the
  `stages` behaviour; with it the `pipeline` and `stage` set-up objects, and the views `board` (by
  stage), `open` and `mine`. No seeds. With `lostReasons` a lost stage needs the lost reason;
  without, there is no such field. With `defaultPipeline` there is a setting for it; without, a
  record's pipeline is required. `requirable` lists the fields a stage may require. `stageObject`
  names the stage object something else, and `words` changes the labels of the stage, the owner, the
  closed date and the three statuses. Every shipped object with `stages` takes it: Deals, Jobs and
  the Pipelines card.
- **Snapshot.** Every shipped object's expanded manifest is committed in
  `products/test/__snapshots__/expanded-objects.json` (`products/test/expanded-objects.test.ts`): a
  change to an archetype shows its effect on each object that took it.

## Exports

- `@composable-os/sdk`: `defineExtension`, `defineTool`, `defineAutomation`, `z`, field types
  (`FIELD_TYPES`, `LOSSLESS_TYPE_CHANGES`), the manifest (`toManifest`, `validateManifest`,
  `manifestSchema`), permissions (`checkGrant`), archetypes (`archetypes`, `adopt`,
  `adoptAlongside`, `defineArchetype`) and the sandbox dispatcher (`runExtension`).
- `@composable-os/sdk/formula`: `parseFormula`, `compileFormula`, `checkFormula`, `FORMULA_FUNCTIONS`.
- `@composable-os/sdk/testing`: `createTestHost` (`runTool`, `runAutomation`).
