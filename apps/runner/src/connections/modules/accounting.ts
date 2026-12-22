// The accounting gatekeeper in the connections process (stage 61, ADRs 0880 and 1660): the
// contract's session served for any accounting system, and the fake books as the first system.
// The contract, its input checks, what a person reads of a write and the fake books themselves
// are `packages/gatekeeper-accounting`, as they were when the gatekeeper was a Worker (deleted in
// stage 73 step 9, brought back here when a product needed it, ADR 1310 decision 29).
//
// `accountingGatekeeper` makes a gatekeeper from a system: it checks every input, records each
// read as an observation, journals each write as an outbound action (`accounting.contact`,
// `accounting.post`, `accounting.void`), describes it to a person, and applies it through
// `applyWrite` exactly once (claimed before it is sent). Contacts and entries may be approved
// automatically, because the host's outbox does the approving; a void never is. The books' ref a
// write named is kept on its journal row for the host to read straight after (`appliedRef`,
// ADR 0882).
import type { CrmDb } from "@composable-os/db";
import {
  type AccountingBooks,
  type AccountingSystem,
  type AccountingWrite,
  applyWrite,
  describeWrite,
  FAKE_WRITE_METHODS,
  FakeBooks,
  type FakeBooksState,
  fakeBooksState,
  kindOfWrite,
  MAX_CONTACT_CANDIDATES,
  parseContactInput,
  parseContactQuery,
  parseDocumentInput,
  parseMoneyInput,
  parseReference,
  parseStatusRefs,
  parseSummaryInput,
  parseTransferInput,
  parseVoidInput,
  refuse,
  type StoredWrite,
} from "../../../../../packages/gatekeeper-accounting/src/index.ts";
import TYPES_CODE from "../../../../../packages/gatekeeper-accounting/src/types.txt";
import {
  ActionApplyError,
  ActionOutcomeUnknownError,
  taggedApplyError,
} from "../../../../../packages/gatekeeper-payments/src/errors.ts";
import type {
  AccountContext,
  Gatekeeper,
  ResourceContext,
  ResourceDescription,
  Session,
  SessionContext,
  Store,
  SupportedResource,
} from "../gatekeeper.ts";
import { stateStore } from "../store.ts";

/** What makes an accounting gatekeeper of one system. */
export interface AccountingGatekeeperOptions {
  vendor: string;
  /** For people: "Fake books (development)". */
  title: string;
  /** The system the resource's books are kept in; throws when the books are not set up. */
  system(context: ResourceContext): AccountingSystem;
  resources: SupportedResource[];
  /** Checks a resource URL against the account and gives it as it is bound, or throws. */
  resourceUrl(account: AccountContext, url: string): Promise<string>;
  /** Forgets the account's credentials. */
  revoke?(account: AccountContext): Promise<void>;
  configureReads?: readonly string[];
  configure?: Gatekeeper["configure"];
}

type JournalBody = StoredWrite & {
  /** Taken before the books are called: a claim found later means the outcome is unknown. */
  claimed?: boolean;
  /** A terminal failure: every later apply answers with it, and calls no books. */
  failed?: { outcome: "refused" | "unknown"; message: string };
  /** The books' ref of the record the write named, once applied. */
  ref?: string;
};

const UNKNOWN_OUTCOME =
  "The books may have taken this before the call was cut off: look its reference up before " +
  "sending it again.";

function sanitizeTitle(text: string): string {
  return text.replace(/[\r\n]+/g, " ").slice(0, 200);
}

