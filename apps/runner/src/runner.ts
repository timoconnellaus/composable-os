// cos-runner's code, loaded at the isolate's first event by the main module, src/index.ts, which
// stands in for every class exported here that the runtime instantiates (ADR 1230). cos-app calls
// it as RUNNER (in process on the Node host): liveness and the extension host. Since ADR 0043 the
// host is split: code runs here, in
// the stateless entrypoint (the executor: tools, manifest evaluation, type checks, Code Mode), so
// runs proceed in parallel; git, working copies and the build cache stay in the workspace DO.
import { WorkerEntrypoint } from "cloudflare:workers";
import {
  type AutomationTestInput,
  type AutomationTestReport,
  beginProductSetup,
  type CodeResult,
  currentProduct,
  type EvaluateResult,
  type ExtensionHost,
  type ExtensionVersion,
  errorForLog,
  hostMailWaiting,
  type IntegrationRuntime,
  installShippedExtensions,
  jobsEventSink,
  loadAutomationSettings,
  type ProducerResult,
  type ProducerRun,
  parseFloor,
  phoneMessagesDue,
  type RunToolInput,
  type RunToolResult,
  releaseWaitingRoutineMessages,
  runAccountingDue,
  runAckDue,
  runAgreementsDue,
  runCampaignsDue,
  runChecklistDue,
  runDoorsDue,
  runDuplicateCron,
  runFollowUpsDue,
  runGuestsDue,
  runHealthSweep,
  runKeepsDue,
  runLendsDue,
  runMissesDue,
  runNoticesDue,
  runOutsideListsDue,
  runOwingDue,
  runPayoutsDue,
  runProductSetup,
  runPublishDue,
  runQuotesDue,
  runRecurringDue,
  runReindexDue,
  runRepeatsDue,
  runRewardsDue,
  runStaffingDue,
  runTimedMovesDue,
  runWaitlistDue,
  type SandboxRun,
  type ShippedExtension,
  type ShippedInstallResult,
  type StartRunInput,
  sendAgreementAskMail,
  sendAgreementCopies,
  sendFamilyMail,
  sendGuestMail,
  sendHealthMail,
  sendOfferMail,
  sendPersonStopMail,
  sendReadyPushes,
  sendReadyTexts,
  sendRewardMail,
  sendScheduledTexts,
  sendSubscriptionMail,
  sendWaiverMail,
  sendWarningMail,
  setDeployedProduct,
  setDeployedTestEnvironment,
  type WorkingCopy,
  type WorkingCopyOptions,
  type WorkspaceEntry,
  type WorkspaceWrite,
  watchSubscriberSignup,
} from "@composable-os/core";
import { RUNNER_METHODS } from "@composable-os/db/client-bindings";
import { previewCopyOf } from "@composable-os/db/client-draft";
import {
  clientEnvironment,
  isRunnerCaller,
  NoClientError,
  servesManyClients,
} from "@composable-os/db/client-entries";
import { refuseFakeGatekeeper, singleClientEnv } from "@composable-os/db/client-environment";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { clientNameOf, setProductLabel } from "@composable-os/product";
import { runDeferredDue } from "./automations/dispatch.ts";
import { automationEngine, automationWorkflow, runnerJobKinds } from "./automations/engine.ts";
import { automationHost } from "./automations/host.ts";
import { pollIntegrationEvents } from "./automations/integration-events.ts";
import { runAutomationCron } from "./automations/schedule.ts";
import { type ChecksEnv, runChecks } from "./checks/sandbox.ts";
import { inClientScope, provideRunnerClientScope } from "./client-scope.ts";
import { answerCallback } from "./connections/callback-door.ts";
import { connectionsOf, passInbound } from "./connections/client.ts";
import { connectionsClient, startConnections } from "./connections/node.ts";
import { Executor, type ExecutorOptions } from "./executor/executor.ts";
import { inHostProblem } from "./executor/in-host.ts";
import { packsProblem } from "./extensions/shipped-list.ts";
import { recordInstall, stampedInstall } from "./extensions/shipped-stamp.ts";
import { extensionWorkspace } from "./extensions/workspace.ts";
import { seedInboxMessage } from "./integrations/fake-inbox.ts";
import { moveFakeSubscription } from "./integrations/fake-subscription.ts";
import { runOrdersTick } from "./integrations/payments.ts";
import { integrationRuntime } from "./integrations/runtime.ts";
import { runNotificationCron } from "./notifications/deliver.ts";
import type { PingResult, RunnerRpc } from "./rpc.ts";

let started: Env | null = null;

/**
 * What the runner sets up once, from the deployment's own environment, before its first call
 * (stage 68 step 7: the host's `startHost` calls it; there is no module-level `env`): its client
 * scope on a many-client host, the product's label and packs, and a word on packs the deploy named
 * that this release does not carry.
 */
