// Stage 29 step 2 (ADRs 0720 to 0722 and 0725): the public-write door. A pack's tool sends answers
// to one of its published forms through `intake.submit`; the host checks the form, the spam check,
// the caps and the answers, and keeps one submission with the submitter's Person, as its own
// change, in one batch. Real Postgres, real bindings; Cloudflare's Turnstile is a stand-in fetch.
import { catalogue, jsonColumn, tableColumns } from "@composable-os/db";
import {
  ANSWERS_SCHEMA,
  QUESTIONS_MAX_BYTES,
  QUESTIONS_SCHEMA,
  type Questions,
  validateManifest,
} from "@composable-os/sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  checkManifest,
  ensureLink,
  intakeRuntime,
  invoke,
  linkToken,
  listObjects,
  type OutsideInvocationContext,
  type PublicPrincipal,
  setExtensionObjects,
} from "../src/index.ts";
import { marketingAnswer } from "../src/intake/offers.ts";
import { erasedAddressHash } from "../src/records/erase-subject.ts";
import { call, outside } from "./customer-fixtures.ts";
import { meterDatabase, rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";

const EXT = extId("frm");
const FORM = `${EXT}.form`;
const SUBMISSION = `${EXT}.submission`;
const ENQUIRY = `${EXT}.enquiry`;
const PUBLIC: PublicPrincipal = { kind: "public" };
const SECRET = "test-turnstile-secret";

let admin: ActingUser;
let member: CustomerPrincipal;
let memberEmail: string;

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
    { kind: "phone", key: "phone", label: "Phone", map: { to: "person", field: "phone" } },
    { kind: "text", key: "message", label: "Message", long: true },
    { kind: "rating", key: "keen", label: "How keen?", scale: "stars" },
    { kind: "consent", key: "news", words: "Keep me updated by email", purpose: "marketing" },
  ],
});

const survey = (): Questions => ({
  items: [
    { kind: "rating", key: "score", label: "How was it?", scale: "ten", required: true },
    { kind: "text", key: "why", label: "Why?", long: true },
  ],
});

const formObject = {
  label: "Form",
  plural: "Forms",
  titleField: "title",
  fields: {
    title: { type: "text", label: "Title", required: true },
    questions: {
      type: "document",
      label: "Questions",
      schema: QUESTIONS_SCHEMA as unknown as Record<string, unknown>,
      maxBytes: QUESTIONS_MAX_BYTES,
    },
    thanks: { type: "text", label: "Thank-you words" },
    status: {
      type: "select",
      label: "Status",
      options: [
        { value: "draft", label: "Draft" },
        { value: "open", label: "Open" },
        { value: "closed", label: "Closed" },
      ],
    },
    answeredBy: {
      type: "select",
      label: "Who may answer",
      options: [
        { value: "public", label: "Anyone" },
        { value: "customers", label: "Signed-in customers" },
        { value: "links", label: "By personal link" },
        { value: "staff", label: "Staff" },
      ],
    },
    anonymous: { type: "boolean", label: "Anonymous" },
    destination: { type: "text", label: "Also make" },
    opensAt: { type: "datetime", label: "Open from" },
    closesAt: { type: "datetime", label: "Open until" },
    dailyCap: { type: "number", label: "Per day at most" },
    notify: { type: "user", label: "Who is told" },
  },
  states: {
    field: "status",
    initial: "draft",
    moves: [
      { from: "draft", to: "open", by: ["staff"] },
      { from: "open", to: "closed", by: ["staff"] },
      { from: "closed", to: "open", by: ["staff"] },
    ],
  },
  publishable: {
    content: ["title", "questions", "thanks", "answeredBy", "anonymous", "destination"],
  },
  intake: {
    role: "form",
    questions: "questions",
    answeredBy: "answeredBy",
    openIn: ["open"],
    anonymous: "anonymous",
    destination: "destination",
    opensAt: "opensAt",
    closesAt: "closesAt",
    dailyCap: "dailyCap",
    notify: "notify",
  },
};

const submissionObject = {
  label: "Submission",
  plural: "Submissions",
  titleField: "note",
  fields: {
    note: { type: "text", label: "Note" },
    form: { type: "relation", label: "Form", to: FORM },
    version: { type: "number", label: "Version" },
    answers: {
      type: "document",
      label: "Answers",
      schema: ANSWERS_SCHEMA as unknown as Record<string, unknown>,
      maxBytes: 20_480,
    },
    person: { type: "relation", label: "Person", to: "person" },
    certainty: {
      type: "select",
      label: "Certainty",
      options: ["account", "link", "staff", "address"].map((value) => ({ value, label: value })),
    },
    via: {
      type: "select",
      label: "Via",
      options: ["site", "app", "page", "link", "staff"].map((value) => ({ value, label: value })),
    },
    rating: { type: "number", label: "Rating" },
    status: {
      type: "select",
      label: "Status",
      options: ["new", "inHand", "done", "spam"].map((value) => ({ value, label: value })),
    },
  },
  states: {
    field: "status",
    initial: "new",
    moves: [
      { from: "new", to: "spam", by: ["staff", "host"] },
      { from: "new", to: "inHand", by: ["staff"] },
      { from: "inHand", to: "done", by: ["staff"] },
    ],
  },
  intake: {
    role: "submission",
    form: "form",
    version: "version",
    answers: "answers",
    person: "person",
    certainty: "certainty",
    spam: "spam",
    via: "via",
    rating: "rating",
  },
};

const enquiryObject = {
  label: "Enquiry",
  plural: "Enquiries",
  titleField: "subject",
  owner: "owner",
  fields: {
    subject: { type: "text", label: "Subject" },
    person: { type: "relation", label: "Person", to: "person" },
    source: {
      type: "select",
      label: "Source",
      options: [
        { value: "website", label: "Website" },
        { value: "phone", label: "Phone" },
      ],
    },
    owner: { type: "user", label: "Owner" },
  },
  intake: {
    role: "destination",
    person: "person",
    fields: ["subject"],
    source: "source",
    history: "Enquiry from the website",
  },
};

/** Another destination: its intake lists summary, not subject (finding 3 of the review). */
const jobObject = {
  label: "Job",
  plural: "Jobs",
  titleField: "summary",
  fields: {
    summary: { type: "text", label: "Summary" },
    subject: { type: "text", label: "Internal subject" },
    person: { type: "relation", label: "Person", to: "person" },
  },
  intake: { role: "destination", person: "person", fields: ["summary"] },
};
const JOB = `${EXT}.job`;

const m = () =>
  manifest(EXT, {
    objects: {
      form: formObject,
      submission: submissionObject,
      enquiry: enquiryObject,
      job: jobObject,
    } as never,
  });

/** Cloudflare's answer, stood in: "good" passes, "down" cannot be checked, anything else fails. */
const turnstile = intakeRuntime(SECRET, async (_url, init) => {
  const body = init?.body as FormData;
  if (body.get("secret") !== SECRET) return Response.json({ success: false });
  const token = body.get("response");
  if (token === "down") return new Response("unavailable", { status: 503 });
  return Response.json({ success: token === "good" });
});

let clockMs = Date.now() + 60_000;
const later = (ms: number) => {
  clockMs += ms;
  return new Date(clockMs);
};

function asCaller(
  principal: CustomerPrincipal | PublicPrincipal,
  at: Date,
  overrides: Partial<OutsideInvocationContext> = {},
): OutsideInvocationContext {
  return outside(principal, {
    tool: { extension: EXT, tool: "submit" },
    intake: turnstile,
    clock: () => at,
    ...overrides,
  });
}

/** Staff through the pack's own tool: the run acts as the extension's account. */
let extAccount: ActingUser;
const asStaffTool = () =>
  context(extAccount, {
    actor: "extension",
    extension: {
      id: EXT,
      permissions: { operations: ["intake.open", "intake.submit"], objects: {} } as never,
      tool: { name: "enter", humanOnly: false, permission: null },
    },
  });

async function makeForm(
  values: Record<string, unknown> = {},
  options: { publish?: boolean; open?: boolean } = {},
): Promise<string> {
  const form = await invoke(
    "record.create",
    {
      object: FORM,
      values: { title: unique("Enquiry"), questions: questions(), answeredBy: "public", ...values },
    },
    context(admin),
  );
  if (options.open !== false) {
    await invoke(
      "record.update",
      { object: FORM, id: form.id, values: { status: "open" } },
      context(admin),
    );
  }
  if (options.publish !== false) {
    await invoke("record.publish", { object: FORM, id: form.id }, context(admin));
  }
  return form.id;
}

