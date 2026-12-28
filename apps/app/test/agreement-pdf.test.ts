// Stage 44 step 4 (ADR 0645): the signed PDF's download routes. The operations decide who may
// have which file (the seam, audiences, actors); the route draws what they return with the email
// gatekeeper's PDF writer and serves it as a download nobody caches:
//
// - a signed-in customer gets their own, over the host's hostname and over the client-app binding;
//   another customer and the public get "not found", and never a version's blank form;
// - a person on the staff gets any one, and a version's blank form to print.
// All text here is fixture text.

import { createIdentityProvider, getCustomerIdentity } from "@composable-os/auth";
import {
  applyPlan,
  inviteCustomer,
  issueDeviceSession,
  parseAllowedOrigins,
  planReconcile,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { type AgreementPdf, agreementPdf } from "@composable-os/pdf";
import { manifestSchema } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { handleAgreementPdf } from "../src/server/http/agreement-pdf.ts";
import { type ApiEnv, apiContext } from "../src/server/http/api.ts";
import { handleBound } from "../src/server/http/bound.ts";
import type { McpEnv } from "../src/server/mcp/handler.ts";
import { runOperation } from "../src/server/operations.ts";
import { rawSql } from "./database.ts";
import { ORIGIN, signUp, type TestUser, testEnv, unique } from "./mcp-helpers.ts";

const CUSTOMER_SECRET = "customer-secret-for-the-pdf-routes-456";
const WEB = "https://shop.test";
const BOUND = "https://host.internal";

const pdfEnv = {
  ...testEnv(),
  CUSTOMER_AUTH_SECRET: CUSTOMER_SECRET,
  CUSTOMER_AUTH_URL: WEB,
} as unknown as ApiEnv & McpEnv;
const db = env.DB;

const codes = new Map<string, string>();
getCustomerIdentity(pdfEnv, async ({ to, code }) => {
  codes.set(to.toLowerCase(), code);
});

interface Customer {
  email: string;
  personId: string;
  cookie: string;
}

let admin: TestUser;
let ada: Customer;
let bea: Customer;
let versionId: string;
let acceptanceId: string;

const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

function bound(
  path: string,
  init: { body?: unknown; headers?: Record<string, string>; method?: string } = {},
) {
  return handleBound(
    new Request(`${BOUND}${path}`, {
      method: init.method ?? "POST",
      headers: { "content-type": "application/json", ...init.headers },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    }),
    pdfEnv,
  );
}

async function newCustomer(givenName: string): Promise<Customer> {
  const email = `${unique(givenName.toLowerCase())}@example.com`;
  const principal = await createIdentityProvider(pdfEnv).resolve(
    new Request(BOUND, { headers: { cookie: admin.cookie } }),
  );
  const made = await runOperation(pdfEnv, principal, {
    name: "person.create",
    input: { givenName, familyName: "Tester", emails: [{ email }] },
  });
  if (!made.ok) throw new Error(JSON.stringify(made));
  await inviteCustomer(db, email, admin.id, new Date().toISOString());
  const asked = await bound("/api/customer-auth/email-otp/send-verification-otp", {
    body: { email, type: "sign-in" },
    headers: { origin: WEB },
  });
  expect(asked.status).toBe(200);
  const signedIn = await bound("/api/customer-auth/sign-in/email-otp", {
    body: { email, otp: codes.get(email.toLowerCase()) },
    headers: { origin: WEB },
  });
  expect(signedIn.status).toBe(200);
  return { email, personId: (made.data as { id: string }).id, cookie: cookiesOf(signedIn) };
}

async function asAdmin<T>(name: string, input: unknown): Promise<T> {
  const principal = await createIdentityProvider(pdfEnv).resolve(
    new Request(BOUND, { headers: { cookie: admin.cookie } }),
  );
  const result = await runOperation(pdfEnv, principal, { name, input });
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.data as T;
}

/** A download on the host's own hostname, as cos-app serves it, with this cookie. */
const onHost = (path: string, cookie?: string, method = "GET") =>
  handleAgreementPdf(
    new Request(`${ORIGIN}${path}`, { method, headers: cookie ? { cookie } : {} }),
    { context: (req) => apiContext(req, pdfEnv) },
  );

beforeAll(async () => {
  admin = await signUp(pdfEnv, "admin");
  ada = await newCustomer("Ada");
  bea = await newCustomer("Bea");
  const { id: documentId } = await asAdmin<{ id: string }>("agreement.create", {
    title: unique("Fixture waiver"),
    kind: "waiver",
  });
  const saved = await asAdmin<{ hash: string; rev: number }>("agreement.draft.save", {
    id: documentId,
    body: { blocks: [{ type: "paragraph", content: [{ type: "text", text: "Fixture text." }] }] },
    tickLabel: "I have read this fixture",
  });
  const { version } = await asAdmin<{ version: { id: string } }>("agreement.publish", {
    documentId,
    draftHash: saved.hash,
    draftRev: saved.rev,
    number: 1,
    change: "small",
  });
  versionId = version.id;
  const hash = await rawSql.first<{ hash: string }>(
    "SELECT hash FROM core_agreement_version WHERE id = ?",
    versionId,
  );
  // Ada's acceptance, as `accept.ts` writes it (the route's subject is the download, not agreeing).
  acceptanceId = `aga_${unique("pdf")}`;
  await rawSql.run(
    "INSERT INTO core_agreement_acceptance (id, document_id, version_id, shown_hash, person_id, by, email, how, typed_name, channel, accepted_at) VALUES (?, ?, ?, ?, ?, 'self', ?, 'typed', 'Fixture Name', 'web', ?)",
    acceptanceId,
    documentId,
    versionId,
    hash?.hash,
    ada.personId,
    ada.email,
    new Date().toISOString(),
  );
}, 60_000);

async function expectPdf(response: Response): Promise<Uint8Array> {
  expect(response.status, response.status === 200 ? "" : await response.clone().text()).toBe(200);
  expect(response.headers.get("content-type")).toBe("application/pdf");
  expect(response.headers.get("content-disposition")).toMatch(
    /^attachment; filename="[A-Za-z0-9._-]+\.pdf"$/,
  );
  expect(response.headers.get("cache-control")).toBe("no-store, private");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  const bytes = new Uint8Array(await response.arrayBuffer());
  expect(new TextDecoder("latin1").decode(bytes.slice(0, 8))).toBe("%PDF-1.4");
  return bytes;
}

describe("a customer's own signed PDF", () => {
  it("over the client-app binding and the host's hostname: theirs, drawn from what me.agreements.pdf returns", async () => {
    const path = `/api/v1/agreements/acceptances/${acceptanceId}.pdf`;
    const overBinding = await expectPdf(
      await bound(path, { method: "GET", headers: { cookie: ada.cookie } }),
    );
    const onHostname = await expectPdf(await onHost(path, ada.cookie));
    expect([...overBinding]).toEqual([...onHostname]);
    // The same bytes as the writer draws from the operation's answer.
    const raw = await (
      await bound("/api/v1/op/me.agreements.pdf", {
        body: { acceptanceId },
        headers: { cookie: ada.cookie, "idempotency-key": crypto.randomUUID() },
      })
    ).json();
    const { document } = (raw as { data: { document: AgreementPdf } }).data;
    expect([...agreementPdf(document)]).toEqual([...overBinding]);
  });

  it("another customer and the public: not found; a version's blank form: never theirs", async () => {
    const path = `/api/v1/agreements/acceptances/${acceptanceId}.pdf`;
    for (const response of [
      await bound(path, { method: "GET", headers: { cookie: bea.cookie } }),
      await bound(path, { method: "GET" }),
      await onHost(path, bea.cookie),
      await onHost(path),
      await bound(`/api/v1/agreements/versions/${versionId}.pdf`, {
        method: "GET",
        headers: { cookie: ada.cookie },
      }),
      await onHost(`/api/v1/agreements/versions/${versionId}.pdf`, ada.cookie),
    ]) {
      expect(response.status).toBe(404);
      expect(response.headers.get("content-type")).toMatch(/^application\/json/);
    }
  });

  it("only GET, and only the two shapes of path", async () => {
    expect(
      (await onHost(`/api/v1/agreements/acceptances/${acceptanceId}.pdf`, ada.cookie, "POST"))
        .status,
    ).toBe(405);
    expect((await onHost("/api/v1/agreements/acceptances/../../x.pdf", ada.cookie)).status).toBe(
      404,
    );
    expect(
      (await onHost(`/api/v1/agreements/acceptances/${acceptanceId}`, ada.cookie)).status,
    ).toBe(404);
  });
});

describe("the form for a doctor (stage 177)", () => {
  it("is drawn for the person whose letter is waited for, and not found for anyone else", async () => {
    const id = `hck_${unique("pdf")}`;
    await rawSql.run(
      "INSERT INTO core_health_check (id, person_id, source, need, only_records, state, opened_at) VALUES (?, ?, 'hurt', 'letter', '[]', 'open', ?)",
      id,
      ada.personId,
      new Date().toISOString(),
    );
    await rawSql.run(
      "INSERT INTO core_settings (key, value, updated_at) VALUES ('health_holds', '{\"on\":true}', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      new Date().toISOString(),
    );
    const path = `/api/v1/health/letter-form/${id}.pdf`;
    await expectPdf(await bound(path, { method: "GET", headers: { cookie: ada.cookie } }));
    await expectPdf(await onHost(path, ada.cookie));
    for (const cookie of [bea.cookie, undefined]) {
      expect((await onHost(path, cookie)).status).toBe(404);
    }
  });
});

describe("staff", () => {
  it("a person on the staff downloads any acceptance's PDF and a version's blank form", async () => {
    await expectPdf(await onHost(`/api/agreements/acceptances/${acceptanceId}.pdf`, admin.cookie));
    const blank = await expectPdf(
      await onHost(`/api/agreements/versions/${versionId}.pdf`, admin.cookie),
    );
    expect(new TextDecoder("latin1").decode(blank)).not.toContain(acceptanceId);
    // Every staff download of a signed PDF is audited.
    const row = await rawSql.first<{ result: string }>(
      "SELECT result FROM core_audit WHERE operation = 'agreement.acceptance.pdf' AND CAST(result AS text) LIKE ?",
      `%${acceptanceId}%`,
    );
    expect(row?.result).toBeTruthy();
    expect(row?.result).not.toContain("Fixture Name");
  });
});

// Stage 175 (ADR 2351): what it says and who may open it are record.certificate's.
describe("a certificate", () => {
  const ext = unique("aw").replace(/[^a-z0-9]/g, "");
  let path: string;
  beforeAll(async () => {
    const awards = manifestSchema.parse({
      id: ext,
      version: "1.0.0",
      contractVersion: 1,
      objects: {
        award: {
          label: "Award",
          plural: "Awards",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name" },
            person: { type: "relation", label: "Person", to: "person" },
            on: { type: "date", label: "On" },
            state: {
              type: "select",
              label: "State",
              options: [
                { value: "given", label: "Given" },
                { value: "undone", label: "Undone" },
              ],
            },
          },
          states: {
            field: "state",
            initial: "given",
            moves: [{ from: "given", to: "undone", by: ["staff"], final: true }],
          },
          customer: { field: "person", read: ["name", "person", "on"], write: [] },
          certificate: {
            what: "name",
            on: "on",
            states: ["given"],
            says: { field: "state", words: { given: "has reached" } },
          },
        },
      },
    });
    const plan = await planReconcile(db.query, awards, { now: new Date().toISOString() });
    await applyPlan((statements) => db.batch(statements), plan);
    await refreshSchemaRegistry(db.query);
    const { id } = await asAdmin<{ id: string }>("record.create", {
      object: `${ext}.award`,
      values: { name: "Orange belt", person: ada.personId, on: "2027-02-20" },
    });
    path = `certificates/${ext}.award/${id}.pdf`;
  });

  it("downloads for whoever it is for, on both addresses, and for staff", async () => {
    await expectPdf(
      await bound(`/api/v1/${path}`, { method: "GET", headers: { cookie: ada.cookie } }),
    );
    await expectPdf(await onHost(`/api/v1/${path}`, ada.cookie));
    await expectPdf(await onHost(`/api/${path}`, admin.cookie));
  });

  it("says it can't be a PDF when the fonts lack its letters", async () => {
    const [object = ""] = path.replace(/^certificates\//, "").split("/");
    const { id } = await asAdmin<{ id: string }>("record.create", {
      object,
      values: { name: "黒帯", person: ada.personId, on: "2027-02-21" },
    });
    const response = await onHost(`/api/v1/certificates/${object}/${id}.pdf`, ada.cookie);
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("can't be written in a PDF");
  });

  it("is not found for anybody else, nor by a path that isn't one", async () => {
    const [object = "", id = ""] = path.replace(/^certificates\/|\.pdf$/g, "").split("/");
    for (const response of [
      await onHost(`/api/v1/${path}`, bea.cookie),
      await onHost(`/api/v1/${path}`),
      await bound(`/api/v1/${path}`, { method: "GET" }),
      await onHost(`/api/v1/certificates/${object}/nobody.pdf`, ada.cookie),
      await onHost(`/api/v1/certificates/person/${ada.personId}.pdf`, ada.cookie),
      await onHost(`/api/v1/certificates/${object}/${id}/more.pdf`, ada.cookie),
    ]) {
      expect(response.status).toBe(404);
    }
  });
});

describe("from another origin (stage 75 step 2's browser-only screens, issue #540)", () => {
  // The screens' own address, listed in API_ALLOWED_ORIGINS as the surface lets it call.
  const SCREENS = "https://screens.shop.test";
  const allowedOrigins = parseAllowedOrigins(`${SCREENS}, views://desktop/index.html`);
  const path = () => `/api/v1/agreements/acceptances/${acceptanceId}.pdf`;
  const fromOrigin = (origin: string | null, init: { method?: string; token?: string } = {}) =>
    handleAgreementPdf(
      new Request(`${ORIGIN}${path()}`, {
        method: init.method ?? "GET",
        headers: {
          ...(origin ? { origin } : {}),
          ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
        },
      }),
      { context: (req) => apiContext(req, pdfEnv), allowedOrigins },
    );

  async function adaToken(): Promise<string> {
    const account = await db.query
      .selectFrom("core_customer")
      .select("id")
      .where("person_id", "=", ada.personId)
      .executeTakeFirstOrThrow();
    const tokens = await issueDeviceSession(
      db,
      { audience: "customer", subjectId: account.id },
      "Web browser",
      new Date(),
    );
    return tokens.accessToken;
  }

  it("answers a listed origin's preflight, then its download with the bearer token", async () => {
    const preflight = await fromOrigin(SCREENS, { method: "OPTIONS" });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe(SCREENS);
    expect(preflight.headers.get("access-control-allow-headers")).toBe("authorization");
    expect(preflight.headers.get("access-control-allow-methods")).toBe("GET");
    const download = await fromOrigin(SCREENS, { token: await adaToken() });
    expect(download.headers.get("access-control-allow-origin")).toBe(SCREENS);
    // The page reads the file's name from Content-Disposition.
    expect(download.headers.get("access-control-expose-headers")).toBe("content-disposition");
    await expectPdf(download);
  });

  it("refuses any other origin, and Origin: null, before anything is looked at", async () => {
    const token = await adaToken();
    for (const origin of ["https://evil.test", "null"]) {
      for (const method of ["GET", "OPTIONS"]) {
        const answer = await fromOrigin(origin, { method, token });
        expect(answer.status).toBe(403);
        expect(answer.headers.get("access-control-allow-origin")).toBeNull();
      }
    }
  });

  it("is unchanged for the host's own pages and callers that send no Origin", async () => {
    const token = await adaToken();
    for (const origin of [ORIGIN, null]) {
      const answer = await fromOrigin(origin, { token });
      expect(answer.headers.get("access-control-allow-origin")).toBeNull();
      await expectPdf(answer);
    }
    // Only GET, as before.
    expect((await fromOrigin(SCREENS, { method: "POST", token })).status).toBe(405);
  });
});
