// cos-checks (stage 87 step 4, ADR 1092): the Worker that holds the checks sandbox, a Cloudflare
// container built for each release from the platform's checkout (Dockerfile). cos-runner reaches
// it over a service binding (CHECKS_SANDBOX) and never anything else: no public URL.
//
// The container has no network (`enableInternet = false`, no allowed host): the code it runs is a
// business's extension and its tests, written by the builder's model. One container per client,
// named by the `cos-checks-instance` header the runner's binding sets (on a host of many clients,
// its wrapper sets the client there and nothing else can), so one business's files never share a
// container with another's. It sleeps after ten idle minutes.
//
// Each answer says how long the container took to be ready (`cos-checks-start: cold;ms=…` or
// `warm;ms=…`): the runner logs it beside the run's own time, which is how a check's time from a
// cold container is read on a deployment (docs/deploying.md, "The checks sandbox on a fleet").
import { Container, getContainer } from "@cloudflare/containers";

/** The header that names the container a run goes to. */
export const INSTANCE_HEADER = "cos-checks-instance";

/** The answer's header that says whether the container was started for it, and how long it took. */
export const START_HEADER = "cos-checks-start";

const INSTANCE = /^[A-Za-z0-9_-]{1,64}$/;

export class ChecksContainer extends Container<Env> {
  override defaultPort = 8080;
  override sleepAfter = "10m";
  override enableInternet = false;

  override async fetch(request: Request): Promise<Response> {
    const cold = !this.ctx.container?.running;
    const began = Date.now();
    await this.startAndWaitForPorts(this.defaultPort);
    const ready = Date.now() - began;
    const answer = await this.containerFetch(request, this.defaultPort);
    const headers = new Headers(answer.headers);
    headers.set(START_HEADER, `${cold ? "cold" : "warm"};ms=${ready}`);
    return new Response(answer.body, { status: answer.status, headers });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const instance = request.headers.get(INSTANCE_HEADER) ?? "checks";
    if (!INSTANCE.test(instance)) return new Response("Bad instance", { status: 400 });
    return getContainer(env.CHECKS_CONTAINER, instance).fetch(request);
  },
} satisfies ExportedHandler<Env>;