/** Opens the form as `principal`, then sends `answers` five seconds later. */
async function send(
  principal: CustomerPrincipal | PublicPrincipal,
  form: string,
  answers: Record<string, unknown>,
  extra: Record<string, unknown> = {},
) {
  const opened = await call(
    "intake.open",
    { object: FORM, id: form },
    asCaller(principal, later(1000)),
  );
  const shown = opened.ok ? (opened.value as { shown: string | null }).shown : null;
  return call(
    "intake.submit",
    {
      object: FORM,
      id: form,
      answers,
      ...(principal.kind === "public" ? { turnstileToken: "good" } : {}),
      ...(shown ? { shown } : {}),
      ...extra,
    },
    asCaller(principal, later(5000)),
  );
}

async function submissionsOf(form: string) {
  const results = await rawSql.all<Record<string, unknown>>(
    `SELECT * FROM x_${EXT}_submission WHERE form = ? ORDER BY created_at`,
    form,
  );
  return results;
}

async function personByEmail(email: string) {
  return rawSql.first<Record<string, unknown>>(
    "SELECT p.* FROM core_person p JOIN core_person_emails e ON e.person_id = p.id WHERE e.email = ? AND p.deleted_at IS NULL",
    email.toLowerCase(),
  );
}

async function phonesOf(personId: string) {
  const results = await rawSql.all<{ number: string }>(
    "SELECT number FROM core_person_phones WHERE person_id = ?",
    personId,
  );
  return results.map((r) => r.number);
}

async function adminNotices(key: string): Promise<number> {
  const row = await rawSql.first<{ n: number }>(
    "SELECT count(*) AS n FROM core_notifications WHERE user_id = ? AND dedupe_key LIKE ?",
    admin.id,
    `${key}%`,
  );
  return Number(row?.n ?? 0);
}

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(m());
  // The pack as a shipped one, with its tool open to the public and customers.
  const shipped = {
    ...m(),
    tools: {
      submit: {
        description: "Send answers to a form",
        risk: "write",
        audiences: ["customer", "public"],
      },
    },
    permissions: { operations: ["intake.open", "intake.submit"], objects: {}, modules: [] },
  };
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    EXT,
    JSON.stringify(shipped),
    admin.id,
    now,
    now,
  );
  extAccount = await createUser("member");
  await rawSql.run("UPDATE core_user SET kind = 'extension' WHERE id = ?", extAccount.id);
  memberEmail = `${unique("member")}@example.com`;
  const person = await invoke(
    "person.create",
    {
      givenName: "Mel",
      familyName: "Member",
      emails: [{ email: memberEmail }],
      phones: [{ number: "+61 400 111 222" }],
    },
    context(admin),
  );
  member = { kind: "customer", customerId: `cus_${unique("m")}`, personId: person.id };
});

describe("the intake declaration", () => {
  it("is accepted on a form, a submission and a destination", () => {
    expect(validateManifest(m()).issues).toEqual([]);
  });

  it("refuses a submission readable outside the org and a form with the wrong schema", () => {
    const bad = manifest(EXT, {
      objects: {
        form: {
          ...formObject,
          fields: { ...formObject.fields, questions: { type: "longText", label: "Questions" } },
        },
        submission: {
          ...submissionObject,
          customer: { field: "person", read: ["note"], write: [] },
        },
        enquiry: enquiryObject,
      } as never,
    });
    const messages = validateManifest(bad).issues.map((i) => `${i.path}: ${i.message}`);
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringContaining("objects.form.intake.questions"),
        expect.stringContaining("A submission is read by staff only"),
      ]),
    );
  });

  it("is a reviewed change: a runtime extension cannot declare it", async () => {
    const result = await checkManifest(db.query, EXT, m(), new Date().toISOString(), {
      source: "runtime",
    });
    expect(result.issues.map((i) => i.path)).toEqual(
      expect.arrayContaining([
        "objects.form.intake",
        "objects.submission.intake",
        "objects.enquiry.intake",
        "objects.job.intake",
      ]),
    );
  });
});

describe("a form's questions are checked on every write", () => {
  it("refuses a question mapped to the Person on an anonymous form", async () => {
    const error = await invoke(
      "record.create",
      { object: FORM, values: { title: "Survey", questions: questions(), anonymous: true } },
      context(admin),
    ).catch((e) => e);
    expect(error).toMatchObject({ code: "invalid_input", details: { rule: "questions" } });
    expect(error.message).toContain("items.0.map");
  });

  it("refuses a destination that is not installed, and one on an anonymous form", async () => {
    const missing = await invoke(
      "record.create",
      { object: FORM, values: { title: "X", questions: survey(), destination: "nope.thing" } },
      context(admin),
    ).catch((e) => e);
    expect(missing).toMatchObject({ details: { rule: "intake_destination" } });
    const anonymous = await invoke(
      "record.create",
      {
        object: FORM,
        values: { title: "X", questions: survey(), destination: ENQUIRY, anonymous: true },
      },
      context(admin),
    ).catch((e) => e);
    expect(anonymous).toMatchObject({ details: { rule: "intake_destination" } });
  });

  it("refuses a map to a field the destination does not list", async () => {
    const mapped = questions();
    mapped.items.push({
      kind: "text",
      key: "about",
      label: "About",
      map: { to: "destination", field: "owner" },
    });
    const error = await invoke(
      "record.create",
      { object: FORM, values: { title: "X", questions: mapped, destination: ENQUIRY } },
      context(admin),
    ).catch((e) => e);
    expect(error.message).toContain('does not list "owner"');
  });
});

describe("only the door creates a record for the public (criterion 1)", () => {
  it("refuses record.create and my.create from the public, directly and from a tool", async () => {
    const form = await makeForm();
    const values = { form, answers: { answers: [] } };
    for (const name of ["record.create", "my.create"]) {
      const direct = await call(name, { object: SUBMISSION, values }, outside(PUBLIC));
      expect(direct.ok).toBe(false);
      const fromTool = await call(
        name,
        { object: SUBMISSION, values },
        asCaller(PUBLIC, later(10)),
      );
      expect(fromTool.ok).toBe(false);
    }
    expect(await submissionsOf(form)).toHaveLength(0);
  });

  it("refuses intake.submit called directly, not from a tool", async () => {
    const form = await makeForm();
    const direct = await call(
      "intake.submit",
      { object: FORM, id: form, answers: { email: "a@example.com" } },
      outside(PUBLIC, { intake: turnstile }),
    );
    expect(direct).toMatchObject({ ok: false, error: { code: "unknown_operation" } });
    const staff = await invoke(
      "intake.submit",
      { object: FORM, id: form, answers: { email: "a@example.com" } },
      context(admin),
    ).catch((e) => e);
    expect(staff).toMatchObject({ code: "unknown_operation" });
  });
});

describe("a visitor's enquiry (criterion 2)", () => {
  it("makes one submission and one new Person in one batch, and staff are told", async () => {
    const form = await makeForm({ notify: admin.id });
    const email = `${unique("Visitor")}@Example.com`;
    const before = await adminNotices("");
    const sent = await send(PUBLIC, form, {
      name: "Vi Visitor",
      email,
      phone: "+61 400 999 000",
      message: "Do you run classes for kids? See www.example.com",
      keen: 4,
      news: true,
    });
    expect(sent).toEqual({ ok: true, value: { received: true } });
    const rows = await submissionsOf(form);
    expect(rows).toHaveLength(1);
    const person = await personByEmail(email);
    expect(person).toMatchObject({ display_name: "Vi Visitor" });
    expect(await phonesOf(person?.id as string)).toEqual(["+61 400 999 000"]);
    expect(rows[0]).toMatchObject({
      person: person?.id,
      certainty: "address",
      version: 1,
      rating: 4,
      status: "new",
      created_by: "public",
    });
    // The marketing tick is kept with the answers of the version answered (criterion 16).
    expect(jsonColumn(rows[0]?.answers as string).answers).toContainEqual({
      kind: "consent",
      key: "news",
      value: true,
    });
    // Staff are told (here the form's chosen person, the admin).
    expect(await adminNotices("")).toBeGreaterThanOrEqual(before);
    const notice = await rawSql.first<{ title: string; body: string }>(
      "SELECT title, body FROM core_notifications WHERE user_id = ? AND link LIKE ? ",
      admin.id,
      `%${rows[0]?.id as string}%`,
    );
    expect(notice?.title).toContain("New answers to");
    expect(notice?.body).toBe("From an unconfirmed address.");
  });

  it("keeps no answer in the audit row, only the question keys", async () => {
    const form = await makeForm();
    const secret = unique("SecretWords");
    await send(PUBLIC, form, { email: `${unique("a")}@example.com`, message: secret });
    const results = await rawSql.all<{ input: string; result: string; user_id: string | null }>(
      "SELECT input, result, user_id FROM core_audit WHERE operation = 'intake.submit' ORDER BY at DESC LIMIT 3",
    );
    expect(JSON.stringify(results)).not.toContain(secret);
    expect(JSON.stringify(results)).not.toContain("good");
    expect(jsonColumn(results[0]?.result as string)).toMatchObject({
      keys: ["email", "message"],
    });
  });
});

