// Stage 29 step 3 (ADR 0726): the Forms pack's own manifest (packs/forms) on the host's door, with
// real Postgres. A form is found by its address; a ticked "keep me updated" line is marked on the
// submission by the host, and only by it; the deployment's hourly cap is the pack's setting, a
// person's to change; a submission is titled after its form. Cloudflare's Turnstile is a stand-in
// fetch. apps/runner/test/forms.test.ts runs the pack's tools in the sandbox.
import { flag } from "@composable-os/db";
import { checkQuestions, type Questions, toManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import forms from "../../../packs/forms/index.ts";
import {
  type ActingUser,
  type CustomerPrincipal,
  intakeRuntime,
  invoke,
  type OutsideInvocationContext,
  type PublicPrincipal,
} from "../src/index.ts";
import { call, outside } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { reconcile } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";

const FORM = "forms.form";
const SUBMISSION = "forms.submission";
const PUBLIC: PublicPrincipal = { kind: "public" };
const SECRET = "test-turnstile-secret";
const pack = toManifest(forms);

let admin: ActingUser;
let member: CustomerPrincipal;

const questions = (): Questions => ({
  items: [
    { kind: "text", key: "name", label: "Name", map: { to: "person", field: "name" } },
    {
      kind: "email",
      key: "email",
      label: "Email",
      required: true,
      map: { to: "person", field: "email" },
    },
    { kind: "rating", key: "keen", label: "How keen?", scale: "stars" },
    { kind: "consent", key: "news", words: "Keep me updated by email", purpose: "marketing" },
  ],
});

const turnstile = intakeRuntime(SECRET, async (_url, init) => {
  const body = init?.body as FormData;
  return Response.json({ success: body.get("secret") === SECRET && body.get("response") === "ok" });
});

let clockMs = Date.now() + 60_000;
const later = (ms: number) => {
  clockMs += ms;
  return new Date(clockMs);
};

const asCaller = (
  principal: CustomerPrincipal | PublicPrincipal,
  at: Date,
): OutsideInvocationContext =>
  outside(principal, {
    tool: { extension: "forms", tool: "submit" },
    intake: turnstile,
    clock: () => at,
  });

async function makeForm(values: Record<string, unknown> = {}) {
  const form = await invoke(
    "record.create",
    {
      object: FORM,
      values: { title: unique("Ask about a trial"), questions: questions(), ...values },
    },
    context(admin),
  );
  await invoke(
    "record.update",
    { object: FORM, id: form.id, values: { status: "open" } },
    context(admin),
  );
  await invoke("record.publish", { object: FORM, id: form.id }, context(admin));
  const row = await rawSql.first<{ slug: string }>(
    "SELECT slug FROM x_forms_form WHERE id = ?",
    form.id,
  );
  return { id: form.id as string, slug: row?.slug as string };
}

/** Opens the form by its address as `principal`, then sends `answers` five seconds later. */
async function send(
  principal: CustomerPrincipal | PublicPrincipal,
  slug: string,
  answers: Record<string, unknown>,
) {
  const opened = await call("intake.open", { object: FORM, slug }, asCaller(principal, later(1)));
  if (!opened.ok) return opened;
  const { id, version, shown } = opened.value as { id: string; version: number; shown: string };
  return call(
    "intake.submit",
    {
      object: FORM,
      id,
      version,
      answers,
      via: "site",
      ...(principal.kind === "public" ? { turnstileToken: "ok", shown } : {}),
    },
    asCaller(principal, later(5000)),
  );
}

async function submissionsOf(form: string) {
  const results = await rawSql.all<Record<string, unknown>>(
    "SELECT * FROM x_forms_submission WHERE form = ? ORDER BY created_at",
    form,
  );
  return results;
}

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(pack);
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES ('forms', 'shipped', 'active', ?, 'c1', ?, ?, ?, ?)",
    pack.version,
    JSON.stringify(pack),
    admin.id,
    now,
    now,
  );
  const person = await invoke(
    "person.create",
    { givenName: "Mel", emails: [{ email: `${unique("member")}@example.com` }] },
    context(admin),
  );
  member = { kind: "customer", customerId: `cus_${unique("m")}`, personId: person.id };
});

