// Every piece of module-level state in the code the host's Workers load, with what it is and why it
// is safe on a host that serves many clients (stage 66 step 5, ADR 0617). Read by
// scripts/check-module-state.mjs, which fails on state that is not here and on an entry whose
// state is gone.
//
// Each entry is `"<file>#<name>": [decision, why]`. The decisions:
// - `client`: kept apart per client. Core's own use `clientState` (packages/core/src/client-scope.ts)
//   and do not appear here; these are keyed by something that is one client's (its environment,
//   its database, one call's write queue or context, a connection's object, a secret).
// - `independent`: holds nothing of any client's: code registered at load, constants worked out
//   once, the deployment's own values, a counter, a log line's dedupe.
// - `call`: lives for one request or call (an AsyncLocalStorage), or runs only in a browser.
//
// What the check cannot see, for reviewers: a container exported and changed from another file, an
// alias of a container (`const m = cache; m.set(…)`), and state made by a call at module level (a
// closure a factory returns, a registry object a function builds).
//
// Adding a cache? Key it by client first: in packages/core, `clientState(() => …)`; elsewhere a
// WeakMap keyed by the client's environment (on a single client, one slot, as `SINGLE_CLIENT`
// does in apps/app/src/server/operations.ts). Then list it here, saying what it is keyed by.

const BROWSER = "runs in the browser only: one person's page";
const PER_CALL = "keyed by one call's write queue or context, gone with the call";
const BY_ENV = "keyed by the environment object: on a many-client host each client's is its own";
const CODE = "code registered at load (the release's), no record or setting";
const ONCE = "worked out once from the code's own constants";
const LOG = "only quiets a repeated log line; holds no record";