describe("an address already on file (criteria 3 and 4)", () => {
  it("links that Person and changes nothing already on their record", async () => {
    const form = await makeForm();
    const sent = await send(PUBLIC, form, {
      name: "Someone Else",
      email: memberEmail.toUpperCase(),
      phone: "+61 499 000 000",
    });
    expect(sent.ok).toBe(true);
    const [row] = await submissionsOf(form);
    expect(row).toMatchObject({ person: member.personId, certainty: "address" });
    const person = await personByEmail(memberEmail);
    expect(person).toMatchObject({ given_name: "Mel", family_name: "Member" });
    expect(await phonesOf(member.personId)).toEqual(["+61 400 111 222"]);
  });

  it("fills only empty fields of a Person who had none", async () => {
    const email = `${unique("bare")}@example.com`;
    const bare = await invoke("person.create", { emails: [{ email }] }, context(admin));
    const form = await makeForm();
    await send(PUBLIC, form, { name: "Bea Bare", email, phone: "+61 488 000 111" });
    const person = await personByEmail(email);
    expect(person).toMatchObject({ id: bare.id, display_name: "Bea Bare" });
    expect(await phonesOf(bare.id)).toEqual(["+61 488 000 111"]);
  });

  it("refuses an invalid or erased address with order.start's words", async () => {
    const form = await makeForm();
    const erased = `${unique("gone")}@example.com`;
    await rawSql.run(
      "INSERT INTO core_erased_address (hash, object_type, erased_at, erased_by) VALUES (?, 'person', ?, NULL)",
      await erasedAddressHash(erased),
      new Date().toISOString(),
    );
    const gone = await send(PUBLIC, form, { email: erased });
    expect(gone).toMatchObject({
      ok: false,
      error: { code: "invalid_input", message: "That email address cannot be used" },
    });
    expect(await submissionsOf(form)).toHaveLength(0);
  });
});

describe("which forms take answers (criteria 5 and 7)", () => {
  it("finds no draft, closed, unpublished or out-of-dates form for the public", async () => {
    const draft = await makeForm({}, { open: false });
    const unpublished = await makeForm({}, { publish: false });
    const closed = await makeForm();
    await invoke(
      "record.update",
      { object: FORM, id: closed, values: { status: "closed" } },
      context(admin),
    );
    const future = await makeForm({ opensAt: new Date(clockMs + 86_400_000 * 30).toISOString() });
    const past = await makeForm({ closesAt: new Date(clockMs - 86_400_000).toISOString() });
    const customers = await makeForm({ answeredBy: "customers" });
    const links = await makeForm({ answeredBy: "links" });
    for (const form of [draft, unpublished, closed, future, past, customers, links]) {
      const opened = await call(
        "intake.open",
        { object: FORM, id: form },
        asCaller(PUBLIC, later(1)),
      );
      expect(opened, form).toMatchObject({ ok: false, error: { code: "not_found" } });
      const sent = await send(PUBLIC, form, { email: `${unique("x")}@example.com` });
      expect(sent, form).toMatchObject({ ok: false, error: { code: "not_found" } });
    }
    // A customers' form takes a signed-in customer's answers; a links form needs a live link.
    expect((await send(member, customers, { email: memberEmail })).ok).toBe(true);
    expect((await send(member, links, { email: memberEmail })).ok).toBe(false);
  });

  it("points new submissions at the new version, old ones keep theirs", async () => {
    const form = await makeForm();
    await send(PUBLIC, form, { email: `${unique("v1")}@example.com` });
    const edited = survey();
    edited.items.push({ kind: "email", key: "email", label: "Email" });
    await invoke(
      "record.update",
      { object: FORM, id: form, values: { questions: edited } },
      context(admin),
    );
    // Not yet published: still the first version's questions.
    expect((await send(PUBLIC, form, { score: 7 })).ok).toBe(false);
    await invoke("record.publish", { object: FORM, id: form }, context(admin));
    expect((await send(PUBLIC, form, { score: 7 })).ok).toBe(true);
    const rows = await submissionsOf(form);
    expect(rows.map((r) => r.version)).toEqual([1, 2]);
  });
});

describe("answers that break the version (criterion 6)", () => {
  it("are refused naming the question's key, with no value in the error or the audit row", async () => {
    const form = await makeForm();
    const value = `${unique("TooLong")}${"x".repeat(250)}`;
    const links = "see https://a.example https://b.example https://c.example https://d.example";
    const sent = await send(PUBLIC, form, { name: value, keen: "five", message: links });
    expect(sent.ok).toBe(false);
    const error = (
      sent as unknown as { error: { details: { issues: { key: string; fault: string }[] } } }
    ).error;
    expect(error.details.issues.map((i) => [i.key, i.fault])).toEqual([
      ["name", "length"],
      ["email", "required"],
      ["message", "links"],
      ["keen", "type"],
    ]);
    expect(JSON.stringify(error)).not.toContain(value);
    expect(JSON.stringify(error)).not.toContain("a.example");
    const audit = await rawSql.first<{ input: string; error: string }>(
      "SELECT input, error FROM core_audit WHERE operation = 'intake.submit' AND outcome = 'error' ORDER BY at DESC LIMIT 1",
    );
    expect(JSON.stringify(audit)).not.toContain(value);
    expect(JSON.stringify(audit)).not.toContain("a.example");
    expect(await submissionsOf(form)).toHaveLength(0);
  });
});

describe("Turnstile (criterion 8)", () => {
  it("refuses a public submission with no token or a bad one; a customer needs none", async () => {
    const form = await makeForm();
    const email = `${unique("t")}@example.com`;
    const opened = await call(
      "intake.open",
      { object: FORM, id: form },
      asCaller(PUBLIC, later(1)),
    );
    const { shown } = (opened as { value: { shown: string } }).value;
    const at = later(5000);
    for (const token of [undefined, "bad"]) {
      const sent = await call(
        "intake.submit",
        { object: FORM, id: form, answers: { email }, shown, turnstileToken: token },
        asCaller(PUBLIC, at),
      );
      expect(sent).toMatchObject({ ok: false, error: { details: { rule: "turnstile" } } });
    }
    const down = await call(
      "intake.submit",
      { object: FORM, id: form, answers: { email }, shown, turnstileToken: "down" },
      asCaller(PUBLIC, at),
    );
    expect(down).toMatchObject({ ok: false, error: { code: "rate_limited" } });
    expect(await submissionsOf(form)).toHaveLength(0);
    const signedIn = await call(
      "intake.submit",
      { object: FORM, id: form, answers: { email: memberEmail } },
      asCaller(member, later(10)),
    );
    expect(signedIn).toEqual({ ok: true, value: { received: true } });
    expect((await submissionsOf(form))[0]).toMatchObject({
      person: member.personId,
      certainty: "account",
    });
  });

  it("with no secret, refuses every public submission and tells admins once", async () => {
    const form = await makeForm();
    const before = await adminNotices("intake.turnstile_unset");
    for (let i = 0; i < 2; i++) {
      const sent = await call(
        "intake.submit",
        {
          object: FORM,
          id: form,
          answers: { email: `${unique("n")}@example.com` },
          turnstileToken: "good",
        },
        asCaller(PUBLIC, later(10), { intake: intakeRuntime(undefined) }),
      );
      expect(sent).toMatchObject({ ok: false, error: { details: { rule: "intake_unavailable" } } });
    }
    expect(await adminNotices("intake.turnstile_unset")).toBe(before + 1);
    expect(await submissionsOf(form)).toHaveLength(0);
  });
});