export function accountingGatekeeper(options: AccountingGatekeeperOptions): Gatekeeper {
  const { title } = options;

  function session(context: SessionContext): Session {
    const observe = (heading: string, description: string) =>
      context.queue.authorizeObservation({
        title: sanitizeTitle(heading),
        description: `${description} (${title}).`,
      } as never);

    async function write(input: AccountingWrite) {
      // Refused now, not at apply, when the books are not set up at all.
      options.system(context);
      const stored: StoredWrite = { books: title, write: input };
      const id = await context.journal.add(structuredClone(stored) satisfies JournalBody);
      const { kind, autoApprovable } = kindOfWrite(input);
      const described = describeWrite(stored);
      try {
        await context.queue.submitAction(id, {
          title: described.title,
          description: described.description,
          ...(described.fields?.length ? { fields: described.fields } : {}),
          ...(described.descriptionIsComplete ? { descriptionIsComplete: true } : {}),
          implementsRevert: false,
          autoApprovable,
          actionKind: kind,
        });
      } catch (error) {
        // Refused by the host: never queued, and nothing to apply.
        await context.journal.set(id, "rejected");
        throw error;
      }
      const entry = await context.journal.get<JournalBody>(id);
      return entry?.status === "applied"
        ? { status: "sent", id, ref: entry.body.ref ?? null }
        : { status: "pending", id, ref: null };
    }

    return {
      async describeBooks() {
        const system = options.system(context);
        await observe("Read the books' settings", "Read the books' name, currency and lock date");
        return system.describeBooks();
      },
      async listAccounts() {
        const system = options.system(context);
        await observe("Read the books' accounts", "Read the chart of accounts, without numbers");
        return system.listAccounts();
      },
      async listTaxRates() {
        const system = options.system(context);
        await observe("Read the books' tax rates", "Read the tax rates");
        return system.listTaxRates();
      },
      async findContacts(query: unknown) {
        const parsed = parseContactQuery(query);
        const system = options.system(context);
        await observe(
          "Look a contact up in the books",
          `Looked contacts up by ${Object.keys(parsed).join(", ")}`,
        );
        return (await system.findContacts(parsed)).slice(0, MAX_CONTACT_CANDIDATES);
      },
      async documentStatus(refs: unknown) {
        const parsed = parseStatusRefs(refs);
        const system = options.system(context);
        await observe(
          "Read documents' status in the books",
          `Read whether ${parsed.length} document(s) are paid`,
        );
        return system.documentStatus(parsed);
      },
      async findByReference(reference: unknown) {
        const parsed = parseReference(reference);
        const system = options.system(context);
        await observe("Find an entry by its reference", `Looked up ${parsed}`);
        return system.findByReference(parsed);
      },
      upsertContact: (input: unknown) =>
        write({ kind: "contact", input: parseContactInput(input) }),
      postSummary: (input: unknown) => write({ kind: "summary", input: parseSummaryInput(input) }),
      postTransfer: (input: unknown) =>
        write({ kind: "transfer", input: parseTransferInput(input) }),
      postInvoice: (input: unknown) => write({ kind: "invoice", input: parseDocumentInput(input) }),
      postCreditNote: (input: unknown) =>
        write({ kind: "credit_note", input: parseDocumentInput(input) }),
      postPayment: (input: unknown) => write({ kind: "payment", input: parseMoneyInput(input) }),
      postRefund: (input: unknown) => write({ kind: "refund", input: parseMoneyInput(input) }),
      voidDocument: (input: unknown) => write({ kind: "void", input: parseVoidInput(input) }),
    } as Session;
  }

  return {
    vendor: options.vendor,
    describe: () => ({ displayName: title, autoProvisionsAccount: true }),
    types: () => TYPES_CODE,

    async provision() {
      // Nothing to make: a set of books is bound as a resource.
    },

    async describeAccount() {
      return { label: title };
    },

    async revoke(account) {
      await options.revoke?.(account);
    },

    async supportedResources() {
      return options.resources;
    },

    async bind(account, url): Promise<ResourceDescription> {
      const bound = await options.resourceUrl(account, url);
      const resource = options.resources[0];
      if (!resource) throw new Error("This accounting gatekeeper offers no books");
      return {
        url: bound,
        pattern: resource.urlPattern,
        title,
        tsType: "AccountingSession",
        bindingName: "BOOKS",
      };
    },

    ...(options.configureReads ? { configureReads: options.configureReads } : {}),
    ...(options.configure ? { configure: options.configure } : {}),

    session,

    /**
     * Applies a write, once. A failure is thrown with what came of it in front of its message
     * (`[apply-outcome:<outcome>] `): `refused` (nothing written, the refusal's code after it),
     * `unknown` (it may have been written: look the reference up), `retryable` (nothing was sent;
     * the action is pending again).
     */
    async apply(context, action) {
      const entry = await context.journal.get<JournalBody>(action);
      if (!entry) throw taggedApplyError(new Error(`Unknown pending action: ${action}`));
      if (entry.status === "applied") return;
      const body = entry.body;
      if (body.failed) {
        throw taggedApplyError(
          body.failed.outcome === "refused"
            ? new ActionApplyError(body.failed.message)
            : new ActionOutcomeUnknownError(body.failed.message),
        );
      }
      if (entry.status === "rejected") {
        throw taggedApplyError(new ActionApplyError(`Action ${action} is no longer pending.`));
      }
      if (body.claimed) {
        // Claimed by a call that never finished: the books may have taken it.
        await context.journal.set(action, "rejected", {
          ...body,
          claimed: false,
          failed: { outcome: "unknown", message: UNKNOWN_OUTCOME },
        });
        throw taggedApplyError(new ActionOutcomeUnknownError(UNKNOWN_OUTCOME));
      }
      // The books are written once: a crash between their answer and the journal's is an unknown
      // outcome, which the host resolves by looking the reference up, never by sending again.
      await context.journal.set(action, "pending", { ...body, claimed: true });
      let ref: string | null;
      try {
        let system: AccountingSystem;
        try {
          system = options.system(context);
        } catch (error) {
          // Checked before anything is sent, so nothing was written.
          throw refuse("unavailable", error instanceof Error ? error.message : String(error));
        }
        ref = await applyWrite(system, body.write);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (error instanceof ActionApplyError || error instanceof ActionOutcomeUnknownError) {
          await context.journal.set(action, "rejected", {
            ...body,
            claimed: false,
            failed: { outcome: error instanceof ActionApplyError ? "refused" : "unknown", message },
          });
        } else {
          await context.journal.set(action, "pending", { ...body, claimed: false });
        }
        throw taggedApplyError(error);
      }
      await context.journal.set(action, "applied", {
        ...body,
        claimed: false,
        ...(ref ? { ref } : {}),
      });
    },

    async appliedRef(context, action) {
      const entry = await context.journal.get<JournalBody>(action);
      return entry?.status === "applied" ? (entry.body.ref ?? null) : null;
    },

    /** Drops a rejected write; nothing is sent. */
    async reject(context, action) {
      const entry = await context.journal.get<JournalBody>(action);
      if (!entry) return undefined;
      if (entry.status === "applied") throw new Error(`Action ${action} is no longer pending.`);
      if (entry.status === "pending") await context.journal.set(action, "rejected");
      return undefined;
    },
  };
}

