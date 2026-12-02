// Stage 6b, AC4 (automation run-as): an automation declares a connection it needs. Once installed
// it waits for connections; on its page an admin picks one of their connections, with the consent
// spelled out ("Allow … to use … as you"), and the automation becomes active. The Permissions card
// shows the consent (who allowed it, when); Revoke, confirmed, pauses it as "Waiting for
// connections" and offers the picker again.
import { expect, test } from "@playwright/test";
import { extensionId, installExtension } from "./extension-authoring.ts";
import { expectNoHorizontalScroll, open, unique } from "./helpers.ts";
import { connectFake, FAKE_TITLE, fakeAddress, openIntegrations } from "./integration-helpers.ts";

const LABEL = "Welcome email";

/** An extension whose automation needs a fake-provider connection (it never fires here). */
function runAsSource(id: string, endpoint: string): string {
  return `import { defineAutomation, defineExtension } from "@composable-os/sdk";

// Installed by the stage 6b run-as e2e spec.
export default defineExtension({
  id: "${id}",
  version: "1.0.0",
  contractVersion: 1,
  label: "Run-as test",
  description: "An automation that sends mail through a connection it is allowed to use.",
  permissions: { read: ["person"], modules: ["ops", "fake"] },
  automations: {
    welcome: defineAutomation({
      label: "${LABEL}",
      description: "When the endpoint receives an event, look at the mailbox.",
      trigger: { type: "webhook", endpoint: "${endpoint}" },
      connections: [{ id: "mailbox", gatekeeper: "fake", purpose: "Send the welcome email" }],
      steps: [{ name: "look" }],
      async run(event, step) {
        return step.do("look", () => ({ seen: event.integration?.type ?? null }));
      },
    }),
  },
});
`;
}

test("bind a connection to an automation, see the consent, and revoke it", async ({ page }) => {
  test.setTimeout(150_000);
  const address = fakeAddress("runas");
  await openIntegrations(page);
  await connectFake(page, address);

  const id = extensionId("ras");
  const automationId = `${id}.welcome`;
  await installExtension(
    page,
    id,
    { "index.ts": runAsSource(id, `runas-${unique()}`.toLowerCase()) },
    "Send a welcome email",
  );

  // Installed, it waits for a connection; its page says which and why.
  await open(page, `/automations/${automationId}`);
  await expect(page.getByTestId("connections-banner")).toContainText("Waiting for connections");
  const card = page.getByTestId("card-permissions");
  const slot = card.locator('[data-testid=connection-slot][data-slot="mailbox"]');
  await expect(slot).toContainText("Send the welcome email");
  await expect(slot).toHaveAttribute("data-bound", "false");

  // Allow it to use my connection, with the consent spelled out.
  const binder = slot.getByTestId("connection-binder");
  // Pick the new connection (earlier runs left other fake connections in the shared database).
  await binder.getByRole("combobox", { name: "Connection for mailbox" }).click();
  await page.getByRole("option", { name: `${FAKE_TITLE} · ${address}` }).click();
  await expect(binder.getByTestId("consent-text")).toHaveText(
    `Allow “${LABEL}” to use ${FAKE_TITLE} · ${address} as you?`,
  );
  await expectNoHorizontalScroll(page);
  await binder.getByRole("button", { name: "Allow" }).click();
  await expect(slot).toHaveAttribute("data-bound", "true");
  const resume = page.getByTestId("connections-banner").getByRole("button");
  if (await resume.isVisible().catch(() => false)) await resume.click();

  // Active, and the Permissions card records the consent.
  await expect(page.getByTestId("automation-status")).toHaveText("Active");
  await expect(page.getByTestId("connections-banner")).toHaveCount(0);
  await expect(slot.getByTestId("connection-binding")).toContainText(`Uses ${FAKE_TITLE} as you`);
  await expect(slot.getByTestId("connection-consent")).toContainText("Allowed by you");
  await expectNoHorizontalScroll(page);

  // Revoke, confirmed: it pauses, waiting for connections, and offers the picker again.
  await slot.getByRole("button", { name: "Revoke mailbox" }).click();
  const confirm = page.getByRole("alertdialog", { name: `Revoke ${FAKE_TITLE}?` });
  await confirm.getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByTestId("automation-status")).toHaveText("Paused");
  const banner = page.getByTestId("connections-banner");
  await expect(banner).toContainText("Waiting for connections");
  await expect(slot).toHaveAttribute("data-bound", "false");
  await expect(slot.getByTestId("connection-revoked")).toContainText("revoked");
  await expect(slot.getByTestId("connection-binder")).toBeVisible();
});
