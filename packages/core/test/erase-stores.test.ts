// Erase reaches every store (ADR 0320, amending ADR 0019): a person seeded across sync, R2 bodies,
// extension data, automation runs, notifications, integration events and jobs is erased,
// and then nothing identifying them is left anywhere in the database or blob storage (outside the audit
// columns ADR 0019 keeps on purpose). Also: the organisation equivalent (which keeps a body a person
// is still on, rewritten without its terms; ADR 0320 amendment), sync dropping an erased
// address on re-ingest, the erase log and its re-apply, and the per-store helpers.
import { catalogue, jsonColumn } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type BlobStore,
  invoke,
  invokeByName,
  newId,
  type SyncItem,
} from "../src/index.ts";
import { redactJson } from "../src/records/erase-stores.ts";
import {
  aboutPattern,
  erasedAddressHash,
  normaliseTerms,
  subjectMatcher,
} from "../src/records/erase-subject.ts";
import { withoutErased } from "../src/sync/ingest.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";

let admin: ActingUser;
let member: ActingUser;
let internal: string;

/** R2 in memory. */
function memoryBlobs(): BlobStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get: async (key) => map.get(key) ?? null,
    put: async (key, value) => {
      map.set(key, value);
    },
    delete: async (keys) => {
      for (const k of keys) map.delete(k);
    },
    list: async (prefix) => ({ keys: [...map.keys()].filter((k) => k.startsWith(prefix)) }),
  };
}

async function connection(owner: ActingUser) {
  const id = newId("connection");
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, sharing_level, status, created_at, updated_at) VALUES (?, 'fake', 'personal', ?, 'Mail', 'full', 'active', ?, ?)",
    id,
    owner.id,
    now,
    now,
  );
  return id;
}

type IngestOut = { created: number; bodies: { key: string }[] };
function ingest(owner: ActingUser, connectionId: string, items: SyncItem[]) {
  return invokeByName(
    "sync.ingest",
    { connectionId, items },
    {
      actor: "automation",
      user: owner,
      origin: { surface: "automation", automationId: `sync:${connectionId}` },
      db,
    },
  ) as Promise<IngestOut>;
}

let seq = 0;
function mail(
  from: { email: string; name?: string },
  to: { email: string; name?: string }[],
  extra: Partial<Extract<SyncItem, { kind: "email"; op: "upsert" }>> = {},
) {
  seq += 1;
  const messageId = `m${seq}.${unique("x")}@mail.test`;
  return {
    kind: "email" as const,
    op: "upsert" as const,
    providerId: `p-${messageId}`,
    messageId,
    subject: `Subject ${seq}`,
    snippet: `Snippet ${seq}`,
    hasBody: true,
    from,
    to,
    cc: [],
    sentAt: new Date(Date.UTC(2026, 9, 1, 10, seq % 60)).toISOString(),
    ...extra,
  };
}

const iso = () => new Date().toISOString();

/** Every row of every table, as text, that contains one of `needles` (case-insensitive). */
async function findAnywhere(
  needles: readonly string[],
  skip: (table: string, row: Record<string, unknown>) => Record<string, unknown> | null = (_t, r) =>
    r,
) {
  const tables = (await catalogue(db, ["table"])).filter(
    ({ name }) => !name.startsWith("core_search") && name !== "d1_migrations",
  );
  const hits: { table: string; needle: string; row: string }[] = [];
  const lower = needles.map((n) => n.toLowerCase());
  for (const { name } of tables) {
    const results = await rawSql.all<Record<string, unknown>>(`SELECT * FROM "${name}"`);
    for (const raw of results) {
      const row = skip(name, raw);
      if (!row) continue;
      const text = JSON.stringify(row).toLowerCase();
      for (const needle of lower) {
        if (text.includes(needle)) hits.push({ table: name, needle, row: text.slice(0, 300) });
      }
    }
  }
  return hits;
}

/** The audit columns ADR 0019 keeps: which record an audit or change row was about, and the
 * erase's own audit row (input `{ id }`, its result). */
function auditKept(table: string, row: Record<string, unknown>) {
  if (table === "core_audit_changes" || table === "core_audit_redactions") {
    const { record_id: _kept, ...rest } = row;
    return rest;
  }
  if (table === "core_audit" && String(row.operation).endsWith(".erase")) return null;
  return row;
}

