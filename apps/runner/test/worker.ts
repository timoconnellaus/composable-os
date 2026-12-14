// The runner's entry for its Workers test pool, and the module `wrangler types` reads the classes
// of wrangler.jsonc's bindings from (stage 68 step 7): the runner's main module is gone with its
// lazy shells (ADR 1230's dated note), and the Node host starts the runner in process
// (`startRunner`). The suites still on the pool (until stage 68 step 11) start it here, with the
// pool's environment, and the runtime constructs the classes ./runner.ts exports directly.
import { env } from "cloudflare:workers";
import Runner, { startRunner } from "../src/runner.ts";

startRunner(env as unknown as Env);

export {
  AutomationWorkflow,
  CodeModeGate,
  ConnectCallback,
  ExtensionWorkspace,
  FakeAccount,
  FakeGatekeeper,
  FakeGatekeeperVendor,
  FakeHookController,
  FakeProvider,
  FakeUser,
  FakeVerifier,
  HelloWorkflow,
  HostHookInitiator,
  IntegrationHost,
  ParkingLedger,
  PaymentSink,
  WorkspaceTransfer,
} from "../src/runner.ts";
export default Runner;