describe("the honeypot, the fill time and the caps (criterion 9)", () => {
  it("answers a filled honeypot, a missing or forged shown time, or a fast one with success, storing nothing", async () => {
    const form = await makeForm();
    const email = `${unique("bot")}@example.com`;
    expect(await send(PUBLIC, form, { email }, { honeypot: "http://spam.example" })).toEqual({
      ok: true,
      value: { received: true },
    });
    const opened = await call(
      "intake.open",
      { object: FORM, id: form },
      asCaller(PUBLIC, later(1)),
    );
    const { shown } = (opened as { value: { shown: string } }).value;
    const fast = await call(
      "intake.submit",
      { object: FORM, id: form, answers: { email }, shown, turnstileToken: "good" },
      asCaller(PUBLIC, later(1000)),
    );
    expect(fast).toEqual({ ok: true, value: { received: true } });
    const forged = `${shown.slice(0, -4)}AAAA`;
    for (const token of [undefined, forged]) {
      const sent = await call(
        "intake.submit",
        { object: FORM, id: form, answers: { email }, shown: token, turnstileToken: "good" },
        asCaller(PUBLIC, later(5000)),
      );
      expect(sent).toEqual({ ok: true, value: { received: true } });
    }
    // Another form's shown time is not this form's.
    const other = await makeForm();
    const elsewhere = await call(
      "intake.open",
      { object: FORM, id: other },
      asCaller(PUBLIC, later(1)),
    );
    const borrowed = (elsewhere as { value: { shown: string } }).value.shown;
    expect(
      await call(
        "intake.submit",
        { object: FORM, id: form, answers: { email }, shown: borrowed, turnstileToken: "good" },
        asCaller(PUBLIC, later(5000)),
      ),
    ).toEqual({ ok: true, value: { received: true } });
    expect(await submissionsOf(form)).toHaveLength(0);
    expect(await personByEmail(email)).toBeNull();
  });

  it("over the form's daily cap: try later, and one notice to admins", async () => {
    const form = await makeForm({ dailyCap: 2 });
    for (let i = 0; i < 2; i++) {
      expect((await send(PUBLIC, form, { email: `${unique("c")}@example.com` })).ok).toBe(true);
    }
    const before = await adminNotices(`intake.daily_cap:${form}`);
    for (let i = 0; i < 2; i++) {
      const over = await send(PUBLIC, form, { email: `${unique("c")}@example.com` });
      expect(over).toMatchObject({
        ok: false,
        error: { code: "rate_limited", details: { rule: "intake_cap" } },
      });
    }
    expect(await adminNotices(`intake.daily_cap:${form}`)).toBe(before + 1);
    expect(await submissionsOf(form)).toHaveLength(2);
  });

  it("a sixth to one form in a day from one mailbox is kept as spam, answered as success", async () => {
    const form = await makeForm();
    const local = unique("box");
    for (let i = 0; i < 5; i++) {
      expect((await send(PUBLIC, form, { email: `${local}+${i}@example.com` })).ok).toBe(true);
    }
    const sixth = await send(PUBLIC, form, { email: `${local}+again@example.com` });
    expect(sixth).toEqual({ ok: true, value: { received: true } });
    const rows = await submissionsOf(form);
    expect(rows.map((r) => r.status)).toEqual(["new", "new", "new", "new", "new", "spam"]);
    // Spam makes no Person.
    expect(rows[5]?.person).toBeNull();
    expect(await personByEmail(`${local}+again@example.com`)).toBeNull();
  });
});

describe("what is stored (criterion 10)", () => {
  it("no table written holds a client address, user agent or fingerprint", async () => {
    const tables = (await catalogue(db, ["table"]))
      .map((entry) => entry.name)
      .filter((name) => !name.startsWith("sqlite_") && !name.startsWith("_cf_"));
    const counts = async () => {
      const out = new Map<string, number>();
      for (const t of tables) {
        const row = await rawSql.first<{ n: number }>(`SELECT count(*) AS n FROM "${t}"`);
        out.set(t, Number(row?.n ?? 0));
      }
      return out;
    };
    const form = await makeForm();
    const before = await counts();
    expect((await send(PUBLIC, form, { email: `${unique("w")}@example.com` })).ok).toBe(true);
    const after = await counts();
    const written = tables.filter((t) => after.get(t) !== before.get(t));
    expect(written).toEqual(expect.arrayContaining([`x_${EXT}_submission`, "core_person"]));
    for (const table of written) {
      const columns = await tableColumns(db, table);
      for (const column of columns) {
        expect(column, `${table}.${column}`).not.toMatch(
          /(^|_)ip($|_)|ip_address|remote_addr|user_agent|useragent|fingerprint|device/i,
        );
      }
    }
  });
});

describe("an anonymous form (criterion 11)", () => {
  it("keeps no Person, no account and no session, from the public or a signed-in member", async () => {
    const form = await makeForm({ anonymous: true, questions: survey() });
    expect((await send(PUBLIC, form, { score: 3 })).ok).toBe(true);
    const sent = await call(
      "intake.submit",
      { object: FORM, id: form, answers: { score: 9, why: "Great coach" } },
      asCaller(member, later(10), { origin: { surface: "client", sessionId: "ses_anon" } }),
    );
    expect(sent).toEqual({ ok: true, value: { received: true } });
    const rows = await submissionsOf(form);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toMatchObject({ person: null, certainty: null, created_by: "public" });
    }
    const id = rows[1]?.id as string;
    const audit = await rawSql.first<{ user_id: string | null; actor: string; origin: string }>(
      "SELECT a.user_id, a.actor, a.origin FROM core_audit a JOIN core_audit_changes c ON c.audit_id = a.id WHERE c.record_id = ?",
      id,
    );
    expect(audit).toMatchObject({ user_id: null, actor: "customer" });
    expect(audit?.origin).not.toContain("ses_anon");
    const marks = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_value_mark WHERE record_id = ? AND by_id IS NOT NULL",
      id,
    );
    expect(Number(marks?.n)).toBe(0);
    expect(
      JSON.stringify(
        await rawSql.all("SELECT * FROM core_audit WHERE user_id = ?", member.customerId),
      ),
    ).not.toContain(id);
  });
});

describe("a destination (criterion 12)", () => {
  it("makes the destination record with the Person and source website, owner by assignment", async () => {
    const mapped = questions();
    mapped.items.push({
      kind: "text",
      key: "about",
      label: "About",
      map: { to: "destination", field: "subject" },
    });
    const form = await makeForm({ questions: mapped, destination: ENQUIRY });
    const email = `${unique("lead")}@example.com`;
    expect((await send(PUBLIC, form, { email, about: "Kids' classes" })).ok).toBe(true);
    const person = await personByEmail(email);
    const enquiry = await rawSql.first<Record<string, unknown>>(
      `SELECT * FROM x_${EXT}_enquiry WHERE person = ?`,
      person?.id,
    );
    expect(enquiry).toMatchObject({ subject: "Kids' classes", source: "website" });
  });

  it("names the record after the form where no answer names it", async () => {
    const mapped = questions();
    mapped.items.push({
      kind: "text",
      key: "about",
      label: "About",
      map: { to: "destination", field: "subject" },
    });
    const form = await makeForm({
      title: "Book a trial",
      questions: mapped,
      destination: ENQUIRY,
    });
    const email = `${unique("lead")}@example.com`;
    expect((await send(PUBLIC, form, { email })).ok).toBe(true);
    const person = await personByEmail(email);
    const enquiry = await rawSql.first<Record<string, unknown>>(
      `SELECT * FROM x_${EXT}_enquiry WHERE person = ?`,
      person?.id,
    );
    expect(enquiry).toMatchObject({ subject: "Book a trial", source: "website" });
  });

  it("names it so where the answer is only spaces, and cuts one too long for its field", async () => {
    const mapped = questions();
    mapped.items.push({
      kind: "text",
      key: "about",
      label: "About",
      long: true,
      map: { to: "destination", field: "subject" },
    } as never);
    const form = await makeForm({
      title: "Book a trial",
      questions: mapped,
      destination: ENQUIRY,
    });
    const subjectOf = async (about: string) => {
      const email = `${unique("lead")}@example.com`;
      expect((await send(PUBLIC, form, { email, about })).ok).toBe(true);
      const person = await personByEmail(email);
      const row = await rawSql.first<{ subject: string }>(
        `SELECT subject FROM x_${EXT}_enquiry WHERE person = ?`,
        person?.id,
      );
      return row?.subject;
    };
    expect(await subjectOf("   ")).toBe("Book a trial");
    expect(await subjectOf("a".repeat(3000))).toBe("a".repeat(1000));
    // The cut never leaves half an emoji behind.
    expect(await subjectOf(`${"a".repeat(999)}${"😀".repeat(20)}`)).toBe("a".repeat(999));
  });
});