export function startRunner(workerEnv: Env): void {
  if (started) {
    if (started === workerEnv) return;
    throw new Error("The runner is started once, with the deployment's environment");
  }
  started = workerEnv;
  // What core keeps at module level, kept per client on a many-client host (stage 66 step 5).
  provideRunnerClientScope(workerEnv);
  // A client product's label (issue #155), for the notifications and pages the runner sends.
  setProductLabel(clientNameOf(workerEnv));
  // The deployment's product (stage 79 step 4, stage 81): a single client's packs ("*") and parts; a
  // many-client host reads each client's from its scope instead. A bespoke product's menu
  // (COS_PRODUCT_DEFINITION) is set on the app alone, which builds menus: this one never reads it.
  void setDeployedProduct({
    COS_PRODUCT: (workerEnv as unknown as Record<string, unknown>).COS_PRODUCT,
    COS_PRESET: (workerEnv as unknown as Record<string, unknown>).COS_PRESET,
  });
  setDeployedTestEnvironment(workerEnv);
  // A pack the deploy named and this release does not carry is said at start, in the logs, and by
  // ping (so /api/health is degraded), never dropped in silence (shipped-list.ts).
  const problem = packsProblem(
    (workerEnv as unknown as Record<string, string | undefined>).COS_PACKS,
    workerEnv,
  );
  if (problem) console.error(`cos-runner: ${problem}`);
  // Said once, and nothing worse: a pack not proved in the host runs in the sandbox (ADR 2600).
  const inHost = inHostProblem(
    (workerEnv as unknown as Record<string, string | undefined>).COS_IN_HOST_PACKS,
  );
  if (inHost) console.warn(`cos-runner: ${inHost}`);
}

export {
  type AutomationRunParams,
  type CandidateOrigin,
  chainKey,
  dispatchAutomationMessages,
  type StartResult,
  startRuns,
} from "./automations/dispatch.ts";
export type { PingResult, RunnerRpc } from "./rpc.ts";
/** The client's extension workspace: versions, working copies, the build cache (rows). */
export {
  automationEngine,
  automationWorkflow,
  connectionsClient,
  extensionWorkspace,
  runnerJobKinds,
  startConnections,
};

/**
 * The extension host: execution in this isolate (the executor), source in the client's schema.
 * `options` is for tests (a counting loader, short timeouts).
 */
export function extensionHost(env: Env, options: ExecutorOptions = {}): ExtensionHost {
  const ws = () => extensionWorkspace(env);
  const executor = new Executor(env, options);
  return {
    commit: (input) => ws().commit(input),
    shipped: () => ws().shipped(),
    commitShipped: (id) => ws().commitShipped(id),
    evaluate: (input) => executor.evaluate(input),
    runTool: (input) => executor.runTool(input),
    versions: (id) => ws().versions(id),
    files: (id, commit) => ws().files(id, commit),
    listWorkspace: () => ws().listWorkspace(),
    workingCopy: (id, opts) => ws().workingCopy(id, opts),
    writeFiles: (input) => ws().writeFiles(input),
    commitWorkingCopy: (input) => ws().commitWorkingCopy(input),
    eject: (id) => ws().eject(id),
    runCode: (input) => executor.runCode(input),
    runProducer: (input) => executor.runProducer(input),
    describeChange: (input) => executor.describeChange(input),
    runChecks: (input) =>
      runChecks(env as ChecksEnv, input.extensions, {
        files: (id, commit) => ws().files(id, commit),
        evaluate: (target) => executor.evaluate(target),
      }),
  };
}

/**
 * The runner's RPC methods, on one environment: the real `env` of a single-client deployment, or
 * one client's on a many-client host (stage 66, ADR 0615). `Runner` serves them as itself on a
 * single client, and through `callAs(<client>, …)` on many.
 */
export class ClientRunner implements RunnerRpc {
  readonly #env: Env;

  constructor(env: Env) {
    this.#env = env;
  }

