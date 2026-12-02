// Runtime extensions for the specs that need one: an admin installs it through the HTTP surface
// (`extension.install` with files, actor human). Extension authoring is not exposed over MCP or to
// the Assistant (stage 87 step 10, ADR 1090): the builder writes a business's extensions.
import { expect, type Page } from "@playwright/test";
import { unique } from "./helpers.ts";
import { type ConnectedApp, connectApp } from "./mcp.ts";

/** A fresh extension id (lowercase letters and digits). */
export function extensionId(prefix = "prj"): string {
  return `${prefix}${unique()}`
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 30);
}

/**
 * The AC6 "Projects" extension: an object linked to Organisations, with a status select, a budget
 * currency and a formula field. `extraField` adds a field (v2).
 */
export function projectsSource(id: string, version = "1.0.0", extraField = ""): string {
  return `import { defineExtension } from "@composable-os/sdk";

// Projects for organisations, installed by the stage 3 end-to-end spec.
export default defineExtension({
  id: "${id}",
  version: "${version}",
  contractVersion: 1,
  label: "Projects",
  description: "Projects linked to organisations, with a status and a budget.",
  permissions: { read: ["organisation"], modules: ["ops"] },
  objects: {
    project: {
      role: "setup",
      label: "Project",
      plural: "Projects",
      icon: "folder-kanban",
      titleField: "name",
      // Made by hand (ADR 1050): without it the list has no New button.
      byHand: { label: "New project", fields: ["name", "organisation", "budget"] },
      fields: {
        name: { type: "text", label: "Name", required: true },
        organisation: { type: "relation", label: "Organisation", to: "organisation" },
        status: {
          type: "select",
          label: "Status",
          options: [
            { value: "planned", label: "Planned" },
            { value: "active", label: "Active" },
            { value: "done", label: "Done" },
          ],
        },
        budget: { type: "currency", label: "Budget", currency: "AUD" },
        openBudget: {
          type: "formula",
          label: "Open budget",
          expression: 'if(status = "done", 0, coalesce(budget, 0))',
        },${extraField}
      },
    },
  },
});
`;
}

export interface Installed {
  version: string;
  commit: string;
}

/** Installs `files` as runtime extension `id`, as the signed-in admin (the check must pass). */
export async function installExtension(
  page: Page,
  id: string,
  files: Record<string, string>,
  message: string,
): Promise<Installed> {
  const response = await page.request.post("/api/v1/op/extension.install", {
    data: { id, files, message },
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: Installed; error?: unknown };
  expect(response.status(), JSON.stringify(body).slice(0, 500)).toBe(200);
  return body.data as Installed;
}

/** An MCP client with the admin scope. */
export function connectAdminApp(page: Page, baseURL: string): Promise<ConnectedApp> {
  return connectApp(page, baseURL, `E2E agent ${unique()}`, ["read", "write", "admin"]);
}