// --- The fake books -------------------------------------------------------------------------------

const FAKE_VENDOR = "accounting-fake";
const FAKE_TITLE = "Fake books (development)";
const BOOKS_URL_PATTERN = "accounting-fake://books/:name";
const BOOKS_URL = /^accounting-fake:\/\/books\/([a-z0-9][a-z0-9-]{0,39})$/;
/** Where a bound resource keeps its books. */
const BOOKS_KEY = "books";

function assertBooksName(name: unknown): string {
  if (typeof name !== "string" || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(name)) {
    throw new TypeError("A fake books name is 1 to 40 of a-z, 0-9 and -.");
  }
  return name;
}

function assertBooksUrl(url: unknown): string {
  if (typeof url !== "string" || !BOOKS_URL.test(url)) {
    throw new TypeError("Not fake books: expected accounting-fake://books/<name>.");
  }
  return url;
}

const SYSTEM_METHODS = [
  "describeBooks",
  "listAccounts",
  "listTaxRates",
  "findContacts",
  "documentStatus",
  "findByReference",
  ...FAKE_WRITE_METHODS,
] as const;

/** What a test does to the books, as a bookkeeper (or a failing network) would. */
const CONTROL_METHODS = [
  "failNext",
  "writesOf",
  "setLockDate",
  "setUnavailable",
  "setLookupLag",
  "hangNext",
  "recordPaymentInBooks",
  "addInvoiceInBooks",
] as const;

export type FakeBooksControl = {
  [K in (typeof CONTROL_METHODS)[number]]: (
    ...args: Parameters<FakeBooks[K]>
  ) => Promise<ReturnType<FakeBooks[K]>>;
} & {
  /** Starts the books again, as a fresh fake (optionally in another currency or locked). */
  reset(overrides?: Partial<AccountingBooks>): Promise<void>;
  state(): Promise<FakeBooksState>;
};