describe("a form found by its address", () => {
  it("is opened by slug, and not found once closed, or for customers only, by the public", async () => {
    const { id, slug } = await makeForm();
    const opened = await call("intake.open", { object: FORM, slug }, asCaller(PUBLIC, later(1)));
    expect(opened).toMatchObject({ ok: true, value: { id, version: 1, turnstile: true } });

    const members = await makeForm({ answeredBy: "customers" });
    const refused = await call(
      "intake.open",
      { object: FORM, slug: members.slug },
      asCaller(PUBLIC, later(1)),
    );
    const unknown = await call(
      "intake.open",
      { object: FORM, slug: "no-such-form" },
      asCaller(PUBLIC, later(1)),
    );
    expect(refused).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(unknown).toMatchObject({ ok: false, error: { code: "not_found" } });
    // The same words whatever the reason, the address aside.
    const words = (o: typeof refused) => (o.ok ? null : String(o.error.message));
    expect(words(refused)?.replace(members.slug, "")).toBe(
      words(unknown)?.replace("no-such-form", ""),
    );
    expect(
      await call("intake.open", { object: FORM, slug: members.slug }, asCaller(member, later(1))),
    ).toMatchObject({ ok: true });

    await invoke(
      "record.update",
      { object: FORM, id, values: { status: "closed" } },
      context(admin),
    );
    expect(
      await call("intake.open", { object: FORM, slug }, asCaller(PUBLIC, later(1))),
    ).toMatchObject({ ok: false, error: { code: "not_found" } });
  });

  it("is still found by its old address after a person changes it (a printed QR code)", async () => {
    const { id, slug } = await makeForm();
    await invoke(
      "record.update",
      { object: FORM, id, values: { slug: `${slug}-new` } },
      context(admin),
    );
    await invoke("record.publish", { object: FORM, id }, context(admin));
    for (const address of [slug, `${slug}-new`]) {
      expect(
        await call("intake.open", { object: FORM, slug: address }, asCaller(PUBLIC, later(1))),
        address,
      ).toMatchObject({ ok: true, value: { id } });
    }
    // An old address of a form that no longer takes answers is not found, as its address now is.
    await invoke(
      "record.update",
      { object: FORM, id, values: { status: "closed" } },
      context(admin),
    );
    const closed = await call("intake.open", { object: FORM, slug }, asCaller(PUBLIC, later(1)));
    expect(closed).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(JSON.stringify(closed)).not.toContain(id);
  });

  it("is given by id or slug, not both", async () => {
    const { id, slug } = await makeForm();
    const both = await call("intake.open", { object: FORM, id, slug }, asCaller(PUBLIC, later(1)));
    expect(both).toMatchObject({ ok: false, error: { code: "invalid_input" } });
  });
});