  async ping(): Promise<PingResult> {
    const problem = packsProblem(this.#env.COS_PACKS, this.#env);
    if (problem) {
      console.error(`cos-runner: ${problem}`);
      throw new Error(problem);
    }
    return { ok: true, worker: "cos-runner", time: new Date().toISOString() };
  }

  // ExtensionHost (ADR 0025, ADR 0043).
  commit(input: Parameters<ExtensionHost["commit"]>[0]) {
    return extensionHost(this.#env).commit(input);
  }
  shipped(): Promise<ShippedExtension[]> {
    return extensionHost(this.#env).shipped();
  }
  commitShipped(id: string) {
    return extensionHost(this.#env).commitShipped(id);
  }
  evaluate(input: Parameters<ExtensionHost["evaluate"]>[0]): Promise<EvaluateResult> {
    return extensionHost(this.#env).evaluate(input);
  }
  runTool(input: RunToolInput): Promise<RunToolResult> {
    return extensionHost(this.#env).runTool(input);
  }
  versions(id: string): Promise<ExtensionVersion[]> {
    return extensionHost(this.#env).versions(id);
  }
  files(id: string, commit: string): Promise<Record<string, string>> {
    return extensionHost(this.#env).files(id, commit);
  }
  listWorkspace(): Promise<WorkspaceEntry[]> {
    return extensionHost(this.#env).listWorkspace();
  }
  workingCopy(id: string, options?: WorkingCopyOptions): Promise<WorkingCopy> {
    return extensionHost(this.#env).workingCopy(id, options);
  }
  writeFiles(input: Parameters<ExtensionHost["writeFiles"]>[0]): Promise<WorkspaceWrite> {
    return extensionHost(this.#env).writeFiles(input);
  }
  commitWorkingCopy(input: Parameters<ExtensionHost["commitWorkingCopy"]>[0]) {
    return extensionHost(this.#env).commitWorkingCopy(input);
  }
  eject(id: string): Promise<WorkspaceWrite> {
    return extensionHost(this.#env).eject(id);
  }
  runCode(input: Parameters<ExtensionHost["runCode"]>[0]): Promise<CodeResult> {
    return extensionHost(this.#env).runCode(input);
  }
  runProducer(input: ProducerRun): Promise<ProducerResult> {
    return extensionHost(this.#env).runProducer(input);
  }
  describeChange(input: Parameters<ExtensionHost["describeChange"]>[0]) {
    return extensionHost(this.#env).describeChange(input);
  }
  runChecks(input: { extensions: { id: string; commit: string }[] }): Promise<SandboxRun> {
    const host = extensionHost(this.#env);
    return runChecks(this.#env as ChecksEnv, input.extensions, {
      files: (id, commit) => host.files(id, commit),
      evaluate: (target) => host.evaluate(target),
    });
  }

  /**
   * Installs or upgrades the shipped extensions bundled with this release (boot / deploy). When
   * the last install finished and nothing has changed since, one read and one workspace check
   * answer it, with no install (shipped-stamp.ts, issue #558). Each extension's install commits on
   * its own, so a run cut off part way leaves the ones it finished, and the next run does the rest.
   */
  async installShipped(): Promise<ShippedInstallResult[]> {
    const db = this.#env.DB;
    const stamped = await stampedInstall(db, this.#env, (commits) =>
      extensionWorkspace(this.#env).holdsShipped(commits),
    );
    if (stamped) return stamped;
    // The client's product's setup (stage 91, ADR 1161): whether it is a new business on its
    // product is decided before its packs install; setup runs once they have.
    const product = currentProduct();
    if (product) await beginProductSetup(db, product.id);
    const host = extensionHost(this.#env);
    const floor = parseFloor(this.#env.APPROVAL_FLOOR);
    const results = await installShippedExtensions({ db, host, floor });
    const setup = product
      ? await runProductSetup({ db, product, floor, extensionHost: host })
      : null;
    const failed = setup?.results.filter((r) => r.outcome === "failed") ?? [];
    if (failed.length) console.error(`product setup ${setup?.product} failed`, failed);
    // A failed setup entry is recorded with a time to try again, backing off, never every
    // request (shipped-stamp.ts); an entry needing a pack the client lacks is skipped, not failed.
    await recordInstall(db, this.#env, results, { setupFailed: failed.length > 0 });
    return results;
  }

  // Integrations (ADR 0050, ADR 0110): the IntegrationRuntime port for cos-app, one method.
  integration<K extends keyof IntegrationRuntime>(
    method: K,
    input: Parameters<NonNullable<IntegrationRuntime[K]>>[0],
  ): ReturnType<NonNullable<IntegrationRuntime[K]>> {
    const runtime = integrationRuntime(this.#env);
    if (!Object.hasOwn(runtime, method)) throw new Error(`No integration method ${String(method)}`);
    return (runtime[method] as (i: typeof input) => ReturnType<NonNullable<IntegrationRuntime[K]>>)(
      input,
    );
  }

  /** cos-app proxies /gatekeeper/<vendor>/* here: OAuth redirects, connect pages, pushes. */
  async gatekeeperFetch(vendor: string, request: Request): Promise<Response> {
    if (vendor === "fake") {
      if (this.#env.INTEGRATIONS_FAKE_PROVIDER !== "true")
        return new Response("Not found", { status: 404 });
      // Development and e2e only, like the rest of the fake provider: run the minute cron now
      // (local dev has no cron ticks), so a test can turn stored webhook events into runs.
      if (new URL(request.url).pathname === "/gatekeeper/fake/cron" && request.method === "POST") {
        return Response.json(await minuteTick(this.#env, new Date()));
      }
      // A message to the shared inbox (stage 36), as the inbound email hook (step 2) will write
      // one, so a test can open the inbox's screens on a real conversation.
      if (new URL(request.url).pathname === "/gatekeeper/fake/inbox" && request.method === "POST") {
        return seedInboxMessage(this.#env, request);
      }
      // A pretend subscription's next payment falls due, fails or is retried (piece 51).
      if (
        new URL(request.url).pathname === "/gatekeeper/fake/subscription" &&
        request.method === "POST"
      ) {
        return moveFakeSubscription(this.#env, request);
      }
    }
    // Every gatekeeper's path, the fake provider's own pages included, goes to the connections
    // process unchanged (stage 73), so a provider's signature is checked where the secret is.
    const connections = connectionsOf(this.#env);
    if (connections) return passInbound(this.#env, connections, vendor, request);
    return new Response("Not found", { status: 404 });
  }

  // AutomationHost (ADR 0130): automation.test, run, retry, replay and cancel from cos-app.
  testAutomation(input: AutomationTestInput): Promise<AutomationTestReport> {
    return automationHost(this.#env).testAutomation(input);
  }
  startManualRun(input: StartRunInput): Promise<{ runIds: string[]; skipped: number }> {
    return automationHost(this.#env).startManualRun(input);
  }
  retryRun(runId: string): Promise<{ runId: string }> {
    return automationHost(this.#env).retryRun(runId);
  }
  replayRun(runId: string): Promise<{ runId: string }> {
    return automationHost(this.#env).replayRun(runId);
  }
  cancelRun(runId: string): Promise<{ runId: string }> {
    return automationHost(this.#env).cancelRun(runId);
  }
}

/**
 * cos-runner's entry. Only the host's own Workers reach it: it has no public route (`workers_dev`
 * off, no routes), and cos-app is bound to it. On a single-client deployment its methods run on
 * its own `env`, as always. On a many-client host (stage 66, ADR 0615) every call names the
 * client, `callAs(<client>, <method>, args)` (cos-app's RUNNER wrapper does it), and the methods
 * on the runner itself refuse: there is no client to run them as. Its background work is the
 * worker's (stage 68 step 8): the schedule list and the jobs in each client's schema.
 */
export default class Runner extends WorkerEntrypoint<Env> implements RunnerRpc {
  constructor(ctx: ExecutionContext, env: Env) {
    super(ctx, env);
    // Every entry of the runner on a many-client host refuses the fake gatekeeper, whether or not
    // the call reaches the directory (which refuses it too): `gatekeeperCallback` and the fake's
    // own routes do not (ADR 0616, step 6's second review).
    if (servesManyClients(env)) refuseFakeGatekeeper(env);
  }

  /**
   * One of the runner's methods (`RUNNER_METHODS`, and no other) as `client`, in that client's
   * environment: a many-client host's only. The client is its own argument, never read from the
   * method's arguments.
   */
  async callAs(client: string, method: string, args: unknown[]): Promise<unknown> {
    if (!servesManyClients(this.env)) {
      throw new NoClientError("A client was named on a single-client deployment");
    }
    // Only cos-app's own binding, whose props the deploy fixes (review of #512, S4): a Worker
    // that binds cos-runner itself, a namespace Worker among them, has no such props, and a
    // binding's caller cannot set them.
    if (!isRunnerCaller((this.ctx as { props?: unknown }).props, this.env)) {
      throw new NoClientError("callAs is offered only to the host's own app");
    }
    if (!(RUNNER_METHODS as readonly string[]).includes(method)) {
      throw new NoClientError(`${method} is not one of the runner's methods`);
    }
    const clientEnv = await clientEnvironment(this.env, client);
    return this.#runAs(clientEnv, method, args);
  }

  /**
   * One of the runner's methods in `client`'s draft scope (stage 87 step 2, ADR 1091): on the
   * client's preview copy, with every gatekeeper refused. A many-client host's only, from the
   * app's own binding, as `callAs`.
   */
  async callAsDraft(client: string, method: string, args: unknown[]): Promise<unknown> {
    if (!servesManyClients(this.env)) {
      throw new NoClientError("A client was named on a single-client deployment");
    }
    if (!isRunnerCaller((this.ctx as { props?: unknown }).props, this.env)) {
      throw new NoClientError("callAsDraft is offered only to the host's own app");
    }
    if (!(RUNNER_METHODS as readonly string[]).includes(method)) {
      throw new NoClientError(`${method} is not one of the runner's methods`);
    }
    const clientEnv = await clientEnvironment(this.env, client);
    const draft = previewCopyOf(clientEnv)?.environment<Env>();
    if (!draft) throw new NoClientError("This client has no preview copy here");
    return this.#runAs(draft, method, args);
  }

  /**
   * One of the runner's methods in the draft scope of a single-client deployment (stage 87 step
   * 2): on its preview copy's schema, with every gatekeeper refused.
   */
  async callDraft(method: string, args: unknown[]): Promise<unknown> {
    if (servesManyClients(this.env)) {
      throw new NoClientError("A many-client host's runner is called as a client: callAsDraft");
    }
    if (!(RUNNER_METHODS as readonly string[]).includes(method)) {
      throw new NoClientError(`${method} is not one of the runner's methods`);
    }
    const draft = previewCopyOf(singleClientEnv(this.env))?.environment<Env>();
    if (!draft) throw new NoClientError("This deployment has no preview copy");
    return this.#runAs(draft, method, args);
  }

  /** `method` of the runner's RPC on `env` (a client's, or a draft scope's), in its scope. */
  #runAs(env: Env, method: string, args: unknown[]): unknown {
    const target = new ClientRunner(env);
    const run = (target as unknown as Record<string, (...a: unknown[]) => unknown>)[method];
    if (typeof run !== "function") throw new NoClientError(`${method} is not offered`);
    const result = inClientScope(env, () => run.apply(target, Array.isArray(args) ? args : []));
    if (method === "installShipped") this.#outlive(result);
    return result;
  }

  /**
   * A gatekeeper's request at the deployment's callback address (a many-client host's only, from
   * the app's binding). The gatekeepers are modules of the connections process (stage 73), whose
   * state is in each client's schema, so the callback's signed state names its client (ADR 1600,
   * connections/callback-door.ts): checked with that client's own secret, then answered by that
   * client's gatekeeper, in its scope. Anything else is a plain 404.
   */
  async gatekeeperCallback(vendor: string, request: Request): Promise<Response> {
    if (
      !servesManyClients(this.env) ||
      !isRunnerCaller((this.ctx as { props?: unknown }).props, this.env)
    ) {
      throw new NoClientError("gatekeeperCallback is offered only to the host's own app");
    }
    return answerCallback<Env>(vendor, request, {
      environmentOf: async (client) => {
        try {
          return await clientEnvironment(this.env, client);
        } catch (error) {
          // Not a client, or not served now: the door answers both the same.
          if (error instanceof NoClientError) return null;
          throw error;
        }
      },
      fetchAs: (clientEnv, v, inner) =>
        inClientScope(clientEnv, () => new ClientRunner(clientEnv).gatekeeperFetch(v, inner)),
    });
  }

  /**
   * The methods on the deployment's one client (`singleClientEnv`: the runner's own `env`, or on
   * Postgres that `env` with `DB` its schema's handle, stage 67 step 12): a single-client
   * deployment's only.
   */
  #self(): ClientRunner {
    if (servesManyClients(this.env)) {
      throw new NoClientError("A many-client host's runner is called as a client: callAs(<id>, …)");
    }
    return new ClientRunner(singleClientEnv(this.env));
  }
  ping() {
    return this.#self().ping();
  }
  commit(input: Parameters<ExtensionHost["commit"]>[0]) {
    return this.#self().commit(input);
  }
  shipped() {
    return this.#self().shipped();
  }
  commitShipped(id: string) {
    return this.#self().commitShipped(id);
  }
  evaluate(input: Parameters<ExtensionHost["evaluate"]>[0]) {
    return this.#self().evaluate(input);
  }
  runTool(input: RunToolInput) {
    return this.#self().runTool(input);
  }
  versions(id: string) {
    return this.#self().versions(id);
  }
  files(id: string, commit: string) {
    return this.#self().files(id, commit);
  }
  listWorkspace() {
    return this.#self().listWorkspace();
  }
  workingCopy(id: string, options?: WorkingCopyOptions) {
    return this.#self().workingCopy(id, options);
  }
  writeFiles(input: Parameters<ExtensionHost["writeFiles"]>[0]) {
    return this.#self().writeFiles(input);
  }
  commitWorkingCopy(input: Parameters<ExtensionHost["commitWorkingCopy"]>[0]) {
    return this.#self().commitWorkingCopy(input);
  }
  eject(id: string) {
    return this.#self().eject(id);
  }
  runCode(input: Parameters<ExtensionHost["runCode"]>[0]) {
    return this.#self().runCode(input);
  }
  runProducer(input: ProducerRun) {
    return this.#self().runProducer(input);
  }
  describeChange(input: Parameters<ExtensionHost["describeChange"]>[0]) {
    return this.#self().describeChange(input);
  }
  runChecks(input: { extensions: { id: string; commit: string }[] }) {
    return this.#self().runChecks(input);
  }
  installShipped() {
    const result = this.#self().installShipped();
    this.#outlive(result);
    return result;
  }

  /**
   * An install is expected to outlive its caller by up to 30 s more (issue #558; Cloudflare
   * documents that a callee may extend itself so, not that it survives the caller's own
   * cancellation): RPC cancels the callee when the caller's context ends (cos-app's request, kept
   * 30 s by its own waitUntil). Nothing depends on it: a cut-off install is carried on next time.
   */
  #outlive(work: unknown): void {
    if (work instanceof Promise) this.ctx.waitUntil(work.catch(() => {}));
  }
  integration<K extends keyof IntegrationRuntime>(
    method: K,
    input: Parameters<NonNullable<IntegrationRuntime[K]>>[0],
  ): ReturnType<NonNullable<IntegrationRuntime[K]>> {
    return this.#self().integration(method, input);
  }
  gatekeeperFetch(vendor: string, request: Request) {
    return this.#self().gatekeeperFetch(vendor, request);
  }
  testAutomation(input: AutomationTestInput) {
    return this.#self().testAutomation(input);
  }
  startManualRun(input: StartRunInput) {
    return this.#self().startManualRun(input);
  }
  retryRun(runId: string) {
    return this.#self().retryRun(runId);
  }
  replayRun(runId: string) {
    return this.#self().replayRun(runId);
  }
  cancelRun(runId: string) {
    return this.#self().cancelRun(runId);
  }

  override async fetch(_request: Request): Promise<Response> {
    return new Response("cos-runner is reached over RPC", { status: 404 });
  }
}

/**
 * The runner's minute schedule (`* * * * *` in the worker's schedule list, stage 68 step 8), for
 * one client: each step's result, or null when it failed (logged).
 *
 * While the kill switch is engaged (by an admin, or by the self-updater for the length of an
 * update, ADR 0164) the tick only reads it: no integration events, no notification delivery.
 * Their work stays where it is (unconsumed events, notices past the delivery cursor) for the first
 * tick after release, so nothing fires mid-migration and nothing is lost. Unreadable settings
 * count as engaged.
 */
export async function minuteTick(env: Env, at: Date) {
  const settings = await minuteStep("kill switch", () => loadAutomationSettings(env.DB.query));
  if (!settings || settings.killSwitch) {
    return {
      paused: true,
      schedules: null,
      integrationEvents: null,
      notifications: null,
      duplicates: null,
      orders: null,
      payouts: null,
      publishing: null,
      reindex: null,
      recurring: null,
      keeps: null,
      waitlist: null,
      repeats: null,
      timedMoves: null,
      lends: null,
      misses: null,
      acknowledgements: null,
      agreements: null,
      agreementCopies: null,
      agreementAsks: null,
      personStopMail: null,
      healthMail: null,
      healthForms: null,
      offerMail: null,
      familyMail: null,
      waiverMail: null,
      guests: null,
      guestMail: null,
      rewards: null,
      rewardMail: null,
      owing: null,
      warningMail: null,
      subscriptionMail: null,
      notices: null,
      quotes: null,
      customerSignup: null,
      deferredRuns: null,
      routineMessages: null,
      followUps: null,
      campaigns: null,
      accounting: null,
      doors: null,
    };
  }
  const schedules = await minuteStep("schedules", () => runAutomationCron(env, at));
  // Runs held back by the runs-per-minute rail start as it allows (ADR 0573): shaped, not lost.
  const deferredRuns = await minuteStep("deferred runs", () => runDeferredDue(env, at));
  const integrationEvents = await minuteStep("integration events", () =>
    pollIntegrationEvents(env, { now: at }),
  );
  // Notification delivery (ADR 0172): email / Slack per preferences, escalation, the digest.
  const notifications = await minuteStep("notifications", () => runNotificationCron(env, at));
  // Duplicates (ADR 0247): the name-key backfill, a full scan in progress, the nightly scan.
  const duplicates = await minuteStep("duplicates", () => runDuplicateCron(env.DB, at));
  // Orders (stage 25, ADR 0429): expire unpaid orders, apply verified payments left over.
  const orders = await minuteStep("orders", () => runOrdersTick(env, at));
  // Payouts (stage 52 step 4, ADR 0793): once a business day, the payouts the provider sent to
  // the bank are read through the payments gatekeeper, a bounded number of calls a minute until a
  // backlog is read. A quiet minute is one read by key (or, before the first read, whether a
  // payment account is bound); a failing provider is retried later and holds nothing else up.
  const payouts = await minuteStep("payouts", () =>
    runPayoutsDue(env.DB, {
      integrations: integrationRuntime(env),
      clock: () => at,
      floor: parseFloor(env.APPROVAL_FLOOR),
    }),
  );
  // Content (stage 28, ADR 0441): scheduled publishes whose time has come go live.
  const publishing = await minuteStep("publishing", () =>
    runPublishDue(env.DB, {
      clock: () => at,
      floor: parseFloor(env.APPROVAL_FLOOR),
      events: jobsEventSink(jobScopeOf(env)),
    }),
  );
  // The published-text index (stage 38, ADR 0700): caught up with what the objects declare.
  const reindex = await minuteStep("published text", () =>
    runReindexDue(env.DB, {
      clock: () => at,
      floor: parseFloor(env.APPROVAL_FLOOR),
    }),
  );
  // Recurring schedules (stage 31, ADR 0500): series written since the last tick, and each once a
  // day after its local midnight, make their records up to the horizon.
  const recurring = await minuteStep("recurring", () =>
    runRecurringDue(env.DB, {
      clock: () => at,
      floor: parseFloor(env.APPROVAL_FLOOR),
      events: jobsEventSink(jobScopeOf(env)),
    }),
  );
  // Kept places (stage 173, ADR 2333): those kept for staff let go at their time, and a changed
  // number of places for each coach. Before the waitlists, which give out what comes free.
  const keeps = await minuteStep("kept places", () =>
    runKeepsDue(env.DB, {
      floor: parseFloor(env.APPROVAL_FLOOR),
      events: jobsEventSink(jobScopeOf(env)),
    }),
  );
  // Waitlists (stage 31a, ADR 0520): places handed to a waitlist go to its first waiters, as the
  // host, one batch each; holds nobody can take, and from the cut-off on, go back to everyone.
  // The real clock, not the tick's: a tick that runs late must not promote after the cut-off.
  const waitlist = await minuteStep("waitlist", () =>
    runWaitlistDue(env.DB, {
      floor: parseFloor(env.APPROVAL_FLOOR),
      events: jobsEventSink(jobScopeOf(env)),
    }),
  );
  // Repeats (stage 166, ADR 2260): someone's place every week, booked by the host a little before
  // booking opens for them. After the waitlists, whose places are promised already.
  const repeats = await minuteStep("repeats", () =>
    runRepeatsDue(env.DB, {
      floor: parseFloor(env.APPROVAL_FLOOR),
      events: jobsEventSink(jobScopeOf(env)),
    }),
  );
  // Timed moves (stage 31a step 7, ADR 0550): records a declared moment has passed move as the
  // host (a booking still booked after its class, on a class whose list was taken, a no-show).
  const timedMoves = await minuteStep("timed moves", () =>
    runTimedMovesDue(env.DB, {
      floor: parseFloor(env.APPROVAL_FLOOR),
      events: jobsEventSink(jobScopeOf(env)),
    }),
  );
  // Things kept until they are given up (stage 185, ADR 2453): the next week or month of a locker,
  // on its person's next payment. With nothing lent it reads nothing.
  const lends = await minuteStep("lends", () =>
    runLendsDue(env.DB, {
      floor: parseFloor(env.APPROVAL_FLOOR),
      events: jobsEventSink(jobScopeOf(env)),
    }),
  );
  // Late cancels and no-shows (stage 164, ADR 2240): each that is due comes to what it costs, once.
  // After the timed moves, which make the no-shows. A quiet minute is one read for each kind of
  // booking with a cancel rule.
  const misses = await minuteStep("misses", () =>
    runMissesDue(env.DB, {
      floor: parseFloor(env.APPROVAL_FLOOR),
      events: jobsEventSink(jobScopeOf(env)),
    }),
  );
  // The roster (stage 45, ADRs 0623 and 0624): offers past their cut-off lapse; once a day the
  // rosterers hear of shifts with nobody on them. A quiet minute is a few reads and no write.
  const staffing = await minuteStep("staffing", () =>
    runStaffingDue(env.DB, { clock: () => at, floor: parseFloor(env.APPROVAL_FLOOR) }),
  );
  // Checklists (stage 45 step 4b, ADR 0650): runs made a day ahead, kept with their shift, and
  // closed as missed (the rosterers told) or cancelled after their grace. A quiet minute is a few
  // reads and no write.
  const checklists = await minuteStep("checklists", () =>
    runChecklistDue(env.DB, {
      clock: () => at,
      floor: parseFloor(env.APPROVAL_FLOOR),
    }),
  );
  // The booking system's members list (stage 65 step 4, ADR 0923): its holders of
  // bookingSystem:manage told once when it is 3 days from the largest age and once when it passes
  // it; the lists' log rows past 30 days removed. A quiet minute is two reads and no write.
  const bookingSystemLists = await minuteStep("booking system lists", () =>
    runOutsideListsDue(env.DB, at),
  );
  // Read and understood (stage 38, ADR 0706): once a local day, the reminders of what is still to
  // read, the owners' weekly notice and the welcome of new accounts. A quiet minute is two reads.
  const acknowledgements = await minuteStep("acknowledgements", () =>
    runAckDue(env.DB, { clock: () => at, floor: parseFloor(env.APPROVAL_FLOOR) }),
  );
  // Agreements (stage 44, ADR 0640): scheduled versions whose time has come take effect.
  const agreements = await minuteStep("agreements", () =>
    runAgreementsDue(env.DB, {
      clock: () => at,
      floor: parseFloor(env.APPROVAL_FLOOR),
    }),
  );
  // Agreements' copies (stage 44 step 4, ADR 0645): those not sent when they were recorded (a
  // guest's, once its purchase settled; one whose send failed and may be tried again).
  const agreementCopies = await minuteStep("agreement copies", () =>
    sendAgreementCopies({
      db: env.DB.query,
      integrations: integrationRuntime(env),
      clock: () => at,
    }),
  );
  // The host's own mail about people (asks of a parent, holds): one read says which has something to
  // do. If it fails, each step reads for itself.
  const hostMail = await minuteStep("host mail", () =>
    hostMailWaiting(env.DB.query, at.toISOString()),
  );
  // Children asking a parent or guardian to agree (stage 44, ADR 1900): asks that are done, and the
  // emails not sent when they were made.
  const agreementAsks = await minuteStep("agreement asks", () =>
    sendAgreementAskMail(
      { db: env.DB.query, integrations: integrationRuntime(env), clock: () => at },
      { waiting: hostMail?.asks },
    ),
  );
  // The emails of a hold (stage 146, ADR 2062): when one starts, and when it is over. A hold ends
  // by the clock whether or not this runs.
  const personStopMail = await minuteStep("hold emails", () =>
    sendPersonStopMail(
      { db: env.DB.query, integrations: integrationRuntime(env), clock: () => at },
      { waiting: hostMail?.holds },
    ),
  );
  // Health forms (stage 177, ADR 2371): the emails that one was read or is due again, one that has
  // waited more than a day, and reminders two weeks before what was read runs out.
  const healthMail = await minuteStep("health emails", () =>
    sendHealthMail(
      { db: env.DB.query, integrations: integrationRuntime(env), clock: () => at },
      { waiting: hostMail?.health },
    ),
  );
  // Days and weeks are what the forms are counted in, so each quarter of an hour is often enough.
  const healthForms =
    at.getUTCMinutes() % 15 === 0
      ? await minuteStep("health forms", () =>
          runHealthSweep(env.DB, { clock: () => at, floor: parseFloor(env.APPROVAL_FLOOR) }),
        )
      : null;
  // The emails about proof and prices (stage 170, ADRs 2301 and 2302).
  const offerMail = await minuteStep("price emails", () =>
    sendOfferMail(
      { db: env.DB.query, integrations: integrationRuntime(env), clock: () => at },
      { waiting: hostMail?.prices },
    ),
  );
  // Emails to families (stage 163): a parent's link to sign, a birthday too old for a plan, 18.
  const familyMail = await minuteStep("family emails", () =>
    sendFamilyMail(
      { db: env.DB.query, integrations: integrationRuntime(env), clock: () => at },
      { waiting: hostMail?.family },
    ),
  );
  // Emails about waivers (stage 178): a guest's link to sign, and a signature that runs out.
  const waiverMail = await minuteStep("waiver emails", () =>
    sendWaiverMail(
      { db: env.DB.query, integrations: integrationRuntime(env), clock: () => at },
      { waiting: hostMail?.waivers },
    ),
  );
  // Guests (stage 181): a visit that is over or left behind, then their links and what is cancelled.
  const guests = await minuteStep("guests", () =>
    runGuestsDue(env.DB, {
      clock: () => at,
      floor: parseFloor(env.APPROVAL_FLOOR),
      events: jobsEventSink(jobScopeOf(env)),
      waiting: hostMail?.guests,
    }),
  );
  const guestMail = await minuteStep("guest emails", () =>
    sendGuestMail(
      { db: env.DB.query, integrations: integrationRuntime(env), clock: () => at },
      { waiting: hostMail?.guests },
    ),
  );
  // Friends who joined, milestones and what is given for them (stage 189), then the emails.
  const rewards =
    hostMail?.rewards === false
      ? null
      : await minuteStep("rewards", () =>
          runRewardsDue(env.DB, {
            integrations: integrationRuntime(env),
            clock: () => at,
            floor: parseFloor(env.APPROVAL_FLOOR),
            events: jobsEventSink(jobScopeOf(env)),
          }),
        );
  const rewardMail = await minuteStep("reward emails", () =>
    sendRewardMail(
      { db: env.DB.query, integrations: integrationRuntime(env), clock: () => at },
      { waiting: hostMail?.rewards },
    ),
  );
  // Money owed (stage 160, ADRs 2201 and 2202): emails about it, and amounts to give the payment
  // provider for someone's next payment.
  const owing = await minuteStep("money owed", () =>
    runOwingDue(
      { crm: env.DB, integrations: integrationRuntime(env), clock: () => at },
      { waiting: hostMail?.owing },
    ),
  );
  // Telling people about a change (stage 188, ADRs 2480 to 2482): the emails, alerts and texts, and
  // a price or a rule on its day.
  const notices = await minuteStep("notices", () =>
    runNoticesDue(
      {
        crm: env.DB,
        integrations: integrationRuntime(env),
        floor: parseFloor(env.APPROVAL_FLOOR),
        clock: () => at,
      },
      { waiting: hostMail?.notices },
    ),
  );
  // The emails about warnings and set fees (stage 180, ADR 2400).
  const warningMail = await minuteStep("warning emails", () =>
    sendWarningMail(
      { db: env.DB.query, integrations: integrationRuntime(env), clock: () => at },
      { waiting: hostMail?.warnings },
    ),
  );
  // What somebody joined on, a contract about to end, and leaving (stage 161, ADR 2215).
  const subscriptionMail = await minuteStep("membership emails", () =>
    sendSubscriptionMail(
      { db: env.DB.query, integrations: integrationRuntime(env), clock: () => at },
      { waiting: hostMail?.subscriptions },
    ),
  );
  // Quotes (stage 35 step 6, ADR 0736): sent quotes past their valid-until expire. A quiet minute
  // is one indexed read.
  const quotes = await minuteStep("quotes", () =>
    runQuotesDue(env.DB, {
      clock: () => at,
      floor: parseFloor(env.APPROVAL_FLOOR),
    }),
  );
  // Customer sign-in (ADR 0459): admins hear within a minute when a plan going on sale opened
  // sign-up to anyone ("anyone starting a subscription" on). Nothing while the switch is off.
  const customerSignup = await minuteStep("customer sign-up", async () => {
    const { opened } = await watchSubscriberSignup(env.DB, at);
    return { opened };
  });
  // Quiet hours (stage 30, ADR 0676): texts and pushes that waited for them to end are ready to
  // go, or expired when their moment passed. Then every push ready to go is handed to the push
  // connection (ADR 2080), and every text ready to go (released now, its push not taken, back
  // after a full pending pool, or held and not yet put to a person) to the text connection (ADR
  // 0672). A quiet minute is one read of whether there is any.
  const routineMessages = await minuteStep("routine messages", async () => {
    const db = env.DB.query;
    const now = at.toISOString();
    const deps = { db, integrations: integrationRuntime(env) };
    const due = await phoneMessagesDue(db, now);
    const released = due ? await releaseWaitingRoutineMessages(db, now) : { ready: [], expired: 0 };
    const pushes = due ? await sendReadyPushes(deps, { now }) : { sent: 0, other: 0 };
    const texts = due ? await sendReadyTexts(deps, { now }) : { sent: 0, waiting: 0, other: 0 };
    // A staff member's texts scheduled for the end of quiet hours (ADR 1320 decision 11), each
    // check asked again. A quiet minute is one indexed read.
    const scheduled = await sendScheduledTexts(deps, now);
    return { ready: released.ready.length, expired: released.expired, pushes, texts, scheduled };
  });
  // Follow-ups (stage 103, ADR 1370): what a step lined up for a card and is due now. A task is
  // made; a text is decided at this moment (the register, quiet hours, the limit shared with
  // campaigns, the switch) and sent, held, kept waiting or listed as not sent. A quiet minute is
  // one indexed read.
  const followUps = await minuteStep("follow-ups", () =>
    runFollowUpsDue({ db: env.DB, integrations: integrationRuntime(env) }, at.toISOString()),
  );
  // Campaigns (stage 103 step 7, ADR 1370): what a campaign's own request did not send, a bounded
  // number a minute, each person decided again at this moment. A quiet minute is one indexed read.
  const campaigns = await minuteStep("campaigns", () =>
    runCampaignsDue({ db: env.DB.query, integrations: integrationRuntime(env) }, at.toISOString()),
  );
  // Accounting (stage 61 step 4, ADR 0882): the outbox's entries go to the books as the host, a
  // bounded number a minute, each once; from 02:00 in the business's zone the daily pass builds
  // the settled days. A quiet minute is one indexed read.
  const accounting = await minuteStep("accounting", () =>
    runAccountingDue({
      db: env.DB.query,
      integrations: integrationRuntime(env),
      clock: () => at,
    }),
  );
  // Linked doors (stage 190, ADR 2501): what happened at them is taken in, and whoever may come in
  // now and could not, or the other way round, is told to them. Last, so that what this minute's
  // steps changed is told in it. With no door on it is one indexed read.
  const doors = await minuteStep("doors", () =>
    runDoorsDue({
      db: env.DB,
      integrations: integrationRuntime(env),
      clock: () => at,
      floor: parseFloor(env.APPROVAL_FLOOR),
      events: jobsEventSink(jobScopeOf(env)),
    }),
  );
  return {
    paused: false,
    schedules,
    integrationEvents,
    notifications,
    duplicates,
    orders,
    payouts,
    publishing,
    reindex,
    recurring,
    keeps,
    waitlist,
    repeats,
    timedMoves,
    lends,
    misses,
    staffing,
    checklists,
    bookingSystemLists,
    acknowledgements,
    agreements,
    agreementCopies,
    agreementAsks,
    personStopMail,
    healthMail,
    healthForms,
    offerMail,
    familyMail,
    waiverMail,
    guests,
    guestMail,
    rewards,
    rewardMail,
    owing,
    warningMail,
    subscriptionMail,
    notices,
    quotes,
    customerSignup,

    deferredRuns,
    routineMessages,
    followUps,
    campaigns,
    accounting,
    doors,
  };
}

async function minuteStep<T>(name: string, run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch (error) {
    console.error(`minute cron: ${name} failed`, errorForLog(error));
    return null;
  }
}

/**
 * The shape the app's Node host is typed against (runner-entry.d.ts), checked here against the
 * class and its start, so the two cannot drift.
 */
export const ENTRY_SHAPE: {
  Runner: typeof import("./runner-entry.d.ts").default;
  startRunner: typeof import("./runner-entry.d.ts").startRunner;
  runnerJobKinds: typeof import("./runner-entry.d.ts").runnerJobKinds;
  minuteTick: typeof import("./runner-entry.d.ts").minuteTick;
  startConnections: typeof import("./runner-entry.d.ts").startConnections;
  connectionsClient: typeof import("./runner-entry.d.ts").connectionsClient;
} = {
  Runner,
  startRunner,
  runnerJobKinds,
  minuteTick,
  startConnections: startConnections as never,
  connectionsClient,
};
