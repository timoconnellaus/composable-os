// Makes the gym the days happen in: its first owner, the demo (the `pnpm demo:load` a person runs),
// the gym's email going out from its own address, and members free to join on the website.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, expect, type FullConfig, type Page, request } from "@playwright/test";
import { open } from "../e2e/helpers.ts";
import { connectionId } from "../e2e/integration-helpers.ts";
import { AUTH, op, PHONE_URL } from "./gym.ts";

// A made-up owner, as scripts/demo-load.mjs signs them up.
const OWNER = { email: "owner@example.com", password: "local-demo-password" };

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error("baseURL is not set");
  // Beside this process, not in its place: it has to keep reading what the server prints, or the
  // server stops at a full pipe.
  const load = spawn(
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
  const [code] = await once(load, "exit");
  if (code !== 0) throw new Error("The demo gym could not be made: what it printed is above");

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
  // A server kept up between runs (GYM_REUSE=1) sends from its address already.
  if (!emailConnectionId) {
    const browser = await chromium.launch();
    const page = await (await browser.newContext({ baseURL, storageState })).newPage();
    const id = await connectEmail(page);
    await op(api, "customer.settings.update", { signup: "open", emailConnectionId: id });
    await op(api, "notification.updateDeliverySettings", { email: id });
    await open(page, "/settings/users");
    const signInMail = page.getByTestId("sign-in-mail");
    await signInMail.getByRole("switch").click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Send without review" })
      .click();
    await signInMail.and(page.locator('[data-ready="true"]')).waitFor();
    await letItSend(page);
    await browser.close();
  }
  await api.dispose();
}

/** The gym's own address, added in Settings, Integrations. Its connection's id. */
async function connectEmail(page: Page): Promise<string> {
  await open(page, "/settings/integrations");
  const offered = page
    .getByTestId("catalogue-item")
    .and(page.locator('[data-vendor="email-send"]'));
  const enable = offered.getByRole("switch", { name: "Enable Email sending" });
  await enable.click();
  await expect(enable).toHaveAttribute("aria-checked", "true");
  await offered.getByRole("button", { name: "Connect for the org: Email sending" }).click();
  const connection = page
    .getByTestId("connection")
    .filter({ has: page.getByRole("heading", { name: "Email sending" }) });
  await expect(connection).toHaveAttribute("data-status", "active", { timeout: 20_000 });
  await connection.getByRole("button", { name: "Add resource" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a resource" });
  await dialog.getByRole("textbox", { name: "Sender address" }).fill("hello@example.com");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(connection.getByTestId("connection-resource")).toHaveCount(1);
  return await connectionId(connection);
}

/** Settings, Messages: the packs' emails may use the address, and go without being approved. */
async function letItSend(page: Page): Promise<void> {
  await open(page, "/settings/routine-email");
  const turnOn = page.getByRole("button", { name: "See them and turn them on" });
  await turnOn.click();
  const asked = page.getByRole("alertdialog");
  await asked.getByRole("button", { name: "Send them" }).click();
  // While it is open nothing behind it has a role, so the page would read as done and empty.
  await expect(asked).toHaveCount(0);
  await expect(turnOn).toHaveCount(0);
  const packs = page.getByTestId(/^routine-pack-/).getByRole("switch");
  await expect(packs.first()).toBeVisible();
  for (const pack of await packs.all()) {
    await pack.click();
    await expect(pack).toBeChecked();
  }
}