describe("what a form's answers say about marketing", () => {
  const asked = {
    items: [
      { kind: "yesNo", key: "offers", offers: true, label: "Texts?" },
      { kind: "consent", key: "news", purpose: "marketing", words: "Keep me updated" },
    ],
  } as never;
  const answer = (offers: boolean, news: boolean) =>
    ({
      answers: [
        { key: "offers", kind: "yesNo", value: offers },
        { key: "news", kind: "consent", value: news },
      ],
    }) as never;

  it("a child's link says any no, and never a yes, since none is kept", () => {
    expect(marketingAnswer(asked, answer(true, true))).toBe(true);
    expect(marketingAnswer(asked, answer(true, true), true)).toBeNull();
    expect(marketingAnswer(asked, answer(true, false), true)).toBe(false);
    expect(marketingAnswer(asked, answer(false, true), true)).toBe(false);
  });
});

describe("where a destination's record came from, on its own timeline (ADR 1880)", () => {
  /** The timeline lines on the record a form made for this email. */
  async function lines(object: "enquiry" | "job", email: string) {
    const person = await personByEmail(email);
    const made = await rawSql.first<{ id: string }>(
      `SELECT id FROM x_${EXT}_${object} WHERE person = ?`,
      person?.id,
    );
    const { items } = await invoke(
      "activity.listForRecord",
      { object: `${EXT}.${object}`, recordId: made?.id as string },
      context(admin),
    );
    return (items as { subject: string | null }[]).map((a) => a.subject);
  }

  it("says the request and what they said about marketing", async () => {
    const form = await makeForm({ destination: ENQUIRY });
    const said = async (answers: Record<string, unknown>) => {
      const email = `${unique("lead")}@example.com`;
      expect((await send(PUBLIC, form, { email, ...answers })).ok).toBe(true);
      return lines("enquiry", email);
    };
    expect(await said({ news: true })).toEqual(["Enquiry from the website. Yes to marketing."]);
    expect(await said({ news: false })).toEqual(["Enquiry from the website. No to marketing."]);
    expect(await said({})).toEqual(["Enquiry from the website"]);
  });

  it("says nothing for a record that names no line, or answers staff typed in", async () => {
    const email = `${unique("lead")}@example.com`;
    const form = await makeForm({ destination: JOB });
    expect((await send(PUBLIC, form, { email })).ok).toBe(true);
    expect(await lines("job", email)).toEqual([]);
    const phoned = `${unique("phone")}@example.com`;
    const staffForm = await makeForm({ answeredBy: "staff", destination: ENQUIRY });
    await invoke(
      "intake.submit",
      { object: FORM, id: staffForm, answers: { email: phoned } },
      asStaffTool(),
    );
    expect(await lines("enquiry", phoned)).toEqual([]);
  });
});

describe("staff entering answers through their tool", () => {
  it("is certainty staff, any published form, and never ticks a marketing line", async () => {
    const form = await makeForm({ answeredBy: "staff" });
    const email = `${unique("phone")}@example.com`;
    const ticked = await invoke(
      "intake.submit",
      { object: FORM, id: form, answers: { email, news: true } },
      asStaffTool(),
    ).catch((e) => e);
    expect(ticked).toMatchObject({ code: "invalid_input" });
    expect(JSON.stringify(ticked.details)).toContain('"key":"news"');
    const entered = await invoke(
      "intake.submit",
      { object: FORM, id: form, answers: { email, message: "Called about a trial" } },
      asStaffTool(),
    );
    expect(entered).toEqual({ received: true });
    expect((await submissionsOf(form))[0]).toMatchObject({ certainty: "staff", via: "staff" });
  });

  it("is refused for another pack's form", async () => {
    const form = await makeForm();
    const other = context(extAccount, {
      actor: "extension",
      extension: {
        id: "otherpack",
        permissions: { operations: ["intake.submit"], objects: {} } as never,
        tool: { name: "enter", humanOnly: false, permission: null },
      },
    });
    const error = await invoke(
      "intake.submit",
      { object: FORM, id: form, answers: { email: "x@example.com" } },
      other,
    ).catch((e) => e);
    expect(error).toMatchObject({ code: "unknown_operation" });
  });
});

describe("the offers by text question (stage 103)", () => {
  const WORDS = "Want free trials and offers by text?";
  const asked = (): Questions => ({
    items: [
      ...questions().items,
      { kind: "yesNo", key: "offers", label: WORDS, required: true, offers: true },
    ],
  });
  const choices = (personId: string) =>
    rawSql.all<{ value: string; how: string; wording: string | null; by_id: string | null }>(
      "SELECT value, how, wording, by_id FROM core_contact_choice WHERE person_id = ? AND channel = 'text' AND scope = 'news_and_offers' ORDER BY at",
      personId,
    );

  it("a new person's answer is kept on the register with the words shown", async () => {
    const form = await makeForm({ questions: asked() });
    const yes = `${unique("yes")}@example.com`;
    const no = `${unique("no")}@example.com`;
    // No answer is refused: the question is never left unanswered.
    const none = await send(PUBLIC, form, { email: `${unique("x")}@example.com` });
    expect(none.ok).toBe(false);
    expect((await send(PUBLIC, form, { email: yes, offers: true })).ok).toBe(true);
    expect((await send(PUBLIC, form, { email: no, offers: false })).ok).toBe(true);
    const saidYes = await personByEmail(yes);
    const saidNo = await personByEmail(no);
    expect(await choices(saidYes?.id as string)).toEqual([
      { value: "yes", how: "form", wording: WORDS, by_id: null },
    ]);
    expect(await choices(saidNo?.id as string)).toMatchObject([{ value: "no", how: "form" }]);
  });

  it("a stranger with an address on file answers for nobody", async () => {
    const form = await makeForm({ questions: asked() });
    const sent = await send(PUBLIC, form, { email: memberEmail, offers: true });
    expect(sent.ok).toBe(true);
    expect(await choices(member.personId)).toEqual([]);
  });

  it("staff entering the answer are named as who asked", async () => {
    const form = await makeForm({ questions: asked(), answeredBy: "staff" });
    const email = `${unique("desk")}@example.com`;
    await invoke(
      "intake.submit",
      { object: FORM, id: form, answers: { email, offers: true } },
      asStaffTool(),
    );
    const person = await personByEmail(email);
    expect(await choices(person?.id as string)).toEqual([
      { value: "yes", how: "staff_on_request", wording: WORDS, by_id: extAccount.id },
    ]);
  });
});