describe("a form's own picture (#1496)", () => {
  let width = 80;
  const upload = async () => {
    width += 1;
    const bytes = new Uint8Array(33);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
    new DataView(bytes.buffer).setUint32(16, width);
    new DataView(bytes.buffer).setUint32(20, 60);
    const media = { put: async () => {}, get: async () => null, delete: async () => {} };
    const ctx = context(admin, { media, upload: { bytes } } as never);
    return (await invoke("media.upload", { name: "rack.png", alt: "The rack" }, ctx)).id;
  };
  const serve = (id: string, who: CustomerPrincipal | PublicPrincipal) =>
    call("media.serve", { id }, outside(who, { clock: () => later(1) }));
  const change = async (id: string, values: Record<string, unknown>) => {
    await invoke("record.update", { object: FORM, id, values }, context(admin));
  };

  it("is served to whoever may answer the form now, and to nobody once it is closed", async () => {
    const id = await upload();
    const form = await makeForm();
    expect(await serve(id, PUBLIC)).toMatchObject({ ok: false, error: { code: "not_found" } });
    // On a draft only: nobody's yet.
    await change(form.id, { picture: { media: id, alt: "The rack" } });
    expect(await serve(id, PUBLIC)).toMatchObject({ ok: false, error: { code: "not_found" } });
    await invoke("record.publish", { object: FORM, id: form.id }, context(admin));
    expect(await serve(id, PUBLIC)).toMatchObject({ ok: true, value: { public: true } });
    await change(form.id, { status: "closed" });
    expect(await serve(id, PUBLIC)).toMatchObject({ ok: false, error: { code: "not_found" } });
  });

  it("of a form for signed-in customers is theirs, never the public's", async () => {
    const id = await upload();
    await makeForm({ answeredBy: "customers", picture: { media: id, alt: "" } });
    expect(await serve(id, PUBLIC)).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(await serve(id, member)).toMatchObject({ ok: true, value: { public: false } });
  });

  it("of a form answered by personal link or by staff is nobody's outside", async () => {
    for (const answeredBy of ["links", "staff"]) {
      const id = await upload();
      await makeForm({ answeredBy, picture: { media: id, alt: "" } });
      for (const who of [PUBLIC, member]) {
        expect(await serve(id, who), answeredBy).toMatchObject({
          ok: false,
          error: { code: "not_found" },
        });
      }
    }
  });
});

describe("offers asked as yes or no (#1496)", () => {
  it("left unanswered, nothing is sent: it is never kept as a no or a yes", async () => {
    const items = [
      ...questions().items,
      { kind: "yesNo", key: "offers", label: "Offers by text?", required: true, offers: true },
    ];
    const { slug } = await makeForm({ questions: { items } });
    const email = `${unique("visitor")}@example.com`;
    const sent = await send(PUBLIC, slug, { email });
    expect(sent).toMatchObject({ ok: false, error: { code: "invalid_input" } });
    expect(JSON.stringify(sent)).toContain("offers");
  });
});

describe("a submission to the Forms pack's form", () => {
  it("is titled after its form, keeps the rating and marks a ticked 'keep me updated'", async () => {
    const form = await makeForm({ title: unique("Trial") });
    const email = `${unique("visitor")}@example.com`;
    expect(
      await send(PUBLIC, form.slug, { name: "Vi Visitor", email, keen: 4, news: true }),
    ).toEqual({ ok: true, value: { received: true } });
    expect(await send(member, form.slug, { email: "m@example.com", news: false })).toMatchObject({
      ok: true,
    });
    const [ticked, unticked] = await submissionsOf(form.id);
    const title = await rawSql.first<{ title: string }>(
      "SELECT title FROM x_forms_form WHERE id = ?",
      form.id,
    );
    expect(ticked).toMatchObject({
      title: title?.title,
      status: "new",
      certainty: "address",
      via: "site",
      rating: 4,
      version: 1,
    });
    expect(flag(ticked?.marketing)).toBe(true);
    expect(unticked).toMatchObject({ certainty: "account" });
    expect(flag(unticked?.marketing)).toBe(false);

    // Nobody but the host marks it, staff included.
    const staffWrite = invoke(
      "record.update",
      { object: SUBMISSION, id: String(unticked?.id), values: { marketing: true } },
      context(admin),
    );
    await expect(staffWrite).rejects.toMatchObject({ details: { rule: "intake_host_only" } });
  });

  it("is turned away over the pack's hourly cap, a setting a person approves", async () => {
    expect(pack.settings.hourlyCap).toMatchObject({ default: 200, personApproves: true });
    const form = await makeForm();
    const count = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM x_forms_submission WHERE deleted_at IS NULL AND created_at > ?",
      new Date(clockMs - 3_600_000).toISOString(),
    );
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_extension_settings (extension_id, value, updated_at) VALUES ('forms', ?, ?) ON CONFLICT (extension_id) DO UPDATE SET value = excluded.value",
      JSON.stringify({ hourlyCap: Number(count?.n ?? 0) + 1 }),
      now,
    );
    const first = await send(PUBLIC, form.slug, { email: `${unique("a")}@example.com` });
    const second = await send(PUBLIC, form.slug, { email: `${unique("b")}@example.com` });
    expect(first).toEqual({ ok: true, value: { received: true } });
    expect(second).toMatchObject({
      ok: false,
      error: { code: "rate_limited", details: { rule: "intake_cap" } },
    });
    await rawSql.run("DELETE FROM core_extension_settings WHERE extension_id = 'forms'");
    expect(await send(PUBLIC, form.slug, { email: `${unique("c")}@example.com` })).toEqual({
      ok: true,
      value: { received: true },
    });
  });
});