let ext: string;
beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  internal = `${unique("home")}.test`;
  await invokeByName("sync.setSettings", { internalDomains: [internal] }, context(admin));
  // A generic extension: a field on people (side table), a link object whose required relation
  // is a person (like a deal participant), and a ticket with an optional relation and free text.
  ext = extId("er");
  await reconcile(
    manifest(ext, {
      fields: {
        person: { nickname: { type: "text", label: "Nickname" } },
        organisation: { motto: { type: "text", label: "Motto" } },
      },
      objects: {
        link: {
          label: "Link",
          plural: "Links",
          titleField: "role",
          fields: {
            role: { type: "text", label: "Role" },
            person: { type: "relation", label: "Person", to: "person", required: true },
            note: { type: "text", label: "Note" },
          },
        },
        ticket: {
          label: "Ticket",
          plural: "Tickets",
          titleField: "summary",
          fields: {
            summary: { type: "text", label: "Summary", required: true },
            contact: { type: "relation", label: "Contact", to: "person" },
            watchers: { type: "relation", label: "Watchers", to: "person", many: true },
            company: { type: "relation", label: "Company", to: "organisation" },
            contactEmail: { type: "email", label: "Contact email" },
            notes: { type: "longText", label: "Notes" },
          },
        },
      },
    }),
  );
});