describe("the newest no to marketing wins, whoever typed it", () => {
  // These send many forms: the hour's limit starts afresh for the tests after them.
  afterAll(() => {
    later(2 * 3_600_000);
  });
  const WORDS = "Can we text you about offers?";
  const asked = (): Questions => ({
    items: [
      ...questions().items,
      { kind: "yesNo", key: "offers", label: WORDS, required: true, offers: true },
    ],
  });
  let seq = 0;
  const mobile = () => `+61 4${String(Date.now()).slice(-5)}${String(++seq).padStart(3, "0")}`;
  /** Somebody on file, who said yes to offers on every channel at the desk. */
  async function onFile(said: "yes" | "no" | null = "yes", number: string = mobile()) {
    const email = `${unique("onfile")}@example.com`.toLowerCase();
    const person = await invoke(
      "person.create",
      { displayName: unique("On File"), emails: [{ email }], phones: [{ number }] },
      context(admin),
    );
    if (said) await record(person.id, said);
    return { id: person.id, email, number };
  }
  const record = (personId: string, value: "yes" | "no") =>
    invoke(
      "person.contact.record",
      {
        personId,
        choices: (["text", "email", "push"] as const).map((channel) => ({
          scope: "news_and_offers" as const,
          channel,
          value,
        })),
        how: "staff_on_request",
        reason: "Asked at the desk",
        wording: WORDS,
      },
      { ...context(admin), clock: () => later(1) },
    );
  const register = (personId: string, channel = "text") =>
    rawSql.all<{ value: string; how: string; reason: string | null; wording: string | null }>(
      "SELECT value, how, reason, wording FROM core_contact_choice WHERE person_id = ? AND channel = ? AND scope = 'news_and_offers' ORDER BY at, seq",
      personId,
      channel,
    );
  const latest = async (personId: string, channel = "text") =>
    (await register(personId, channel)).at(-1);
  const submitAsStaff = (form: string, answers: Record<string, unknown>) =>
    invoke(
      "intake.submit",
      { object: FORM, id: form, answers },
      { ...asStaffTool(), clock: () => later(1) },
    );

  it("a no from an unsigned form that gives their address ends the yes on file", async () => {
    const form = await makeForm({ title: "Book a plumber", questions: asked() });
    const p = await onFile();
    expect((await send(PUBLIC, form, { email: p.email.toUpperCase(), offers: false })).ok).toBe(
      true,
    );
    expect(await register(p.id)).toEqual([
      expect.objectContaining({ value: "yes" }),
      { value: "no", how: "form", reason: "“Book a plumber” form, not signed in", wording: WORDS },
    ]);
    const { items } = await invoke("contact.offers", { personIds: [p.id] }, context(admin));
    expect(items).toMatchObject([
      { answer: "no", from: "“Book a plumber” form, not signed in", wording: WORDS },
    ]);
    // Asked again and answered no again: it is on the register once.
    await send(PUBLIC, form, { email: p.email, offers: false });
    expect(await register(p.id)).toHaveLength(2);
  });

  it("an unsigned yes neither lifts a no, renews a yes nor answers for somebody not asked", async () => {
    const form = await makeForm({ questions: asked() });
    for (const said of ["no", "yes", null] as const) {
      const p = await onFile(said);
      const before = await register(p.id);
      expect((await send(PUBLIC, form, { email: p.email, offers: true })).ok).toBe(true);
      expect(await register(p.id), String(said)).toEqual(before);
    }
    // What they answered is on the submission, for staff to ask about.
    const [row] = await submissionsOf(form);
    expect(JSON.stringify(row?.answers)).toContain('"offers"');
  });

  it("a no counts for the person whose mobile was typed, and a new address with it is a new person", async () => {
    const form = await makeForm({ questions: asked() });
    const p = await onFile();
    const local = p.number.replace("+61 4", "04");
    const other = `${unique("other")}@example.com`.toLowerCase();
    await send(PUBLIC, form, { email: other, phone: local, offers: false });
    expect(await latest(p.id)).toMatchObject({ value: "no" });
    const made = await personByEmail(other);
    expect(await latest(made?.id as string)).toMatchObject({ value: "no" });
  });

  it("a yes with a mobile somebody on file holds waits on the submission", async () => {
    const form = await makeForm({ questions: asked() });
    const p = await onFile("no");
    const other = `${unique("other")}@example.com`.toLowerCase();
    await send(PUBLIC, form, { email: other, phone: p.number, offers: true });
    expect(await latest(p.id)).toMatchObject({ value: "no", how: "staff_on_request" });
    const made = await personByEmail(other);
    expect(await register(made?.id as string)).toEqual([]);
  });

  it("a no counts for everyone who shares the address", async () => {
    const form = await makeForm({ questions: asked() });
    const p = await onFile();
    const q = await onFile();
    const [box, at] = p.email.split("@");
    await rawSql.run(
      "UPDATE core_person_emails SET email = ? WHERE person_id = ?",
      `${box}+two@${at}`,
      q.id,
    );
    await send(PUBLIC, form, { email: `${box}+three@${at}`, offers: false });
    expect(await latest(p.id)).toMatchObject({ value: "no" });
    expect(await latest(q.id)).toMatchObject({ value: "no" });
  });

  it("a no counts when the form was sent so often it is kept as spam", async () => {
    const form = await makeForm({ questions: asked() });
    const p = await onFile();
    for (let i = 0; i < 5; i++) await send(PUBLIC, form, { email: p.email, offers: true });
    await send(PUBLIC, form, { email: p.email, offers: false });
    const kept = await submissionsOf(form);
    expect(kept.at(-1)).toMatchObject({ status: "spam" });
    expect(await latest(p.id)).toMatchObject({ value: "no", how: "form" });
  });

  it("a stop is the person's own and stays as they made it", async () => {
    const form = await makeForm({ questions: asked() });
    const p = await onFile(null);
    await rawSql.run(
      "INSERT INTO core_contact_choice (id, person_id, channel, scope, value, how, at) VALUES (?, ?, 'text', 'news_and_offers', 'no', 'stop_reply', ?)",
      unique("cch"),
      p.id,
      new Date(clockMs).toISOString(),
    );
    await send(PUBLIC, form, { email: p.email, offers: false });
    expect(await register(p.id)).toMatchObject([{ how: "stop_reply" }]);
  });

  it("signed in, their own yes and no both count, and say so without 'not signed in'", async () => {
    const form = await makeForm({ title: "Free trial", questions: asked() });
    const p = await onFile("no");
    const customerId = unique("cus").toLowerCase();
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, TRUE, ?, ?)",
      customerId,
      p.id,
      p.email,
      now,
      now,
    );
    const me: CustomerPrincipal = { kind: "customer", customerId, personId: p.id };
    expect((await send(me, form, { email: p.email, offers: true })).ok).toBe(true);
    expect(await latest(p.id)).toMatchObject({ value: "yes", reason: "“Free trial” form" });
    expect((await send(me, form, { email: p.email, offers: false })).ok).toBe(true);
    expect(await latest(p.id)).toMatchObject({ value: "no", reason: "“Free trial” form" });
  });

  it("a no from somebody known counts for their second record too: signed in, by staff or on their link", async () => {
    const form = await makeForm({ questions: asked() });
    const second = async () => {
      const number = mobile();
      return { p: await onFile("yes", number), twin: await onFile("yes", number), number };
    };
    const a = await second();
    const customerId = unique("cus").toLowerCase();
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, TRUE, ?, ?)",
      customerId,
      a.p.id,
      a.p.email,
      now,
      now,
    );
    const me: CustomerPrincipal = { kind: "customer", customerId, personId: a.p.id };
    await send(me, form, { email: a.p.email, phone: a.number, offers: false });
    expect(await latest(a.p.id)).toMatchObject({ value: "no" });
    expect(await latest(a.twin.id)).toMatchObject({ value: "no" });

    const b = await second();
    await submitAsStaff(form, { email: b.p.email, phone: b.number, offers: false });
    expect(await latest(b.p.id)).toMatchObject({ value: "no", how: "staff_on_request" });
    expect(await latest(b.twin.id)).toMatchObject({ value: "no", how: "staff_on_request" });

    const c = await second();
    const linked = await makeForm({ answeredBy: "links", questions: asked() });
    const made = await ensureLink(db.query, {
      personId: c.p.id,
      formObject: FORM,
      formId: linked,
      recordObject: "bookings.booking",
      recordId: unique("rec_b"),
      madeFor: unique("feedback:run"),
      days: 7,
      now,
    });
    if ("refused" in made) throw new Error("no link");
    const sent = await call(
      "intake.submit",
      {
        object: FORM,
        id: linked,
        link: await linkToken(db.query, made.id, c.p.id, now),
        answers: { email: c.p.email, phone: c.number, offers: false },
      },
      asCaller(PUBLIC, later(5000)),
    );
    expect(sent.ok).toBe(true);
    expect(await latest(c.p.id)).toMatchObject({ value: "no" });
    expect(await latest(c.twin.id)).toMatchObject({ value: "no" });
  });

  it("a yes staff type into a form never lifts a stop, and lifts a plain no", async () => {
    const form = await makeForm({ questions: asked() });
    const p = await onFile(null);
    await rawSql.run(
      "INSERT INTO core_contact_choice (id, person_id, channel, scope, value, how, at) VALUES (?, ?, 'text', 'news_and_offers', 'no', 'stop_reply', ?)",
      unique("cch"),
      p.id,
      new Date(clockMs).toISOString(),
    );
    await submitAsStaff(form, { email: p.email, offers: true });
    expect(await register(p.id)).toMatchObject([{ how: "stop_reply" }]);
    const q = await onFile("no");
    await submitAsStaff(form, { email: q.email, offers: true });
    expect(await latest(q.id)).toMatchObject({ value: "yes", how: "staff_on_request" });
  });

  it("no to 'keep me updated', which names no channel, is a no on every channel", async () => {
    const form = await makeForm();
    const p = await onFile();
    await send(PUBLIC, form, { email: p.email, news: false });
    for (const channel of ["text", "email", "push"]) {
      expect(await latest(p.id, channel), channel).toMatchObject({
        value: "no",
        wording: "Keep me updated by email",
      });
    }
    // Left unanswered, it says nothing.
    const q = await onFile();
    await send(PUBLIC, form, { email: q.email });
    expect(await register(q.id)).toHaveLength(1);
  });
});

