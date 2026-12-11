// cos-runner's main module (ADR 1230): what the runtime instantiates, and nothing else. Each class
// here stands in for the class of the same name in ./runner.ts, which holds the runner's code, and
// loads that module at the isolate's first event: an RPC call, a fetch, a queue batch, a cron tick,
// a Workflow step or a Durable Object's call. So the global scope Cloudflare times at upload (1 s of
// CPU, error 10021) runs only this file; ./runner.ts, which carries packages/core and its hundreds of
// operations' zod schemas, runs when it is first needed, in that event's own CPU time.
//
// Rules for this file (apps/runner/test/entry.test.ts checks them): it imports only
// `cloudflare:workers`, and ./runner.ts only as a type and by `import()`; every class
// ./runner.ts exports that extends a runtime base is here, under the same name, forwarding each of
// its methods. A method added to one of those classes is added to its list below.
import { DurableObject, WorkerEntrypoint, WorkflowEntrypoint } from "cloudflare:workers";
import type * as Runner from "./runner.ts";

type RunnerModule = typeof Runner;

let loading: Promise<RunnerModule> | null = null;

/** The runner's code, loaded once per isolate, at its first event. */
export function loadRunner(): Promise<RunnerModule> {
  loading ??= import("./runner.ts");
  return loading;
}

// biome-ignore lint/suspicious/noExplicitAny: a runtime base class is constructed with any arguments
type AnyClass = abstract new (...args: any[]) => object;
type Callable = Record<string, (...args: unknown[]) => unknown>;

/** Where a shell keeps the instance of the class it stands for. */
const REAL: unique symbol = Symbol("cos.runner-real");

/**
 * What a Durable Object's shell gives its base as `env`: nothing. The real class is built with the
 * runtime's `env` and keeps only its client's (`ClientDurableObject`, ADR 0615); the shell holds
 * the real one in a private field, to build it, and never as `this.env`.
 */
const NO_ENV = Object.freeze({});

/**
 * The instance of the runner's class a shell stands for, built at this call if it was not yet:
 * for tests that look inside a Durable Object (`runInDurableObject` hands them the shell).
 */
export function realOf<T = object>(instance: object): Promise<T> {
  const real = (instance as { [REAL]?: () => Promise<unknown> })[REAL];
  if (typeof real !== "function") throw new TypeError("Not one of cos-runner's shells");
  return real.call(instance) as Promise<T>;
}

/**
 * A class named `name` on `base` that stands for `pick(runner)`: constructed by the runtime with
 * the arguments it gives (`ctx`, `env`), it builds the real class with the same arguments at its
 * first call and forwards `methods` to it. A Durable Object's shell gives its base no `env`
 * (`NO_ENV`). One real instance per shell, as the runtime would have
 * made: one per Durable Object, one per entrypoint call. A real constructor that throws (a client's
 * object refused, the fake gatekeeper on a host of many clients) fails that call, as it failed the
 * runtime's construction before, and the next call tries again.
 */