export const MODULE_STATE = {
  // --- apps/app: the operator process (stage 70 step 4), one command a run ---------------------
  "apps/app/src/node/operator.ts#unavailableBucket": [
    "independent",
    "a proxy that refuses every use: holds nothing, of any client's or otherwise",
  ],
  // --- apps/app: the browser's -------------------------------------------------------------
  "apps/app/src/components/filter-builder/model.ts#nextId": ["call", BROWSER],
  "apps/app/src/components/review/capture.ts#installed": ["call", BROWSER],
  "apps/app/src/components/integrations/configurator/configurator-form.tsx#specIds": [
    "call",
    BROWSER,
  ],
  "apps/app/src/components/integrations/configurator/configurator-form.tsx#nextSpecId": [
    "call",
    BROWSER,
  ],
  "apps/app/src/components/screens/screens.tsx#lastRefusalAsk": ["call", BROWSER],
  // A screen's code, loaded on hover (ADR 1250): the build's own modules, no record or setting.
  "apps/app/src/components/screens/screens.tsx#loadedScreens": ["call", BROWSER],
  "apps/app/src/components/screens/screens.tsx#loadingScreens": ["call", BROWSER],
  "apps/app/src/components/views/object-views.tsx#askedFor": ["call", BROWSER],
  // The way back from a record and search's "Opened lately" (ADR 2700): never written to the browser.
  "apps/app/src/lib/back-trail.ts#trails": ["call", BROWSER],
  "apps/app/src/lib/back-trail.ts#opened": ["call", BROWSER],
  "apps/app/src/lib/back-trail.ts#whose": ["call", BROWSER],
  // The tab's one live socket and the queries it watches (stage 74 step 3).
  "apps/app/src/lib/live.ts#hub": ["call", BROWSER],
  "apps/app/src/lib/live.ts#liveKeys": ["call", BROWSER],
  "apps/app/src/lib/live.ts#keyListeners": ["call", BROWSER],
  // What the open screens read, by the page's own QueryClient (ADR 2900).
  "apps/app/src/lib/open-screens.ts#byClient": ["call", BROWSER],
  "apps/app/src/lib/page-reads.ts#openPage": ["call", BROWSER],
  "apps/app/src/components/views/list-reads.ts#openView": ["call", BROWSER],
  // The router a part is drawn with to find its reads, by the QueryClient made with it.
  "apps/app/src/lib/screen-reads.ts#routers": [
    "call",
    "keyed by the page's QueryClient, made with its router: one a request on the server",
  ],
  "apps/app/src/lib/scroll-memory.ts#offsets": ["call", BROWSER],
  "apps/app/src/routes/_app/settings/checklists.tsx#nextKey": ["call", BROWSER],
  "apps/app/src/routes/_app/settings/notes.tsx#nextRow": ["call", BROWSER],
  "apps/app/src/routes/blocks.tsx#linkedFormBlock": ["call", BROWSER],
  // The plan editor's keys of the prices just added, never saved (stage 151).
  "packs/memberships/client/plan-form.ts#made": ["call", BROWSER],
  // What the plan editor just saved, said once on the list that opens in its place (stage 151).
  "packs/community/blocks/community-challenges/challenges-screen.tsx#justDone": ["call", BROWSER],
  "packs/memberships/blocks/memberships-plan-editor/plans-and-passes.tsx#justSaved": [
    "call",
    BROWSER,
  ],
  "packs/offers/blocks/offers-editor/offers.tsx#justSaved": ["call", BROWSER],

  // --- apps/app: the server's --------------------------------------------------------------
  "apps/app/src/server/live/upgrade.ts#offers": [
    "call",
    "keyed by one upgrade request, gone with it (stage 74 step 2)",
  ],
  "apps/app/src/server/ai.ts#devVectors": [
    "client",
    "the in-memory stand-in (AI_FAKE_MODEL), one per client environment",
  ],
  "apps/app/src/server/ai.ts#drains": [
    "client",
    "the embedding drain, one per client's database (one slot on a single client)",
  ],
  "apps/app/src/server/assistant/thread.ts#outboxes": [
    "call",
    "keyed by one running turn (its events waiting to be written), gone with it (stage 72 step 3)",
  ],
  "apps/app/src/server/assistant/thread.ts#holds": [
    "call",
    "keyed by one running turn (its hold on the thread's lock), gone with it (stage 72 step 3)",
  ],
  "apps/app/src/server/assistant/voice.ts#fakes": [
    "independent",
    "the speech stand-ins of local development and e2e (AI_FAKE_VOICE), never on a deployment",
  ],
  "apps/app/src/server/http/api.ts#surfaces": ["client", BY_ENV],
  "apps/app/src/server/http/bound.ts#noticeAt": [
    "client",
    "when each client environment's no-visitor notice was tried (one slot on a single client)",
  ],
  "apps/app/src/server/http/bound.ts#surfaces": ["client", BY_ENV],
  "apps/app/src/server/mcp/consent.ts#themeScriptHash": ["independent", ONCE],
  "apps/app/src/server/mcp/handler.ts#oauthEnvs": ["client", `${BY_ENV}, then by origin`],
  "apps/app/src/server/mcp/handler.ts#storeEnvs": [
    "client",
    `${BY_ENV}: its copy with its own OAuth store`,
  ],
  "apps/app/src/server/mcp/tools.ts#inputSchemas": [
    "independent",
    "a pure function of the operation object it is keyed by",
  ],
  "apps/app/src/server/mcp/tools.ts#describedSchemas": [
    "independent",
    "a pure function of the operation object it is keyed by",
  ],
  "apps/app/src/server/operations.ts#shippedInstalls": [
    "client",
    "the shipped extensions' check or install, once per client environment (one slot on a single client)",
  ],
  "apps/app/src/server/person-codes.ts#cached": [
    "client",
    "keyed by the auth secret the keys are derived from: a client's keys are only its secret's",
  ],
  "apps/app/src/server/request-env.ts#current": ["call", "the request's environment"],
  "apps/app/src/server/request-env.ts#deployment": [
    "independent",
    "the deployment's own environment, set once at start (stage 68 step 7)",
  ],
  "apps/app/src/server.ts#host": ["independent", "the process's one host, started once"],
  "apps/app/src/server.ts#restarting": [
    "independent",
    "under pnpm dev, the one restart of the host after an edit; never in a deployment",
  ],
  "packages/core/src/ages/adults.ts#leavingNow": ["client", PER_CALL],
  "packages/core/src/repeats/made.ts#made": ["independent", CODE],
  "packages/core/src/held.ts#process_": [
    "independent",
    "the process's held work, which shutdown waits for; no record",
  ],
  "apps/runner/src/runner.ts#started": [
    "independent",
    "the deployment's own environment the runner was started with, once (stage 68 step 7)",
  ],
  "apps/app/src/server/request-env.ts#inFlight": ["call", "one object per request in flight"],

  // --- apps/runner ---------------------------------------------------------------------------
  "apps/runner/src/connections/lock.ts#held": [
    "call",
    "the connection locks one call holds (an AsyncLocalStorage), keyed by schema and connection",
  ],
  "apps/runner/src/connections/modules/fake.ts#mailboxes": [
    "independent",
    "the fake provider's mailboxes by address: development and tests only, never on a host of many clients (ADR 0616)",
  ],
  "apps/runner/src/connections/modules/payments.ts#sending": [
    "independent",
    "the fake payments provider's deliveries on their way, so a test can wait for them: development and tests only, never on a host of many clients (ADR 0616); holds no record",
  ],
  "apps/runner/src/automations/engine.ts#engines": [
    "client",
    "each scope's workflow engine, by the scope's database handle (stage 68 step 8)",
  ],
  "apps/runner/src/automations/engine.ts#testOptions": [
    "independent",
    "tests only: the engines' clock and step wrapper; empty in a deployment",
  ],
  "apps/runner/src/executor/in-host.ts#releaseHashes": [
    "independent",
    "the content hash of each of the release's own packs, by id",
  ],
  "apps/runner/src/executor/in-host.ts#versionHashes": [
    "client",
    "the content hash of each installed version, keyed by the client's database",
  ],
  "apps/runner/src/executor/in-host.ts#packRun": [
    "call",
    "which pack a run's code belongs to (an AsyncLocalStorage)",
  ],
  "apps/runner/src/executor/in-host.ts#listening": [
    "independent",
    "whether the process listens for a pack's unhandled failures: once",
  ],
  "apps/runner/src/extensions/shipped-list.ts#orgCache": [
    "client",
    "a client's own extensions, by client environment then content hash",
  ],
  "apps/runner/src/extensions/shipped-stamp.ts#listHashes": [
    "client",
    "the hash of a client's shipped list, by client environment (one slot on a single client)",
  ],

  // --- packs ---------------------------------------------------------------------------------
  "packs/forms/client/page.ts#scriptHash": ["independent", ONCE],
  // The wall screen's sound (stage 83 step 5): the TV page's one audio output.
  "packs/signage/blocks/signage-tv/beep.ts#context": ["call", BROWSER],

  // --- packages/auth -------------------------------------------------------------------------
  "packages/sdk/src/display.ts#digitsByCurrency": [
    "independent",
    "decimal places of a currency code, from Intl",
  ],
  "packages/client/src/session.ts#byStore": [
    "client",
    "keyed by a device app's own token store object (one person's sessions on one device); the host never makes a tokenSession",
  ],
  "packages/auth/src/better-auth.ts#isolateSecret": [
    "independent",
    "a random key for a host with no secret at all; a many-client host's client always has its derived CLIENT_ADDRESS_SECRET (ADR 0616), and its rate-limit keys carry the client",
  ],
  "packages/auth/src/better-auth.ts#hmacKeys": [
    "client",
    "keyed by the secret the key is imported from",
  ],
  "packages/auth/src/index.ts#betterAuthCache": ["client", BY_ENV],
  "packages/auth/src/index.ts#requestScopeOf": [
    "independent",
    "how to read the request in flight, given once at load: no client's data",
  ],
  "packages/auth/src/index.ts#staffCodes": ["client", BY_ENV],
  "packages/auth/src/index.ts#customerIdentityCache": ["client", BY_ENV],
  "packages/auth/src/index.ts#customerGiven": ["client", BY_ENV],
  "packages/auth/src/index.ts#practitionerGiven": ["client", BY_ENV],
  "packages/auth/src/index.ts#practitionerIdentityCache": ["client", BY_ENV],

  // --- packages/core -------------------------------------------------------------------------
  "packages/core/src/ai/client.ts#instanceRole": [
    "independent",
    "the box's own role credentials (IMDS), the same for every client",
  ],
  "packages/core/src/ai/roles.ts#warnedLegacy": ["independent", LOG],
  "packages/core/src/allowance/records.ts#recordUpdate": ["independent", CODE],
  "packages/core/src/allowance/records.ts#zones": ["client", PER_CALL],
  "packages/core/src/allowance/records.ts#pending": ["client", PER_CALL],
  "packages/core/src/assignment/index.ts#states": ["client", PER_CALL],
  "packages/core/src/assistant/fake.ts#callCounter": [
    "independent",
    "the fake model's counter of calls, for ids in tests",
  ],
  "packages/core/src/assistant/routines.ts#agentStarter": ["independent", CODE],
  "packages/core/src/automations/cron.ts#formatters": [
    "independent",
    "Intl formatters by time zone",
  ],
  "packages/core/src/automations/sources.ts#sources": ["independent", CODE],
  "packages/core/src/build/copy.ts#rebuilding": [
    "client",
    "the preview copy's rebuilds under way, keyed by its client (BuildPreview.key), each gone once they end",
  ],
  "packages/core/src/capacity/records.ts#simulated": ["client", PER_CALL],
  "packages/core/src/client-scope.ts#store": [
    "independent",
    "the deployment's AsyncLocalStorage of client scopes, given once at load",
  ],
  "packages/core/src/client-scope.ts#unscopedScope": [
    "independent",
    "what code outside every scope gets: refused on a many-client host",
  ],
  "packages/core/src/contact/suppression.ts#salts": [
    "client",
    "keyed by the database handle, one request's of one client",
  ],
  "packages/core/src/content/cache.ts#store": [
    "independent",
    "the runtime's cache object; each entry's key holds the random epoch of the client's own database (core_content_generation)",
  ],
  "packages/core/src/customers/portal.ts#unreadable": ["independent", LOG],
  "packages/core/src/devices/secret.ts#keys": ["client", "keyed by the secret it is imported from"],
  "packages/core/src/live/ticket.ts#keys": [
    "client",
    "keyed by the client's staff auth secret the ticket key is derived from",
  ],
  "packages/core/src/misses/enforce.ts#undo": ["independent", CODE],
  "packages/core/src/build/preview.ts#keys": [
    "client",
    "keyed by the client's staff auth secret the preview ticket key is derived from",
  ],
  "packages/core/src/errors.ts#BY_RULE": [
    "independent",
    "the error table by rule code, worked out once from the code's own REFUSALS",
  ],
  "packages/core/src/errors.ts#BY_UNIQUE": [
    "independent",
    "the error table's unique keys, worked out once from the code's own REFUSALS",
  ],
  "packages/core/src/errors.ts#failures": [
    "call",
    "keyed by the operation error one failed call made, gone with it",
  ],
  "packages/core/src/errors.ts#hasStock": [
    "independent",
    "a lookup function set at load; what it reads is the client's schema",
  ],
  "packages/core/src/extensions/schema.ts#schemaReads": [
    "independent",
    "keyed by a loaded definition, which one client's registry made and holds",
  ],
  "packages/core/src/extensions/tools.ts#cache": [
    "independent",
    "a pure function of its key, the whole declaration the operation is made from",
  ],
  "packages/core/src/fields/index.ts#listed": [
    "client",
    "keyed by the client's own registry of objects, gone when its schema is read again",
  ],
  "packages/core/src/fields/field-types.ts#zones": ["independent", "the runtime's time zone names"],
  "packages/core/src/ids.ts#lastTime": ["independent", "the id clock: time and randomness only"],
  "packages/core/src/ids.ts#lastRandom": ["independent", "the id clock: time and randomness only"],
  "packages/core/src/lends/free.ts#batches": ["client", PER_CALL],
  "packages/core/src/occupies/index.ts#batches": ["client", PER_CALL],
  "packages/core/src/operation.ts#HOST_TOOLS": ["independent", CODE],
  "packages/core/src/operation.ts#AUDITED_READS": ["independent", "operation names, from code"],
  "packages/core/src/operation.ts#PEOPLE_ONLY_AUDIT": ["independent", "operation names, from code"],
  "packages/core/src/operations/screens.ts#built": [
    "independent",
    "the release's own built screens, set once by the host",
  ],
  "packages/core/src/intake/submit.ts#passedTokens": ["client", PER_CALL],
  "packages/core/src/operations/screens.ts#unreadable": ["independent", LOG],
  "packages/core/src/orders/moves.ts#movingNow": ["client", PER_CALL],
  "packages/core/src/photos/links.ts#keys": [
    "client",
    "keyed by the client's staff auth secret the photo address key is derived from",
  ],
  "packages/core/src/photos/maker.ts#maker": [
    "independent",
    "the process's one picture thread, given at start: it holds nothing of a client's between pictures",
  ],
  "packages/core/src/person-stops/may.ts#computed": ["independent", CODE],
  "packages/core/src/public-limits.ts#loggedAt": ["independent", LOG],
  "packages/core/src/rate-limit.ts#warned": ["independent", LOG],
  "packages/core/src/records/follows.ts#budgets": ["client", PER_CALL],
  "packages/core/src/records/move-hooks.ts#moveHooks": ["independent", CODE],
  "packages/core/src/records/move-hooks.ts#everyMoveHooks": ["independent", CODE],
  "packages/core/src/records/stream.ts#host": [
    "independent",
    "a single-client deployment's video host, from its own env; never set on a many-client host",
  ],
  "packages/core/src/records/stream.ts#resolve": [
    "independent",
    "how a many-client host finds the current client's video host (one per client, creator-checked)",
  ],
  "packages/core/src/recurring/bookkeeping.ts#batches": ["client", PER_CALL],
  "packages/core/src/recurring/index.ts#writer": ["independent", CODE],
  "packages/core/src/routine-mail/host-kinds.ts#declared": ["independent", CODE],
  "packages/core/src/staffing/changes.ts#gatheredBy": ["client", PER_CALL],
  "packages/core/src/staffing/index.ts#batches": ["client", PER_CALL],
  "packages/core/src/stock/low.ts#gatheredBy": ["client", PER_CALL],
  "packages/core/src/stock/moves.ts#openParents": ["client", PER_CALL],
  "packages/core/src/time/local.ts#offsetFormatters": [
    "independent",
    "Intl formatters by time zone",
  ],
  "packages/core/src/visibility/access.ts#kinds": ["independent", CODE],
  "packages/core/src/visibility/circle.ts#ready": ["client", PER_CALL],
  "packages/core/src/visibility/circle.ts#settled": ["client", PER_CALL],
  "packages/core/src/visibility/writes.ts#recordWriter": ["independent", CODE],
  "packages/core/src/visibility/writes.ts#coreWriters": ["independent", CODE],

  // --- packages/db ---------------------------------------------------------------------------
  "packages/db/src/client-bindings.ts#objectIdClient": [
    "client",
    "which client each Durable Object id was made for, checked on use",
  ],
  "packages/db/src/client-environment-build.ts#clientOfEnvironment": [
    "client",
    "which client each environment object is",
  ],
  "packages/db/src/client-environment-build.ts#environmentNameOf": [
    "client",
    "which of its environments (live, staging) each client environment object is",
  ],
  "packages/db/src/client-environment-build.ts#environmentOfView": [
    "client",
    "each object's view of its client's environment, by view (#520)",
  ],
  "packages/db/src/client-draft.ts#liveOfDraft": [
    "client",
    "which client environment each draft scope was made over, keyed by the draft scope (stage 87)",
  ],
  "packages/db/src/client-objects.ts#insideCall": [
    "call",
    "whether a call is already inside a checked one: one call's (#520)",
  ],
  "packages/db/src/client-objects.ts#enterScope": [
    "independent",
    "how an object's call enters its client's scope: the host Worker's, given once at load",
  ],
  "packages/db/src/client-environment.ts#directories": [
    "client",
    "the directory per host env; it keys every client's environment by client",
  ],
  "packages/db/src/client-environment.ts#singleOnPostgres": [
    "client",
    "a single-client deployment's env with DB its one schema's handle, keyed by that env (one client)",
  ],
  "packages/db/src/handle.ts#databases": ["client", "the database each handle reaches, by handle"],
  "packages/db/src/postgres.ts#statementOf": [
    "client",
    "keyed by one failed statement's error object, gone with it: the statement's text, no value",
  ],
  "packages/db/src/postgres.ts#uniqueColumns": [
    "client",
    "keyed by the connection, then the client's schema and an index's name: the index's column names, no row",
  ],
  "packages/db/src/postgres.ts#identities": [
    "client",
    "one identity object per Postgres connection and client schema, what databaseOf gives a handle",
  ],
  "packages/db/src/postgres.ts#places": [
    "client",
    "the connection and client schema each Postgres handle was made for, by handle",
  ],
  "packages/db/src/query-sql.ts#typeNames": [
    "independent",
    "the names of Postgres's own types by OID (below 16384), the same in every database; no row",
  ],
  "packages/db/src/postgres-fleet.ts#connections": [
    "independent",
    "one connection source per Hyperdrive binding (the host's), holding no socket, row or client",
  ],
  "packages/db/src/registry-hpke.ts#SEALING_SUITE": [
    "independent",
    "the HPKE suite: algorithms, no key",
  ],
  "packages/db/src/registry-secrets.ts#importedRoot": [
    "independent",
    "the host's own root key as imported; what it derives is per client",
  ],

  "packages/core/src/carried-clock.ts#deployedTest": [
    "independent",
    "whether the deployment itself is a test environment (its COS_TEST_ENVIRONMENT var, local development), read only where no client scope is held: a single client; on a many-client host each client's comes from its stamp",
  ],

  "packages/core/src/product.ts#deployedProduct": [
    "independent",
    "the deployment's own product (its COS_PRODUCT var, or COS_PRESET), read only where no client scope is held: a single client; on a many-client host each client's comes from its scope",
  ],
  "packages/core/src/product.ts#deployedDefinition": [
    "independent",
    "the deployment's own bespoke product, read from BLOBS by the hash its COS_PRODUCT_DEFINITION var pins (stage 81 step 6), read only where no client scope is held: a single client",
  ],
  "packages/core/src/product.ts#definitionRefused": [
    "independent",
    "whether the deployment's own pinned product was refused (it then runs with none), read only where no client scope is held: a single client",
  ],

  // --- packages/product and packages/sdk -----------------------------------------------------
  "packages/product/src/node.ts#warned": [
    "independent",
    "Node build scripts only (never a Worker): says once that the old variable name is now COS_HOST (stage 81 step 1)",
  ],
  "packages/product/src/index.ts#deployedLabel": [
    "independent",
    "the deployment's own product label (its COS_PRODUCT_LABEL var), what a client with no label of its own and code outside every client's scope read; a client's own label comes from its scope (clientLabel)",
  ],
  "packages/product/src/index.ts#clientLabel": [
    "independent",
    "code registered at load: reads the label of the scope the code runs in (core's AsyncLocalStorage), holds none itself",
  ],
  "apps/app/src/components/product-glossary.ts#read": [
    "independent",
    "the product's words as the open page carries them, read once in the browser; the server never writes it (it asks currentGlossary per request)",
  ],
  "packages/sdk/src/testing.ts#sequence": [
    "independent",
    "the SDK's test harness's id counter; never in a Worker",
  ],

  "packages/gatekeeper-doors/src/fake.ts#doors": [
    "independent",
    "the made-up lock company's doors: development and tests only, never on a host of many clients (ADR 2500)",
  ],
  "packages/gatekeeper-push/src/fake.ts#ledger": [
    "independent",
    "the fake push provider's phones (what they showed): development and tests only, never on a host of many clients (ADR 2080)",
  ],
  "packages/gatekeeper-push/src/direct.ts#tokens": [
    "independent",
    "the signed tokens for Apple and Google, by the key they were made with (two keys never share one); the provider is never on a host of many clients (ADR 2080)",
  ],
  "packages/gatekeeper-push/src/direct.ts#sessions": [
    "independent",
    "Apple's open connection by its address: a socket, no record; each call carries its own token",
  ],
  "packages/gatekeeper-text/src/fake.ts#ledger": [
    "independent",
    "the fake text provider's phones (what it sent, the codes): development and tests only, never on a host of many clients (ADR 0616)",
  ],
  "apps/runner/src/connections/modules/email.ts#certificates": [
    "independent",
    "Amazon SNS's public signing certificates by their URL: the same for every client, no record",
  ],
  "packages/gatekeeper-payments/src/kv.ts#lanes": [
    "independent",
    "the last call waiting on each fake payments ledger, so its calls run one at a time: a promise's tail, no record; the fake is never on a host of many clients (ADR 0616)",
  ],
};