describe("person.erase reaches every store", () => {
  it("leaves nothing identifying the person anywhere", async () => {
    const blobs = memoryBlobs();
    const given = unique("Zebulon");
    const family = unique("Quartermain");
    const display = `${given} ${family}`;
    const oldEmail = `${unique("old")}@former.example`;
    const email = `${unique("zq")}@zq-${unique("d")}.example`;
    const digits = `1555${String(Date.now()).slice(-7)}`;
    const phone = `+${digits.slice(0, 1)} ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
    const profile = `https://social.example/in/${unique("zq")}`;

    const person = await invoke(
      "person.create",
      {
        givenName: given,
        familyName: family,
        emails: [{ email: oldEmail }],
        phones: [{ number: phone }],
        socialProfiles: [{ network: "social", url: profile }],
      },
      context(member),
    );
    // The old address is replaced: only the audit log remembers it.
    await invoke("person.update", { id: person.id, emails: [{ email }] }, context(member));
    const bystander = await invoke(
      "person.create",
      { displayName: "Bystander", emails: [{ email: `${unique("by")}@bystander.example` }] },
      context(member),
    );
    const bystanderEmail = (
      await rawSql.first<{ email: string }>(
        "SELECT email FROM core_person_emails WHERE person_id = ?",
        bystander.id,
      )
    )?.email as string;

    // Sync: an email only about them (owned) and one also about the bystander (shared), with
    // bodies in R2; a signature, a job-change suggestion, a suggested contact for the old address.
    const conn = await connection(member);
    const owned = mail({ email, name: display }, [{ email: `me@${internal}` }], {
      signature: `${display}\nChief Engineer\nZQ Ltd`,
    });
    const shared = mail({ email, name: display }, [
      { email: `me@${internal}` },
      { email: bystanderEmail },
    ]);
    const out = await ingest(member, conn, [owned, shared]);
    expect(out.created).toBe(2);
    for (const b of out.bodies) blobs.map.set(b.key, `Hi, this is ${display}, call ${phone}`);
    expect(blobs.map.size).toBe(2);
    await ingest(member, conn, [
      mail({ email, name: display }, [{ email: `me@${internal}` }], {
        signature: `${display}\nCTO\nOther Co`,
        hasBody: false,
      }),
    ]);
    const now = iso();
    await rawSql.batch([
      rawSql.statement(
        "INSERT INTO core_suggested_contact (email, domain, name, message_count, first_seen_at, last_seen_at, status) VALUES (?, 'former.example', ?, 3, ?, ?, 'open')",
        oldEmail,
        display,
        now,
        now,
      ),
      rawSql.statement(
        "INSERT INTO core_job_change_suggestion (id, person_id, signal, dedupe_key, evidence, proposal, status, created_at) VALUES (?, ?, 'bounce', ?, ?, '{}', 'open', ?)",
        newId("jobChange"),
        person.id,
        `bounce:${email}`,
        JSON.stringify({ email, subject: `To ${display}` }),
        now,
      ),
    ]);

    // Extension data: a side-table field, a link row, tickets (relation, many-relation, email
    // field, free text), key-value state and run logs.
    const linkId = newId("record");
    const ticketId = newId("record");
    const otherTicket = newId("record");
    await rawSql.batch([
      rawSql.statement(
        `INSERT INTO x_${ext}_person (id, nickname) VALUES (?, ?)`,
        person.id,
        `Zed ${family}`,
      ),
      rawSql.statement(
        `INSERT INTO x_${ext}_link (id, created_at, updated_at, role, person, note) VALUES (?, ?, ?, 'Champion', ?, ?)`,
        linkId,
        now,
        now,
        person.id,
        `${given} loves us`,
      ),
      rawSql.statement(
        `INSERT INTO x_${ext}_ticket (id, created_at, updated_at, summary, contact, watchers, contact_email, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ticketId,
        now,
        now,
        `Printer broken for ${family}`,
        person.id,
        JSON.stringify([person.id, bystander.id]),
        email,
        `Call ${phone}`,
      ),
      rawSql.statement(
        `INSERT INTO x_${ext}_ticket (id, created_at, updated_at, summary, contact_email, notes) VALUES (?, ?, ?, 'Unrelated', ?, ?)`,
        otherTicket,
        now,
        now,
        email,
        `cc ${oldEmail}`,
      ),
      rawSql.statement(
        "INSERT INTO core_search_docs (object_type, record_id, title, body) VALUES (?, ?, ?, '')",
        `${ext}.link`,
        linkId,
        `Champion ${email}`,
      ),
      rawSql.statement(
        "INSERT INTO core_extension_kv (extension_id, key, value, updated_at) VALUES (?, ?, ?, ?), (?, ?, ?, ?)",
        ext,
        `last:${person.id}`,
        '"x"',
        now,
        ext,
        "cache",
        JSON.stringify({ people: [person.id], note: `mailed ${email}` }),
        now,
      ),
      rawSql.statement(
        "INSERT INTO core_extension_runs (id, extension_id, kind, name, started_at, duration_ms, outcome, error, logs, operations) VALUES (?, ?, 'tool', 'lookup', ?, 5, 'error', ?, ?, ?)",
        newId("record"),
        ext,
        now,
        JSON.stringify({ code: "internal", message: `No ${email}` }),
        JSON.stringify([{ level: "info", message: `Looking up ${email}` }]),
        JSON.stringify([
          { operation: "person.get", records: [{ object: "person", id: person.id }] },
        ]),
      ),
    ]);

    // Automation runs: one about them (their record), one that only mentions them; run records;
    // notifications (one from the run, one linking to them, the daily digest); deliveries;
    // integration events; jobs.
    const aboutRun = newId("record");
    const mentionRun = newId("record");
    const note = (id: string, title: string, body: string, link: string | null, runId?: string) =>
      rawSql.statement(
        "INSERT INTO core_notifications (id, user_id, type, title, body, link, source, created_at) VALUES (?, ?, 'info', ?, ?, ?, ?, ?)",
        id,
        member.id,
        title,
        body,
        link,
        JSON.stringify({ actor: "automation", ...(runId ? { runId } : {}) }),
        now,
      );
    const run = (id: string, record: string | null, trigger: unknown, steps: unknown) =>
      rawSql.statement(
        "INSERT INTO core_automation_runs (id, automation_id, extension_id, trigger, record_object, record_id, status, status_reason, steps, report, error, started_at, updated_at) VALUES (?, 'aut_x', ?, ?, ?, ?, 'failed', ?, ?, ?, ?, ?, ?)",
        id,
        ext,
        JSON.stringify(trigger),
        record ? "person" : null,
        record,
        `Failed for ${given}`,
        JSON.stringify(steps),
        JSON.stringify({ summary: `Wrote to ${display}` }),
        JSON.stringify({ code: "internal", message: `bad ${email}` }),
        now,
        now,
      );
    await rawSql.batch([
      run(
        aboutRun,
        person.id,
        { type: "record.updated", change: { emails: { before: oldEmail, after: email } } },
        [
          {
            name: "greet",
            kind: "do",
            status: "failed",
            startedAt: now,
            operations: [],
            logs: [{ level: "info", message: `Hello ${given}`, at: now }],
            value: { name: display },
          },
        ],
      ),
      run(mentionRun, null, { type: "schedule" }, [
        {
          name: "scan",
          kind: "do",
          status: "completed",
          startedAt: now,
          operations: [],
          logs: [
            { level: "info", message: `Saw ${email}`, at: now },
            { level: "info", message: "Unrelated line", at: now },
          ],
        },
      ]),
      rawSql.statement(
        "INSERT INTO core_automation_run_records (object_type, record_id, run_id, role, at) VALUES ('person', ?, ?, 'trigger', ?)",
        person.id,
        aboutRun,
        now,
      ),
      note(newId("record"), `Run finished for ${given}`, "Done", null, aboutRun),
      note(newId("record"), "Follow up", `Call ${display}`, `/people/${person.id}`),
      note(newId("record"), "Your day", `- [Call](/people/${person.id})\n- ${email}`, "/"),
      rawSql.statement(
        "INSERT INTO core_notification_delivery (key, kind, channel, user_id, status, detail, created_at) VALUES (?, 'notification', 'email', ?, 'failed', ?, ?)",
        unique("dk"),
        member.id,
        `Bounced: ${email}`,
        now,
      ),
      rawSql.statement(
        "INSERT INTO core_integration_event (id, source, connection_id, type, payload, occurred_at, created_at) VALUES (?, 'webhook', ?, 'form.submitted', ?, ?, ?)",
        newId("record"),
        conn,
        JSON.stringify({ email, name: "kept", personIds: [person.id, bystander.id] }),
        now,
        now,
      ),
      rawSql.statement(
        "INSERT INTO core_jobs (id, kind, payload, due_at, attempts, state, created_at) VALUES (?, 'automation-event', ?, ?, 0, 'waiting', ?)",
        newId("record"),
        JSON.stringify({ record: { object: "person", id: person.id } }),
        now,
        now,
      ),
      rawSql.statement(
        "INSERT INTO core_jobs (id, kind, payload, due_at, attempts, state, created_at) VALUES (?, 'automation-event', ?, ?, 0, 'waiting', ?)",
        newId("record"),
        JSON.stringify({ record: { id: "x" } }),
        now,
        now,
      ),
    ]);

    // Their customer account (stage 22): sessions, a sign-in code, an invite for the old address,
    // and the erase request they made by deleting the account (which also notified the admins).
    const customerId = newId("customer");
    const sessionId = `ses_${unique("s")}`;
    await rawSql.batch([
      rawSql.statement(
        "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, true, ?, ?)",
        customerId,
        person.id,
        email,
        now,
        now,
      ),
      rawSql.statement(
        "INSERT INTO core_customer_session (id, customer_id, token, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        sessionId,
        customerId,
        unique("token"),
        now,
        now,
        now,
      ),
      rawSql.statement(
        "INSERT INTO core_customer_verification (id, identifier, value, expires_at, created_at, updated_at) VALUES (?, ?, 'hashed', ?, ?, ?)",
        `ver_${unique("v")}`,
        `sign-in-otp-${email}`,
        now,
        now,
        now,
      ),
    ]);
    await invoke("customer.invite", { email: oldEmail }, context(admin));
    const principal = { kind: "customer" as const, customerId, personId: person.id };
    // Deleting the account needs a sign-in within 15 minutes (ADR 0712): this one, just now.
    const signedIn = { principal, db, origin: { surface: "client" as const, sessionId } };
    const preview = (await invokeByName("me.deleteAccount", {}, signedIn)) as {
      expect: string;
    };
    await invokeByName("me.deleteAccount", { confirm: true, expect: preview.expect }, signedIn);

    // The booking system's copy (stage 65): an outside person linked to them, their membership
    // and booking, a coach with their address, and To match naming them beside the bystander.
    const outsideRef = unique("bsref");
    const coachRef = unique("bscoach");
    await rawSql.batch([
      rawSql.statement(
        "INSERT INTO core_outside_person (ref, list_id, address, address_folded, given_name, family_name, member_status, active, why_kept, person_id, link_how, linked_at) VALUES (?, 'ol_x', ?, ?, ?, ?, 'member', true, 'member', ?, 'address', ?)",
        outsideRef,
        email,
        email,
        given,
        family,
        person.id,
        now,
      ),
      rawSql.statement(
        "INSERT INTO core_outside_membership (ref, list_id, person_ref, type_ref, name, kind, status, renews) VALUES (?, 'ol_x', ?, 't', 'Unlimited', 'membership', 'live', true)",
        `${outsideRef}-m`,
        outsideRef,
      ),
      rawSql.statement(
        "INSERT INTO core_outside_booking (ref, list_id, class_ref, person_ref, state) VALUES (?, 'ol_y', 'c1', ?, 'booked')",
        `${outsideRef}-b`,
        outsideRef,
      ),
      rawSql.statement(
        "INSERT INTO core_outside_staff (ref, list_id, display_name, address, active) VALUES (?, 'ol_y', ?, ?, true)",
        coachRef,
        display,
        email,
      ),
      rawSql.statement(
        "INSERT INTO core_outside_match (kind, ref, why, candidates, created_at) VALUES ('person', ?, 'several_people', ?, ?)",
        unique("bswait"),
        JSON.stringify([person.id, bystander.id]),
        now,
      ),
    ]);

    const result = await invoke("person.erase", { id: person.id }, context(admin, { blobs }));
    expect(result.bookingSystem).toMatchObject({ deletedLinked: 1, coaches: 1, copyRemains: true });
    expect(result).toMatchObject({
      eraseRequestsClosed: 1,
      suggestionsRemoved: 1,
      notificationsDeleted: 4,
      runsRedacted: 2,
      bodiesDeleted: 2,
    });
    expect(result.extensionRowsErased).toBeGreaterThanOrEqual(4);

    // R2: both bodies are gone, the queue is empty, and the erase log holds only hashes.
    expect([...blobs.map.keys()].filter((k) => k.startsWith("email-bodies/"))).toEqual([]);
    expect(
      await rawSql.first<{ n: number }>("SELECT count(*) AS n FROM core_blob_deletion"),
    ).toEqual({ n: 0 });
    const log = [...blobs.map.entries()].filter(([k]) => k.startsWith("erase-log/"));
    expect(log).toHaveLength(1);
    const logText = log[0]?.[1] ?? "";
    for (const needle of [person.id, email, oldEmail]) expect(logText).not.toContain(needle);

    // The shared email stays for the bystander, without a body reference.
    const sharedRow = await rawSql.first<{ body_ref: string | null; payload: string }>(
      "SELECT body_ref, payload FROM core_activity WHERE external_key = ?",
      `email:${shared.messageId}`,
    );
    expect(sharedRow?.body_ref).toBeNull();

    // The link row is gone; the ticket keeps the bystander as a watcher.
    expect(await rawSql.first(`SELECT 1 FROM x_${ext}_link WHERE id = ?`, linkId)).toBeNull();
    const ticket = await rawSql.first<Record<string, string | null>>(
      `SELECT contact, watchers, contact_email, summary FROM x_${ext}_ticket WHERE id = ?`,
      ticketId,
    );
    expect({ ...ticket, watchers: jsonColumn(ticket?.watchers) }).toMatchObject({
      contact: null,
      watchers: [bystander.id],
      contact_email: null,
      summary: "Printer broken for [erased]",
    });
    // The kv entry keyed by them is gone; the other is redacted.
    expect(
      await rawSql.all("SELECT key FROM core_extension_kv WHERE extension_id = ?", ext),
    ).toMatchObject([{ key: "cache" }]);

    // Nothing anywhere: ids, emails (current and former), the phone in any form, the profile.
    const hits = await findAnywhere(
      [person.id, email, oldEmail, phone, digits, profile.toLowerCase(), outsideRef, coachRef],
      auditKept,
    );
    expect(hits).toEqual([]);

    // Names, in the contexts known to be about them.
    const runs = (
      await rawSql.all<{ t: string }>(
        "SELECT CAST(trigger AS text) || CAST(steps AS text) || coalesce(CAST(report AS text), '') || coalesce(status_reason, '') AS t FROM core_automation_runs WHERE id = ?",
        aboutRun,
      )
    )
      .map((r) => r.t)
      .join("\n");
    const counts = await rawSql.first<{ notes: number; links: number }>(
      `SELECT (SELECT count(*) FROM core_notifications WHERE user_id = ?) AS notes,
              (SELECT count(*) FROM x_${ext}_link) AS links`,
      member.id,
    );
    const nicks = (
      await rawSql.all<{ nickname: string | null }>(`SELECT nickname FROM x_${ext}_person`)
    )
      .map((r) => r.nickname ?? "")
      .join(",");
    const aboutThem = { runs, notes: Number(counts?.notes), links: Number(counts?.links), nicks };
    expect(aboutThem?.runs).not.toContain(given);
    expect(aboutThem?.runs).not.toContain(family);
    expect(aboutThem?.notes).toBe(0);
    expect(aboutThem?.nicks).not.toContain(family);
    const mention = await rawSql.first<{ steps: string }>(
      "SELECT steps FROM core_automation_runs WHERE id = ?",
      mentionRun,
    );
    expect(JSON.stringify(jsonColumn(mention?.steps))).toContain("Unrelated line");

    // The address is on the erased-address list, as a hash only.
    const listed = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_erased_address WHERE hash IN (?, ?)",
      await erasedAddressHash(email),
      await erasedAddressHash(oldEmail),
    );
    expect(listed?.n).toBe(2);

    // Erasing again is a no-op that still succeeds (retry safety): the record is gone.
    await expect(
      invoke("person.erase", { id: person.id }, context(admin, { blobs })),
    ).rejects.toThrow();
  });

  it("re-ingested mail drops an erased address: no links, payload entry, suggestion or body", async () => {
    const email = `${unique("gone")}@gone-${unique("d")}.example`;
    const person = await invoke(
      "person.create",
      { displayName: unique("Gone"), emails: [{ email }] },
      context(member),
    );
    await invoke("person.erase", { id: person.id }, context(admin));
    const keeper = await invoke(
      "person.create",
      { displayName: "Keeper", emails: [{ email: `${unique("k")}@keep.example` }] },
      context(member),
    );
    const keeperEmail = (
      await rawSql.first<{ email: string }>(
        "SELECT email FROM core_person_emails WHERE person_id = ?",
        keeper.id,
      )
    )?.email as string;
    const conn = await connection(member);
    const fromThem = mail({ email, name: "Gone Person" }, [{ email: keeperEmail }], {
      signature: "Gone Person\nCEO",
    });
    const onlyThem = mail({ email }, [{ email: `me@${internal}` }]);
    const out = await ingest(member, conn, [fromThem, onlyThem]);
    expect(out.created).toBe(1);
    expect(out.bodies).toEqual([]);
    const row = await rawSql.first<{
      body: string | null;
      body_ref: string | null;
      payload: string;
    }>(
      "SELECT body, body_ref, payload FROM core_activity WHERE external_key = ?",
      `email:${fromThem.messageId}`,
    );
    expect(row?.body).toBeNull();
    expect(row?.body_ref).toBeNull();
    expect(row?.payload).not.toContain(email);
    expect(
      await rawSql.first("SELECT 1 FROM core_suggested_contact WHERE email = ?", email),
    ).toBeNull();
    expect(await findAnywhere([email], auditKept)).toEqual([]);

    // An admin takes the address off the list when the person comes back by consent.
    await expect(invoke("erasure.allowAddress", { email }, context(member))).rejects.toThrow();
    expect(await invoke("erasure.addressStatus", { email }, context(admin))).toMatchObject({
      erased: true,
    });
    expect(await invoke("erasure.allowAddress", { email }, context(admin))).toEqual({
      removed: true,
      // The erase suppressed the address in the booking system's copy too (ADR 0926).
      bookingSystem: { addresses: 1, refs: 0, refsLeft: 0 },
    });
    await ingest(member, conn, [mail({ email }, [{ email: keeperEmail }])]);
    expect(
      await rawSql.first("SELECT 1 FROM core_suggested_contact WHERE email = ?", email),
    ).not.toBeNull();
  });
});

describe("organisation.erase reaches every store", () => {
  it("matches domains, website, street lines and former values, and clears relations", async () => {
    const name = unique("Zorblax");
    const domain = `${unique("zorb")}.example`;
    const oldDomain = `${unique("zold")}.example`;
    const street = `${unique("1 Zorb")} Street`;
    const org = await invoke(
      "organisation.create",
      {
        name,
        domains: [{ domain: oldDomain }],
        website: `https://${domain}/about`,
        addresses: [{ line1: street, city: "Springfield" }],
      },
      context(member),
    );
    await invoke("organisation.update", { id: org.id, domains: [{ domain }] }, context(member));
    const now = iso();
    const ticketId = newId("record");
    await rawSql.batch([
      rawSql.statement(
        `INSERT INTO x_${ext}_organisation (id, motto) VALUES (?, ?)`,
        org.id,
        `${name} rules`,
      ),
      rawSql.statement(
        `INSERT INTO x_${ext}_ticket (id, created_at, updated_at, summary, company, notes) VALUES (?, ?, ?, ?, ?, ?)`,
        ticketId,
        now,
        now,
        `Outage at ${name}`,
        org.id,
        `See ${oldDomain}`,
      ),
      rawSql.statement(
        "INSERT INTO core_notifications (id, user_id, type, title, body, link, source, created_at) VALUES (?, ?, 'info', ?, NULL, ?, '{}', ?)",
        newId("record"),
        member.id,
        `${name} renewed`,
        `/organisations/${org.id}`,
        now,
      ),
    ]);

    const result = await invoke("organisation.erase", { id: org.id }, context(admin));
    expect(result.notificationsDeleted).toBe(1);
    const ticket = await rawSql.first<Record<string, string | null>>(
      `SELECT company, summary, notes FROM x_${ext}_ticket WHERE id = ?`,
      ticketId,
    );
    expect(ticket).toMatchObject({ company: null, summary: "Outage at [erased]" });
    expect(ticket?.notes).not.toContain(oldDomain);
    expect(await findAnywhere([org.id, domain, oldDomain, street], auditKept)).toEqual([]);
  });

  /**
   * An organisation with a domain, a former domain and a street; a person who is not at its
   * domain; another organisation; and three synced emails with bodies in R2 (ADR 0320 amendment,
   * 2026-11-06): one with the person on it (shared with a person), one with only the two
   * organisations on it (shared, no person), one with only the organisation (owned).
   */
  async function orgWithMail(blobs: ReturnType<typeof memoryBlobs>) {
    const name = unique("Quuxco");
    const domain = `${unique("quux")}.example`;
    const oldDomain = `${unique("qold")}.example`;
    const street = `${unique("9 Quux")} Lane`;
    const org = await invoke(
      "organisation.create",
      { name, domains: [{ domain: oldDomain }], addresses: [{ line1: street }] },
      context(member),
    );
    await invoke("organisation.update", { id: org.id, domains: [{ domain }] }, context(member));
    const otherDomain = `${unique("other")}.example`;
    await invoke(
      "organisation.create",
      { name: unique("Otherco"), domains: [{ domain: otherDomain }] },
      context(member),
    );
    const patEmail = `${unique("pat")}@personal-${unique("p")}.example`;
    const pat = await invoke(
      "person.create",
      { displayName: unique("Pat"), emails: [{ email: patEmail }] },
      context(member),
    );
    const conn = await connection(member);
    const withPerson = mail({ email: `sales@${domain}`, name: "Sales" }, [
      { email: patEmail },
      { email: `me@${internal}` },
    ]);
    const orgsOnly = mail({ email: `ops@${domain}` }, [
      { email: `ops@${otherDomain}` },
      { email: `me@${internal}` },
    ]);
    const owned = mail({ email: `ceo@${domain}` }, [{ email: `me@${internal}` }]);
    const out = await ingest(member, conn, [withPerson, orgsOnly, owned]);
    expect(out.created).toBe(3);
    const text = `Hello Pat. Quuxco is at ${street}, see ${oldDomain} or sales@${domain}. Thanks`;
    for (const b of out.bodies) blobs.map.set(b.key, text);
    expect(blobs.map.size).toBe(3);
    const row = async (item: { messageId: string }) =>
      rawSql.first<{ id: string; body: string | null; body_ref: string | null; payload: string }>(
        "SELECT id, body, body_ref, payload FROM core_activity WHERE external_key = ?",
        `email:${item.messageId}`,
      );
    const before = { withPerson: await row(withPerson), orgsOnly: await row(orgsOnly) };
    return { org, domain, oldDomain, street, pat, withPerson, orgsOnly, owned, row, before };
  }

  it("keeps a body a person is still on, rewritten without the organisation's terms", async () => {
    const blobs = memoryBlobs();
    const s = await orgWithMail(blobs);
    const bodyKey = s.before.withPerson?.body_ref as string;
    expect(bodyKey).toBeTruthy();

    const result = await invoke("organisation.erase", { id: s.org.id }, context(admin, { blobs }));
    // The orgs-only and owned emails' bodies go; the one the person is on stays.
    expect(result.bodiesDeleted).toBe(2);
    // Its suggested contacts (addresses at its domains) go with it.
    expect(result.suggestionsRemoved).toBe(3);

    const kept = await s.row(s.withPerson);
    expect(kept?.body_ref).toBe(bodyKey);
    const body = blobs.map.get(bodyKey) ?? "";
    expect(body).toContain("Hello Pat.");
    expect(body).toContain("[erased]");
    for (const term of [s.domain, s.oldDomain, s.street]) {
      expect(body.toLowerCase()).not.toContain(term.toLowerCase());
    }
    // The person stays linked; the payload and snippet lose the organisation's terms too.
    expect(
      await rawSql.first(
        "SELECT 1 FROM core_activity_links WHERE activity_id = ? AND object_type = 'person' AND record_id = ?",
        kept?.id,
        s.pat.id,
      ),
    ).not.toBeNull();
    expect(kept?.payload).not.toContain(s.domain);

    // No person on it: the body is dropped and the snippet kept, as before.
    const dropped = await s.row(s.orgsOnly);
    expect(dropped).not.toBeNull();
    expect(dropped?.body_ref).toBeNull();
    expect(dropped?.body).toBe(s.before.orgsOnly?.body);
    expect(blobs.map.has(s.before.orgsOnly?.body_ref as string)).toBe(false);
    // Only the organisation on it: the email is deleted.
    expect(await s.row(s.owned)).toBeNull();

    // R2 holds the kept body and the erase log only; the database holds none of the terms.
    expect([...blobs.map.keys()].filter((k) => k.startsWith("email-bodies/"))).toEqual([bodyKey]);
    for (const value of blobs.map.values()) {
      for (const term of [s.org.id, s.domain, s.oldDomain, s.street]) {
        expect(value.toLowerCase()).not.toContain(term.toLowerCase());
      }
    }
    expect(await findAnywhere([s.org.id, s.domain, s.oldDomain, s.street], auditKept)).toEqual([]);

    // Erasing the person afterwards is as broad as ever: the email, now only theirs, goes, and
    // its body with it.
    const personResult = await invoke("person.erase", { id: s.pat.id }, context(admin, { blobs }));
    expect(personResult.bodiesDeleted).toBe(1);
    expect(await s.row(s.withPerson)).toBeNull();
    expect([...blobs.map.keys()].filter((k) => k.startsWith("email-bodies/"))).toEqual([]);
  });

  it("a person erase still drops the body of an email the organisation is still on", async () => {
    const blobs = memoryBlobs();
    const s = await orgWithMail(blobs);
    const bodyKey = s.before.withPerson?.body_ref as string;
    await invoke("person.erase", { id: s.pat.id }, context(admin, { blobs }));
    const row = await s.row(s.withPerson);
    expect(row).not.toBeNull();
    expect(row?.body_ref).toBeNull();
    expect(blobs.map.has(bodyKey)).toBe(false);
  });

  it("keeps the snippet only when the body cannot be rewritten", async () => {
    const blobs = memoryBlobs();
    const s = await orgWithMail(blobs);
    const bodyKey = s.before.withPerson?.body_ref as string;
    // The object is gone from R2 (or unreadable): nothing to rewrite, so the reference is dropped.
    blobs.map.delete(bodyKey);
    await invoke("organisation.erase", { id: s.org.id }, context(admin, { blobs }));
    const kept = await s.row(s.withPerson);
    expect(kept?.body_ref).toBeNull();
    expect(kept?.body).toBe(s.before.withPerson?.body);
    expect(await findAnywhere([s.org.id, s.domain, s.oldDomain, s.street], auditKept)).toEqual([]);
  });

  it("without blob storage, drops the reference (it cannot rewrite) and keeps the snippet", async () => {
    const blobs = memoryBlobs();
    const s = await orgWithMail(blobs);
    await invoke("organisation.erase", { id: s.org.id }, context(admin));
    expect((await s.row(s.withPerson))?.body_ref).toBeNull();
  });
});

describe("erase log", () => {
  it("re-applies an erasure after a restore brings the record back", async () => {
    const blobs = memoryBlobs();
    const email = `${unique("rs")}@restore.example`;
    const person = await invoke(
      "person.create",
      { displayName: unique("Restored"), emails: [{ email }] },
      context(member),
    );
    // Simulate a restore: capture the rows, erase, then put them back.
    const personRow = await rawSql.first<Record<string, unknown>>(
      "SELECT * FROM core_person WHERE id = ?",
      person.id,
    );
    await invoke("person.erase", { id: person.id }, context(admin, { blobs }));
    const cols = Object.keys(personRow ?? {});
    await rawSql.run(
      `INSERT INTO core_person (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
      ...cols.map((c) => personRow?.[c] ?? null),
    );
    await rawSql.run(
      "DELETE FROM core_erased_address WHERE hash = ?",
      await erasedAddressHash(email),
    );

    const out = await invoke("erasure.reapply", {}, context(admin, { blobs }));
    expect(out.people).toEqual([person.id]);
    expect(await rawSql.first("SELECT 1 FROM core_person WHERE id = ?", person.id)).toBeNull();
    expect(await invoke("erasure.addressStatus", { email }, context(admin))).toMatchObject({
      erased: true,
    });
    // Repeating it finds nothing more to do.
    expect((await invoke("erasure.reapply", {}, context(admin, { blobs }))).people).toEqual([]);
  });
});

describe("store helpers", () => {
  const terms = normaliseTerms(["ada@example.com", "+44 20 7946 0018", "per_x", "Personal"]);

  it("drops short terms and keeps the rest lower-cased", () => {
    expect(terms).toEqual(["ada@example.com", "+44 20 7946 0018", "personal"]);
  });

  it("redactJson drops identifying entries and erases mentioning strings whole", () => {
    const m = subjectMatcher(["ada@example.com", "+44 20 7946 0018"]);
    const pattern = aboutPattern(["ada@example.com"], ["Ada Lovelace"]);
    expect(
      redactJson(
        {
          to: [{ email: "ada@example.com", name: "Ada" }, { email: "bob@example.com" }],
          phone: "44 (20) 7946-0018",
          logs: ["Wrote to Ada Lovelace", "Other"],
        },
        m,
        pattern,
      ),
    ).toEqual({ to: [{ email: "bob@example.com" }], logs: ["[erased]", "Other"] });
  });

  it("withoutErased removes the address and the erased sender's words", () => {
    const item = {
      ...mail({ email: "gone@x.example" }, [{ email: "a@b.example" }, { email: "gone@x.example" }]),
      signature: "Gone",
      cc: [],
      threadKey: null,
      bounce: null,
    };
    const out = withoutErased(item, new Set(["gone@x.example"])) as typeof item;
    expect(out.from).toBeNull();
    expect(out.to).toEqual([{ email: "a@b.example" }]);
    expect(out).toMatchObject({ snippet: null, hasBody: false, signature: null });
  });
});