/**
 * Runs one method on the books kept in `state`, keeping what it changed even when it then throws
 * (a write that went through before its answer was lost).
 */
async function runBooks(state: Store, method: string, args: unknown[]): Promise<unknown> {
  const load = async () => (await state.get<FakeBooksState>(BOOKS_KEY)) ?? fakeBooksState();
  const waiting = await load();
  if (waiting.hangNext && (FAKE_WRITE_METHODS as readonly string[]).includes(method)) {
    // A write that hangs: taken off first, so only this one waits; the books are read again
    // after it, so what happened meanwhile is kept.
    const ms = waiting.hangNext;
    waiting.hangNext = 0;
    await state.put(BOOKS_KEY, waiting);
    await new Promise((resolve) => setTimeout(resolve, ms));
  }
  const books = new FakeBooks(await load(), FAKE_TITLE);
  const target = books as unknown as Record<string, (...a: unknown[]) => unknown>;
  try {
    return await target[method]?.(...args);
  } finally {
    await state.put(BOOKS_KEY, books.state);
  }
}

/** The fake books of a resource, as the contract's system. */
function fakeSystem(state: Store): AccountingSystem {
  const system: Record<string, unknown> = { title: FAKE_TITLE };
  for (const method of SYSTEM_METHODS) {
    system[method] = (...args: unknown[]) => runBooks(state, method, args);
  }
  return system as unknown as AccountingSystem;
}

function fakeControl(state: Store): FakeBooksControl {
  const control: Record<string, unknown> = {
    reset: async (overrides: Partial<AccountingBooks> = {}) =>
      state.put(BOOKS_KEY, fakeBooksState(overrides)),
    state: async () => (await state.get<FakeBooksState>(BOOKS_KEY)) ?? fakeBooksState(),
  };
  for (const method of CONTROL_METHODS) {
    control[method] = (...args: unknown[]) => runBooks(state, method, args);
  }
  return control as unknown as FakeBooksControl;
}

/**
 * The fake accounting system as a gatekeeper, for development and tests only: offered where the
 * fake provider is (`INTEGRATIONS_FAKE_PROVIDER`, never on a host of many clients). Each bound
 * resource, `accounting-fake://books/<name>`, is its own set of invented books, kept in the
 * resource's own keys in the client's schema. Nothing leaves the machine.
 */
export const accountingFakeGatekeeper: Gatekeeper = accountingGatekeeper({
  vendor: FAKE_VENDOR,
  title: FAKE_TITLE,
  system: (context) => fakeSystem(context.state),
  resources: [
    {
      urlPattern: BOOKS_URL_PATTERN,
      title: "Fake books",
      description:
        "Books with invented accounts, tax rates and contacts, for development and tests. Nothing " +
        "leaves this machine.",
      grantable: true,
    },
  ],
  resourceUrl: async (_account, url) => assertBooksUrl(url),
  configureReads: ["resourceUrl"],
  async configure(_account, pattern, method, args) {
    if (pattern !== BOOKS_URL_PATTERN) {
      throw new Error(`Unsupported resource type: ${String(pattern).slice(0, 200)}`);
    }
    if (method === "resourceUrl") return `accounting-fake://books/${assertBooksName(args[0])}`;
    throw new Error("Not a configurator method");
  },
});

/** The controls of the fake books a resource context holds (the module's own tests). */
export function fakeBooksControlOf(context: ResourceContext): FakeBooksControl {
  return fakeControl(context.state);
}

/**
 * The controls of the fake books bound as `name` in `db`'s schema, for a test or the demo: change
 * them as a bookkeeper would, or make the next write fail.
 */
export async function fakeBooksControl(db: CrmDb, name: string): Promise<FakeBooksControl> {
  const url = `accounting-fake://books/${assertBooksName(name)}`;
  const rows = await db.query
    .selectFrom("core_connection_state")
    .select(["connection_id", "key", "value"])
    .where("part", "=", "resource")
    .execute();
  const row = rows.find((r) => (r.value as { url?: string } | null)?.url === url);
  if (!row) throw new Error(`No connection has the fake books ${name} bound`);
  return fakeControl(stateStore(db, row.connection_id, `r:${row.key}`));
}