describe("what one submission costs (1,000 statements a call, 100 bound values a statement)", () => {
  it("is a few dozen statements, each with few bound values, however many came before", async () => {
    const mapped = questions();
    mapped.items.push({
      kind: "text",
      key: "about",
      label: "About",
      map: { to: "destination", field: "subject" },
    });
    const form = await makeForm({ questions: mapped, destination: ENQUIRY });
    // A busy form: 150 earlier submissions today (written directly, as a long day leaves them).
    const answers = JSON.stringify({
      answers: [{ kind: "email", key: "email", value: "earlier@example.com" }],
    });
    const at = new Date(clockMs).toISOString();
    const earlier = Array.from({ length: 150 }, (_, i) =>
      rawSql.statement(
        `INSERT INTO x_${EXT}_submission (id, created_at, updated_at, created_by, form, version, answers, status) VALUES (?, ?, ?, 'public', ?, 1, ?, 'new')`,
        `rec_cost${i}_${unique("c")}`,
        at,
        at,
        form,
        answers,
      ),
    );
    await rawSql.batch(earlier);

    const meter = meterDatabase();
    const meteredDb = meter.db;
    const opened = await call(
      "intake.open",
      { object: FORM, id: form },
      asCaller(PUBLIC, later(1000), { db: meteredDb }),
    );
    const { shown } = (opened as { value: { shown: string } }).value;
    const sent = await call(
      "intake.submit",
      {
        object: FORM,
        id: form,
        answers: {
          name: "Cost Counted",
          email: `${unique("cost")}@example.com`,
          phone: "+61 400 000 321",
          about: "Counting",
        },
        shown,
        turnstileToken: "good",
      },
      asCaller(PUBLIC, later(5000), { db: meteredDb }),
    );
    expect(sent).toEqual({ ok: true, value: { received: true } });
    // A new Person, the submission, a destination and a notice, in one batch.
    expect(meter.largestRoundTrip).toBeLessThan(40);
    expect(meter.statements).toBeLessThan(100);
    expect(Math.max(...meter.bound)).toBeLessThan(100);
  });
});

describe("the review of PR #376", () => {
  async function submissionOf(form: string) {
    const [row] = await submissionsOf(form);
    return row as Record<string, unknown>;
  }
  const assistant = () => context(admin, { actor: "assistant" });

  it("a submission's evidence is the host's: no staff write, AI or import changes or forges it (finding 1)", async () => {
    const form = await makeForm();
    await send(PUBLIC, form, { email: `${unique("ev")}@example.com`, news: false });
    const row = await submissionOf(form);
    const forged = {
      answers: { answers: [{ kind: "consent", key: "news", value: true }] },
      certainty: "account",
    };
    for (const ctx of [context(admin), assistant()]) {
      for (const [field, value] of Object.entries({ ...forged, version: 9, via: "app" })) {
        const error = await invoke(
          "record.update",
          { object: SUBMISSION, id: row.id as string, values: { [field]: value } },
          ctx,
        ).catch((e) => e);
        expect(error, field).toMatchObject({
          code: "invalid_input",
          details: { rule: "intake_host_only" },
        });
      }
      const created = await invoke(
        "record.create",
        {
          object: SUBMISSION,
          values: { form, version: 1, person: member.personId, ...forged },
        },
        ctx,
      ).catch((e) => e);
      expect(created).toMatchObject({ code: "invalid_input" });
      const bare = await invoke(
        "record.create",
        { object: SUBMISSION, values: { note: "by hand" } },
        ctx,
      ).catch((e) => e);
      expect(bare).toMatchObject({ details: { rule: "intake_host_only" } });
    }
    const after = await submissionOf(form);
    expect(after).toMatchObject({ certainty: "address", version: 1, answers: row.answers });
    // Its Person stays staff's to set (after a merge), and its state staff's to move.
    await invoke(
      "record.update",
      {
        object: SUBMISSION,
        id: row.id as string,
        values: { person: member.personId, status: "inHand" },
      },
      context(admin),
    );
    expect(await submissionOf(form)).toMatchObject({ person: member.personId, status: "inHand" });
    expect(await submissionsOf(form)).toHaveLength(1);
  });

  it("anonymity and who may answer are the published version's, not an unpublished edit's (finding 2)", async () => {
    const survey1 = await makeForm({ anonymous: true, questions: survey() });
    await invoke(
      "record.update",
      { object: FORM, id: survey1, values: { anonymous: false } },
      assistant(),
    );
    expect((await send(member, survey1, { score: 2, why: "The coach was rude" })).ok).toBe(true);
    expect(await submissionOf(survey1)).toMatchObject({ person: null, created_by: "public" });

    const staffOnly = await makeForm({ answeredBy: "staff" });
    await invoke(
      "record.update",
      { object: FORM, id: staffOnly, values: { answeredBy: "public" } },
      assistant(),
    );
    const sent = await send(PUBLIC, staffOnly, { email: `${unique("so")}@example.com` });
    expect(sent).toMatchObject({ ok: false, error: { code: "not_found" } });
  });

  it("a submission sent to the version it was shown is refused once another is published", async () => {
    const form = await makeForm();
    const opened = await call(
      "intake.open",
      { object: FORM, id: form },
      asCaller(member, later(1)),
    );
    expect(opened).toMatchObject({ ok: true, value: { version: 1 } });
    await invoke("record.publish", { object: FORM, id: form }, context(admin));
    const sent = await call(
      "intake.submit",
      { object: FORM, id: form, answers: { email: memberEmail }, version: 1 },
      asCaller(member, later(10)),
    );
    expect(sent).toMatchObject({ ok: false, error: { details: { rule: "intake_reload" } } });
    expect(await submissionsOf(form)).toHaveLength(0);
  });

  it("public answers fill only the fields the destination's intake lists (finding 3)", async () => {
    const mapped = questions();
    mapped.items.push({
      kind: "text",
      key: "about",
      label: "About",
      map: { to: "destination", field: "subject" },
    });
    const form = await makeForm({ questions: mapped, destination: ENQUIRY });
    // An edit to another destination, not published: the version answered keeps its own.
    const remapped = questions();
    remapped.items.push({
      kind: "text",
      key: "about",
      label: "About",
      map: { to: "destination", field: "summary" },
    });
    await invoke(
      "record.update",
      { object: FORM, id: form, values: { destination: JOB, questions: remapped } },
      context(admin),
    );
    const email = `${unique("dst")}@example.com`;
    expect((await send(PUBLIC, form, { email, about: "public text" })).ok).toBe(true);
    const person = await personByEmail(email);
    const jobs = await rawSql.all(`SELECT * FROM x_${EXT}_job WHERE person = ?`, person?.id);
    expect(jobs).toHaveLength(0);
    expect(
      await rawSql.first(`SELECT subject FROM x_${EXT}_enquiry WHERE person = ?`, person?.id),
    ).toMatchObject({ subject: "public text" });

    // A pack upgrade that lists fewer fields: the published mapping fills nothing it no longer lists.
    const form2 = await makeForm({ questions: mapped, destination: ENQUIRY });
    const saved = new Map(listObjects().map((o) => [o.name, o]));
    try {
      setExtensionObjects(
        new Map(
          [...saved].map(([name, o]) => [
            name,
            name === ENQUIRY && o.intake?.role === "destination"
              ? { ...o, intake: { ...o.intake, fields: [] } }
              : o,
          ]),
        ),
      );
      const other = `${unique("dst2")}@example.com`;
      expect((await send(PUBLIC, form2, { email: other, about: "unlisted now" })).ok).toBe(true);
      const row = await rawSql.first<{ subject: string | null }>(
        `SELECT e.subject FROM x_${EXT}_enquiry e JOIN core_person_emails p ON p.person_id = e.person WHERE p.email = ?`,
        other,
      );
      expect(row?.subject ?? null).toBeNull();
    } finally {
      setExtensionObjects(saved);
    }
  });

  it("a refused answer to an anonymous form names no account or session (finding 4)", async () => {
    const form = await makeForm({ anonymous: true, questions: survey(), dailyCap: 0 });
    const sent = await call(
      "intake.submit",
      { object: FORM, id: form, answers: { score: 5 } },
      asCaller(member, later(10), { origin: { surface: "client", sessionId: "ses_refused" } }),
    );
    expect(sent).toMatchObject({ ok: false, error: { details: { rule: "intake_cap" } } });
    const form2 = await makeForm({ anonymous: true, questions: survey() });
    const bad = await call(
      "intake.submit",
      { object: FORM, id: form2, answers: { score: 99 } },
      asCaller(member, later(10), { origin: { surface: "client", sessionId: "ses_refused" } }),
    );
    expect(bad).toMatchObject({ ok: false, error: { details: { rule: "answers" } } });
    const results = await rawSql.all<{ user_id: string | null; origin: string }>(
      "SELECT user_id, origin FROM core_audit WHERE operation = 'intake.submit' AND outcome = 'error' AND (CAST(input AS text) LIKE ? OR CAST(input AS text) LIKE ?)",
      `%${form}%`,
      `%${form2}%`,
    );
    expect(results).toHaveLength(2);
    for (const row of results) {
      expect(row.user_id).toBeNull();
      expect(JSON.stringify(row.origin)).not.toContain("ses_refused");
    }
  });

  it("a trashed submission no longer counts toward the caps (finding 5)", async () => {
    const form = await makeForm({ dailyCap: 1 });
    expect((await send(PUBLIC, form, { email: `${unique("tr")}@example.com` })).ok).toBe(true);
    const row = await submissionOf(form);
    await rawSql.run(
      `UPDATE x_${EXT}_submission SET deleted_at = ? WHERE id = ?`,
      new Date(clockMs).toISOString(),
      row.id,
    );
    expect((await send(PUBLIC, form, { email: `${unique("tr")}@example.com` })).ok).toBe(true);
  });

  it("two first answers from one new address at once: one Person, and any loser is told to send again", async () => {
    const form = await makeForm();
    const email = `${unique("race")}@example.com`;
    const opened = await call(
      "intake.open",
      { object: FORM, id: form },
      asCaller(PUBLIC, later(1)),
    );
    const { shown } = (opened as { value: { shown: string } }).value;
    const at = later(5000);
    const outcomes = await Promise.all(
      [1, 2].map(() =>
        call(
          "intake.submit",
          { object: FORM, id: form, answers: { email }, shown, turnstileToken: "good" },
          asCaller(PUBLIC, at),
        ),
      ),
    );
    for (const outcome of outcomes) {
      if (!outcome.ok) {
        expect(outcome.error).toMatchObject({
          code: "conflict",
          details: { rule: "intake_retry" },
        });
      }
    }
    const people = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_person_emails WHERE email = ? AND live",
      email,
    );
    expect(Number(people?.n)).toBe(1);
    expect((await submissionsOf(form)).length).toBe(outcomes.filter((o) => o.ok).length);
  });
});