function shell<C extends AnyClass>(
  base: AnyClass,
  name: string,
  pick: (runner: RunnerModule) => C,
  methods: readonly string[],
): C {
  // biome-ignore lint/suspicious/noExplicitAny: the runtime's bases are abstract in their types only
  const Base = base as new (...args: any[]) => object;
  const hideEnv = base === DurableObject;
  class Shell extends Base {
    readonly #args: unknown[];
    #real: Promise<Callable> | null = null;
    // biome-ignore lint/suspicious/noExplicitAny: passed on to the runtime's base as given
    constructor(...args: any[]) {
      const [ctx, env, ...rest] = args;
      super(ctx, hideEnv ? NO_ENV : env, ...rest);
      this.#args = args;
    }
    [REAL](): Promise<Callable> {
      if (!this.#real) {
        const made = loadRunner().then((runner) => {
          const Real = pick(runner) as unknown as new (...args: unknown[]) => Callable;
          return new Real(...this.#args);
        });
        this.#real = made;
        made.catch(() => {
          if (this.#real === made) this.#real = null;
        });
      }
      return this.#real;
    }
  }
  for (const method of methods) {
    Object.defineProperty(Shell.prototype, method, {
      async value(this: Shell, ...args: unknown[]) {
        const real = await this[REAL]();
        return real[method]?.(...args);
      },
      writable: true,
      configurable: true,
      enumerable: false,
    });
  }
  Object.defineProperty(Shell, "name", { value: name });
  return Shell as unknown as C;
}

/** cos-runner's entry: RPC from cos-app, its queues and its cron (runner.ts, `Runner`). */
export default shell(WorkerEntrypoint, "Runner", (runner) => runner.default, [
  "callAs",
  "callAsDraft",
  "callDraft",
  "gatekeeperCallback",
  "ping",
  "startHelloWorkflow",
  "helloWorkflowStatus",
  "commit",
  "shipped",
  "commitShipped",
  "evaluate",
  "runTool",
  "versions",
  "files",
  "listWorkspace",
  "workingCopy",
  "writeFiles",
  "commitWorkingCopy",
  "eject",
  "runCode",
  "runProducer",
  "describeChange",
  "runChecks",
  "installShipped",
  "integration",
  "gatekeeperFetch",
  "testAutomation",
  "startManualRun",
  "retryRun",
  "replayRun",
  "cancelRun",
  "queue",
  "scheduled",
  "fetch",
]);

export const ParkingLedger = shell(DurableObject, "ParkingLedger", (r) => r.ParkingLedger, [
  "admit",
  "claim",
  "release",
  "settle",
  "stats",
]);
export type ParkingLedger = Runner.ParkingLedger;

export const AutomationWorkflow = shell(
  WorkflowEntrypoint,
  "AutomationWorkflow",
  (r) => r.AutomationWorkflow,
  ["run"],
);
export type AutomationWorkflow = Runner.AutomationWorkflow;

export const HelloWorkflow = shell(WorkflowEntrypoint, "HelloWorkflow", (r) => r.HelloWorkflow, [
  "run",
]);
export type HelloWorkflow = Runner.HelloWorkflow;

export const CodeModeGate = shell(DurableObject, "CodeModeGate", (r) => r.CodeModeGate, [
  "acquire",
  "release",
]);
export type CodeModeGate = Runner.CodeModeGate;

export const WorkspaceTransfer = shell(
  WorkerEntrypoint,
  "WorkspaceTransfer",
  (r) => r.WorkspaceTransfer,
  ["exportPage", "importPage"],
);
export type WorkspaceTransfer = Runner.WorkspaceTransfer;

export const ExtensionWorkspace = shell(
  DurableObject,
  "ExtensionWorkspace",
  (r) => r.ExtensionWorkspace,
  [
    "sourceOf",
    "cachedBuild",
    "storeBuild",
    "cachedSummary",
    "storeSummary",
    "commit",
    "shipped",
    "commitShipped",
    "holdsShipped",
    "versions",
    "files",
    "workingCopy",
    "listWorkspace",
    "writeFiles",
    "commitWorkingCopy",
    "exportTransfer",
    "importTransfer",
    "eject",
  ],
);
export type ExtensionWorkspace = Runner.ExtensionWorkspace;

export const ConnectCallback = shell(
  WorkerEntrypoint,
  "ConnectCallback",
  (r) => r.ConnectCallback,
  ["complete", "reconnectComplete", "credentialsExpired", "credentialsRestored"],
);
export type ConnectCallback = Runner.ConnectCallback;

export const HostHookInitiator = shell(
  WorkerEntrypoint,
  "HostHookInitiator",
  (r) => r.HostHookInitiator,
  ["startHook"],
);
export type HostHookInitiator = Runner.HostHookInitiator;

export const IntegrationHost = shell(DurableObject, "IntegrationHost", (r) => r.IntegrationHost, [
  "startConnect",
  "stage",
  "stageReconnect",
  "credentialsChanged",
  "redeem",
  "reconnect",
  "provision",
  "ensureHostMail",
  "disconnect",
  "bindResource",
  "unbindResource",
  "supportedResources",
  "configure",
  "types",
  "call",
  "callAsHost",
  "sendRoutineMail",
  "sendRoutineText",
  "openSession",
  "applyOutbound",
  "rejectOutbound",
  "startHook",
  "setSync",
  "syncSoon",
  "syncNow",
  "alarm",
]);
export type IntegrationHost = Runner.IntegrationHost;

// The fake gatekeeper (stage 6a): each refuses to be built on a host of many clients.
export const FakeProvider = shell(DurableObject, "FakeProvider", (r) => r.FakeProvider, [
  "putMessage",
  "dropMessage",
  "messageIdsBetween",
  "deleteMessage",
  "putEvent",
  "deleteEvent",
  "listChanges",
  "getMessage",
  "getEvent",
  "messages",
  "recordSent",
  "sent",
  "addInitiator",
  "removeInitiator",
  "hookCount",
]);
export type FakeProvider = Runner.FakeProvider;

export const FakeAccount = shell(DurableObject, "FakeAccount", (r) => r.FakeAccount, [
  "begin",
  "describe",
  "revoke",
  "commitReconnect",
  "fetch",
]);
export type FakeAccount = Runner.FakeAccount;

export const FakeGatekeeperVendor = shell(
  WorkerEntrypoint,
  "FakeGatekeeperVendor",
  (r) => r.FakeGatekeeperVendor,
  ["describe", "connectAccount", "getSupportedResources", "getTypeScriptTypes"],
);
export type FakeGatekeeperVendor = Runner.FakeGatekeeperVendor;

export const FakeUser = shell(WorkerEntrypoint, "FakeUser", (r) => r.FakeUser, [
  "describe",
  "getSupportedResources",
  "getGatekeeperClassFor",
  "startResourceConfigurator",
  "revoke",
  "reconnect",
  "commitReconnect",
  "getAuthenticatedEmail",
  "getVerifier",
  "ensureResources",
]);
export type FakeUser = Runner.FakeUser;

export const FakeVerifier = shell(WorkerEntrypoint, "FakeVerifier", (r) => r.FakeVerifier, []);
export type FakeVerifier = Runner.FakeVerifier;

export const FakeHookController = shell(
  WorkerEntrypoint,
  "FakeHookController",
  (r) => r.FakeHookController,
  ["enable", "disable"],
);
export type FakeHookController = Runner.FakeHookController;

export const FakeGatekeeper = shell(DurableObject, "FakeGatekeeper", (r) => r.FakeGatekeeper, [
  "describe",
  "getTypeScriptTypes",
  "getAutoApprovableActions",
  "startSession",
  "listChanges",
  "readMessage",
  "searchMessages",
  "listIdsBetween",
  "readEvent",
  "subscribe",
  "send",
  "slack",
  "scrubAgreementCopy",
  "listSent",
  "applyStoppable",
  "applyAction",
  "rejectAction",
  "revertAction",
  "addObserver",
  "removeObserver",
]);
export type FakeGatekeeper = Runner.FakeGatekeeper;

export type { PingResult, RunnerRpc, WorkflowRunStatus } from "./rpc.ts";