describe("a question marked a fact (stage 82, ADR 1020)", () => {
  const facts = (): Questions => ({
    items: [
      ...questions().items,
      {
        kind: "choice",
        key: "experience",
        label: "Experience",
        options: ["New to it", "Some", "Lots"],
        fact: true,
      },
      {
        kind: "choice",
        key: "heard",
        label: "How did you hear of us?",
        options: ["Friend", "Web"],
      },
    ],
  });
  const kept = async (personId: string) =>
    await rawSql.all<Record<string, string>>(
      "SELECT question_key, value, form_object, form_id FROM core_person_answer WHERE person_id = ?",
      personId,
    );

  it("is a choice of one, on a form that keeps a Person", () => {
    const of = (item: Record<string, unknown>, anonymous = false) =>
      checkQuestions(
        { items: [{ kind: "choice", key: "a", label: "A", options: ["x", "y"], ...item }] },
        { anonymous },
      );
    expect(of({ fact: true }).ok).toBe(true);
    expect(of({ fact: true, multiple: true })).toMatchObject({
      ok: false,
      issues: [{ path: ["items", 0, "fact"] }],
    });
    expect(of({ fact: true }, true)).toMatchObject({
      ok: false,
      issues: [{ path: ["items", 0, "fact"] }],
    });
  });

  it("keeps the Person's latest answer on submit; an unconfirmed address only fills a missing one", async () => {
    const form = await makeForm({ questions: facts() });
    const email = `${unique("fact")}@example.com`;
    const sam = await invoke(
      "person.create",
      { givenName: "Sam", emails: [{ email }] },
      context(admin),
    );
    const samAccount: CustomerPrincipal = {
      kind: "customer",
      customerId: `cus_${unique("s")}`,
      personId: sam.id,
    };
    expect(
      await send(samAccount, form.slug, { email, experience: "New to it", heard: "Web" }),
    ).toEqual({ ok: true, value: { received: true } });
    // Only the fact is kept, in the submission's batch.
    expect(await kept(sam.id)).toEqual([
      { question_key: "experience", value: "New to it", form_object: FORM, form_id: form.id },
    ]);
    // Signed in, a later answer replaces it.
    await send(samAccount, form.slug, { email, experience: "Some" });
    expect((await kept(sam.id)).map((a) => a.value)).toEqual(["Some"]);
    // Someone typing Sam's address on the public form changes nothing Sam said.
    await send(PUBLIC, form.slug, { email, experience: "Lots" });
    expect((await kept(sam.id)).map((a) => a.value)).toEqual(["Some"]);
    // A new address makes a Person, whose answer is kept.
    const fresh = `${unique("new")}@example.com`;
    await send(PUBLIC, form.slug, { email: fresh, experience: "Lots" });
    const made = await rawSql.first<{ person_id: string }>(
      "SELECT person_id FROM core_person_emails WHERE email = ?",
      fresh,
    );
    expect((await kept(made?.person_id as string)).map((a) => a.value)).toEqual(["Lots"]);
  });
});