describe("several People with the address (criterion 3)", () => {
  it("links none and tells admins", async () => {
    const email = `${unique("shared")}@example.com`;
    await invoke("person.create", { givenName: "First", emails: [{ email }] }, context(admin));
    const second = await invoke(
      "person.create",
      { givenName: "Second", emails: [{ email: `${unique("other")}@example.com` }] },
      context(admin),
    );
    // A second live Person with one address cannot be made through the operations; an old
    // import could have left one.
    await rawSql.run("DROP INDEX IF EXISTS core_person_emails_live_email_uq");
    await rawSql.run(
      "UPDATE core_person_emails SET email = ? WHERE person_id = ?",
      email,
      second.id,
    );
    const form = await makeForm();
    const before = await adminNotices("intake.several_people");
    expect((await send(PUBLIC, form, { email })).ok).toBe(true);
    const [row] = await submissionsOf(form);
    expect(row).toMatchObject({ person: null, certainty: "address" });
    expect(await adminNotices("intake.several_people")).toBe(before + 1);
  });
});

// Stage 29 step 5 (ADR 0723): a link for a child is answered by someone else, and Needs your
// attention lists links in a fixed number of statements.
describe("personal links", () => {
  async function linkFor(personId: string, form: string, sentTo: string) {
    const now = new Date().toISOString();
    const made = await ensureLink(db.query, {
      personId,
      formObject: FORM,
      formId: form,
      recordObject: "bookings.booking",
      recordId: unique("rec_b"),
      madeFor: unique("feedback:run"),
      days: 7,
      now,
    });
    if ("refused" in made) throw new Error("no link");
    return { id: made.id, token: await linkToken(db.query, made.id, sentTo, now) };
  }

  it("a child's link answered by their guardian fills none of the child's fields and keeps no tick", async () => {
    const form = await makeForm({
      answeredBy: "links",
      title: unique("Feedback"),
      destination: ENQUIRY,
    });
    const child = await invoke("person.create", { givenName: "Robin" }, context(admin));
    await invoke(
      "person.link.add",
      { guardianId: member.personId, dependantId: child.id },
      context(admin),
    );
    const { token } = await linkFor(child.id, form, member.personId);
    const sent = await call(
      "intake.submit",
      {
        object: FORM,
        id: form,
        link: token,
        answers: {
          email: memberEmail,
          name: "Mel Member",
          phone: "+61 400 999 000",
          news: true,
        },
      },
      asCaller(PUBLIC, later(5000)),
    );
    expect(sent.ok).toBe(true);
    const [row] = await submissionsOf(form);
    expect(row).toMatchObject({ person: child.id, certainty: "link" });
    const phones = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_person_phones WHERE person_id = ?",
      child.id,
    );
    expect(Number(phones?.n)).toBe(0);
    const named = await rawSql.first<{ display_name: string }>(
      "SELECT display_name FROM core_person WHERE id = ?",
      child.id,
    );
    expect(named?.display_name).not.toBe("Mel Member");
    // The yes was not kept, so the enquiry's own timeline does not claim one.
    const made = await rawSql.first<{ id: string }>(
      `SELECT id FROM x_${EXT}_enquiry WHERE person = ?`,
      child.id,
    );
    const { items } = await invoke(
      "activity.listForRecord",
      { object: ENQUIRY, recordId: made?.id as string },
      context(admin),
    );
    expect((items as { subject: string | null }[]).map((a) => a.subject)).toEqual([
      "Enquiry from the website",
    ]);
    // Who answered it is kept for the receipt: the guardian the token's email went to.
    const used = await rawSql.first(
      "SELECT used_by, used_with FROM core_intake_link WHERE submission_id = ?",
      row?.id,
    );
    expect(used).toEqual({ used_by: member.personId, used_with: "email" });
  });

  it("Needs your attention reads the same statements with six links as with one", async () => {
    const form = await makeForm({ answeredBy: "links", title: unique("Survey") });
    const meter = meterDatabase();
    const countedDb = meter.db;
    const measure = async () => {
      meter.reset();
      const out = await call("me.attention", {}, outside(member, { db: countedDb }));
      expect(out.ok).toBe(true);
      const items = (out as { value: { items: { kind: string }[] } }).value.items;
      return {
        ran: meter.statements,
        links: items.filter((i) => i.kind === "form_to_fill").length,
      };
    };
    await linkFor(member.personId, form, member.personId);
    const one = await measure();
    for (let i = 0; i < 5; i++) await linkFor(member.personId, form, member.personId);
    const six = await measure();
    expect(six.links).toBe(one.links + 5);
    expect(six.ran).toBe(one.ran);
  });
});
