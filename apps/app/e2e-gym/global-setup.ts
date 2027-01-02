// Makes the gym the days happen in: its first owner, the demo (the `pnpm demo:load` a person runs),
// the gym's email going out to a pretend mailbox, and members free to join on the website.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type FullConfig, request } from "@playwright/test";
import { open } from "../e2e/helpers.ts";
import {
  addFakeResource,
  connectFake,
  connectionId,
  fakeAddress,
  openIntegrations,
} from "../e2e/integration-helpers.ts";
import { AUTH, type Gym, op, PHONE_URL } from "./gym.ts";

// A made-up owner, as scripts/demo-load.mjs signs them up.
const OWNER = { email: "owner@example.com", password: "local-demo-password" };

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error("baseURL is not set");
  execFileSync(
    process.execPath,
    [
      join(import.meta.dirname, "../../../scripts/demo-load.mjs"),
      `--url=${baseURL}`,
      `--email=${OWNER.email}`,
      `--password=${process.env.GYM_PASSWORD ?? OWNER.password}`,
      "--name=Kestrel Lane Gym",
      "--timezone=Australia/Sydney",
    ],
    { stdio: "inherit" },
  );

  mkdirSync(AUTH, { recursive: true });
  const api = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } });
  const signedIn = await api.post("/api/auth/sign-in/email", {
    data: { email: OWNER.email, password: process.env.GYM_PASSWORD ?? OWNER.password },
  });
  if (!signedIn.ok()) throw new Error(`The owner could not sign in: ${signedIn.status()}`);
  const storageState = join(AUTH, "owner.json");
  await api.storageState({ path: storageState });
  await op(api, "order.settings.update", { returnOrigins: [baseURL, new URL(PHONE_URL).origin] });

  const { emailConnectionId } = await op<{ emailConnectionId: string | null }>(
    api,
    "customer.settings.get",
  );
  // A server kept up between runs (GYM_REUSE=1) has its mailbox already, kept in gym.json.
  if (!emailConnectionId) {
    const browser = await chromium.launch();
    const page = await (await browser.newContext({ baseURL, storageState })).newPage();
    const outbox = fakeAddress("kestrel-lane");
    await openIntegrations(page);
    const mail = await connectFake(page, outbox, "org");
    await addFakeResource(page, mail, "Outbox", outbox);
    const id = await connectionId(mail);
    await op(api, "customer.settings.update", { signup: "open", emailConnectionId: id });
    await op(api, "notification.updateDeliverySettings", { email: id });
    await open(page, "/settings/users");
    const signInMail = page.getByTestId("sign-in-mail");
    await signInMail.getByRole("switch").click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Send without review" })
      .click();
    await page.locator('[data-testid="sign-in-mail"][data-ready="true"]').waitFor();
    await browser.close();
    writeFileSync(join(AUTH, "gym.json"), JSON.stringify({ outbox } satisfies Gym));
  }
  await api.dispose();
}
