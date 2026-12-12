// Stage 16 (ADR 0247): a merge re-points extension relations to the survivor, generically from
// core_extension_fields: Deals' deal.organisation, and a fixture extension declaring single and
// many relations to people (acceptance criterion 6). A deal's people are its parties (ADR 1141),
// which follow a merged person too.
import deals from "@composable-os/pack-deals";
import { toManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";

let member: ActingUser;
let ext: string;

beforeAll(async () => {
  await createUser("admin");
  member = await createUser("member");
  // What extension.install leaves behind for Deals, without the sandbox (as deals-dashboards).
  const dealsManifest = toManifest(deals);
  await reconcile(dealsManifest);
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role, kind) VALUES ('extension:deals', 'Deals', 'deals@extensions.crm.invalid', false, ?, ?, 'member', 'extension') ON CONFLICT DO NOTHING",
    now,
    now,
  );
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES ('deals', 'shipped', 'active', ?, 'test', ?, 'extension:deals', ?, ?) ON CONFLICT (id) DO UPDATE SET source = excluded.source, status = excluded.status, version = excluded.version, commit_oid = excluded.commit_oid, manifest = excluded.manifest, user_id = excluded.user_id, installed_at = excluded.installed_at, updated_at = excluded.updated_at",
    dealsManifest.version,
    JSON.stringify(dealsManifest),
    now,
    now,
  );
  ext = extId("dup");
  await reconcile(
    manifest(ext, {
      objects: {
        ticket: {
          label: "Ticket",
          plural: "Tickets",
          titleField: "summary",
          fields: {
            summary: { type: "text", label: "Summary", required: true },
            contact: { type: "relation", label: "Contact", to: "person" },
            watchers: { type: "relation", label: "Watchers", to: "person", many: true },
          },
        },
      },
    }),
  );
});

async function values(object: string, id: string) {
  return (await invoke("record.get", { object, id }, context(member))).values as Record<
    string,
    unknown
  >;
}

describe("merge re-points extension relations", () => {
  it("deals follow a merged organisation", async () => {
    const survivor = await invoke("organisation.create", { name: unique("Org ") }, context(member));
    const merged = await invoke("organisation.create", { name: unique("Org ") }, context(member));
    const deal = await invoke(
      "record.create",
      { object: "deals.deal", values: { name: unique("Deal "), organisation: merged.id } },
      context(member),
    );
    await invoke(
      "organisation.merge",
      { survivorId: survivor.id, mergedId: merged.id },
      context(member),
    );
    expect((await values("deals.deal", deal.id)).organisation).toBe(survivor.id);
  });

  it("a deal's parties, and any extension relation to people, follow a merged person", async () => {
    const survivor = await invoke("person.create", { displayName: unique("P ") }, context(member));
    const merged = await invoke("person.create", { displayName: unique("P ") }, context(member));
    const bystander = await invoke("person.create", { displayName: unique("B ") }, context(member));
    const deal = await invoke(
      "record.create",
      { object: "deals.deal", values: { name: unique("Deal ") } },
      context(member),
    );
    await invoke(
      "party.add",
      { object: "deals.deal", recordId: deal.id, personId: merged.id, role: "champion" },
      context(member),
    );
    const ticket = await invoke(
      "record.create",
      {
        object: `${ext}.ticket`,
        values: {
          summary: "Broken",
          contact: merged.id,
          watchers: [bystander.id, merged.id, survivor.id],
        },
      },
      context(member),
    );
    await invoke("person.merge", { survivorId: survivor.id, mergedId: merged.id }, context(member));

    const { items } = (await invoke(
      "party.list",
      { object: "deals.deal", recordId: deal.id },
      context(member),
    )) as { items: { personId: string; role: string }[] };
    expect(items.map((p) => [p.personId, p.role])).toEqual([[survivor.id, "champion"]]);
    const t = await values(`${ext}.ticket`, ticket.id);
    expect(t.contact).toBe(survivor.id);
    // The merged id becomes the survivor's, once, keeping the order.
    expect(t.watchers).toEqual([bystander.id, survivor.id]);
  });
});
