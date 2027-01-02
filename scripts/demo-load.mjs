// Fills a local business with its product's demo, from nothing, in one command (stage 191):
//
//   COS_DEV_PRODUCT=gym pnpm dev        in one terminal
//   pnpm demo:load                      in another: signs up the first owner and loads the demo
//   pnpm demo:load --clear              takes it out again
//
// It is the Load button on Settings, Demo data (`demo.step`), pressed until it is done, so what it
// makes is made by the host's own operations and is the same each time for the same day. Only a
// local address is accepted: a deployed test client is loaded from its own Settings.
const args = process.argv.slice(2);
const given = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const base = new URL(given("url") ?? "http://localhost:5173");
if (!["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)) {
  console.error(`${base.origin} is not on this computer. Load its demo from Settings, Demo data.`);
  process.exit(1);
}
const email = given("email") ?? "owner@example.com";
// A made-up owner of a made-up business on this computer.
const password = given("password") ?? "local-demo-password";
const headers = { "content-type": "application/json", origin: base.origin };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function signIn() {
  const post = (path, body) =>
    fetch(new URL(path, base), { method: "POST", headers, body: JSON.stringify(body) });
  const signedIn = () => post("/api/auth/sign-in/email", { email, password });
  let answer = await signedIn();
  if (!answer.ok) {
    // The first account on a new business is its owner.
    await post("/api/auth/sign-up/email", { email, password, name: "Kit Lane" });
    answer = await signedIn();
  }
  if (!answer.ok) throw new Error(`Could not sign in as ${email}: ${await answer.text()}`);
  headers.cookie = answer.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

async function op(name, input) {
  const answer = await fetch(new URL(`/api/v1/op/${name}`, base), {
    method: "POST",
    headers: { ...headers, "idempotency-key": crypto.randomUUID() },
    body: JSON.stringify(input),
  });
  const body = await answer.json();
  if (!answer.ok) throw new Error(`${name}: ${body.error?.message ?? answer.status}`);
  return body.data;
}

/** A new business installs its packs as it starts, one after another: the demo needs them all. */
async function packsReady() {
  let before = -1;
  for (let i = 0; i < 60; i++) {
    const { items } = await op("extension.list", {});
    const active = items.filter((e) => e.status === "active").length;
    if (active > 0 && active === items.length && active === before) return;
    before = active;
    await wait(4000);
  }
  throw new Error("The product's packs are still installing. Try again in a minute.");
}

await signIn();
await packsReady();
// A new business needs its time zone and its name before anything else: the demo's hours are in it.
const { needs } = await op("setup.status", {});
if (needs.length) {
  const zone = given("timezone") ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  await op("settings.update", {
    orgName: given("name") ?? "Demo business",
    ...(needs.includes("timezone") ? { timezone: zone } : {}),
  });
  // What its prices are in, chosen before the first order: orders keep the currency they start in.
  const currency = given("currency") ?? "AUD";
  await op("order.settings.update", { currency });
  await op("settings.update", { baseCurrency: currency });
  await op("setup.finish", { outcome: "skipped" });
}
const { datasets, refused } = await op("demo.status", {});
const dataset = datasets[0]?.dataset;
if (!dataset) {
  console.error(`This business has no demo${refused ? ` (${refused})` : ""}.`);
  process.exit(1);
}
const clear = args.includes("--clear");
const began = Date.now();
let stuck = 0;
let last = "";
for (;;) {
  const job = await op(clear ? "demo.clear" : "demo.step", { dataset, confirm: true });
  const seconds = Math.round((Date.now() - began) / 1000);
  console.log(
    clear
      ? `${seconds} s: ${job.records} records left`
      : `${seconds} s: ${job.done} of ${job.total} steps`,
  );
  if (clear ? job.state === "none" : job.state === "loaded") break;
  // The same answer a few times over, with nothing to wait for: it is not going to move.
  const now = `${job.done} ${job.records} ${job.error ?? ""}`;
  stuck = now === last && !job.waiting ? stuck + 1 : 0;
  last = now;
  if (stuck > 3) throw new Error(job.error ?? job.failed?.[0] ?? "It stopped.");
  if (job.waiting || job.error) await wait(1000);
}
console.log(clear ? "Cleared." : `Loaded. Sign in at ${base.origin} as ${email}, ${password}.`);
