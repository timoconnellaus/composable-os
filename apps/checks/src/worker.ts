// cos-checks (stage 87 step 4, ADR 1092): the Worker that holds the checks sandbox, a Cloudflare
// container built for each release from the platform's checkout (Dockerfile). cos-runner reaches
// it over a service binding (CHECKS_SANDBOX) and never anything else: no public URL.
//
// The container has no network (`enableInternet = false`, no allowed host): the code it runs is a
// business's extension and its tests, written by the builder's model. One container per client,
// named by the `cos-checks-instance` header the runner's binding sets (on a host of many clients,
// its wrapper sets the client there and nothing else can), so one business's files never share a
// container with another's. It sleeps after ten idle minutes.
import { Container, getContainer } from "@cloudflare/containers";

/** The header that names the container a run goes to. */
export const INSTANCE_HEADER = "cos-checks-instance";

const INSTANCE = /^[A-Za-z0-9_-]{1,64}$/;

export class ChecksContainer extends Container<Env> {
  override defaultPort = 8080;
  override sleepAfter = "10m";
  override enableInternet = false;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const instance = request.headers.get(INSTANCE_HEADER) ?? "checks";
    if (!INSTANCE.test(instance)) return new Response("Bad instance", { status: 400 });
    return getContainer(env.CHECKS_CONTAINER, instance).fetch(request);
  },
} satisfies ExportedHandler<Env>;
