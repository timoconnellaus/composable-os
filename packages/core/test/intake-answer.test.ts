// Stage 54 (ADR 1721, proposed): the door for a declared intake. One invited Person sends a
// record with a fixed set of fields (a review) by a personal link about one record (the ask),
// once, with no form behind it. Real Postgres: the link's use, the answer and the ask's move are
// one batch, and the database decides a race.
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  DECLARED_HOURLY_CAP,
  ensureLink,
  invoke,
  linkToken,
  type OutsideInvocationContext,
  type PublicPrincipal,
} from "../src/index.ts";
import { call, outside } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";

const EXT = extId("rvw");
const ASK = `${EXT}.ask`;
const REVIEW = `${EXT}.review`;
const PUBLIC: PublicPrincipal = { kind: "public" };

const askObject = {
  label: "Ask",
  plural: "Asks",
  titleField: "about",
  fields: {
    about: { type: "text", label: "About" },
    person: { type: "relation", label: "Person", to: "person" },
    state: {
      type: "select",
      label: "State",
      options: ["pending", "sent", "answered", "cancelled"].map((value) => ({
        value,
        label: value,
      })),
    },
  },
  states: {
    field: "state",
    initial: "pending",
    moves: [
      { from: "pending", to: "sent", by: ["host", "staff"] },
      { from: ["pending", "sent"], to: "answered", by: ["host"], final: true },
      { from: ["pending", "sent"], to: "cancelled", by: ["staff"], final: true },
    ],
  },
};

const reviewObject = {
  label: "Review",
  plural: "Reviews",
  titleField: "shownName",
  fields: {
    person: { type: "relation", label: "Person", to: "person" },
    ask: { type: "relation", label: "Ask", to: ASK, readOnly: true },
    rating: { type: "number", label: "Rating", min: 1, max: 5, step: 1 },
    words: { type: "longText", label: "Words" },
    shownName: { type: "text", label: "Name shown" },
    staffNote: { type: "text", label: "Staff note" },
    state: {
      type: "select",
      label: "State",
      options: ["private", "consented", "withdrawn"].map((value) => ({ value, label: value })),
    },
  },
  states: {
    field: "state",
    initial: "private",
    moves: [
      { from: "private", to: "consented", by: ["customer"] },
      { from: "consented", to: "private", by: ["customer"] },
      { from: ["private", "consented"], to: "withdrawn", by: ["customer"], final: true },
    ],
  },
  customer: {
    field: "person",
    read: ["rating", "words", "shownName", "state"],
    write: ["rating", "words", "shownName", "state"],
  },
  intake: {
    role: "declared",
    person: "person",
    fields: ["rating", "words", "shownName"],
    about: "ask",
    answered: "answered",
    open: ["pending", "sent"],
  },
};

const m = (
  review: Record<string, unknown> = reviewObject,
  ask: Record<string, unknown> = askObject,
) => manifest(EXT, { objects: { ask, review } as never });

const messages = (value: unknown) =>
  validateManifest(value)
    .issues.map((i) => `${i.path}: ${i.message}`)
    .join("\n");

let admin: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(m());
  // The pack as a shipped one, with its tool open to the public and customers.
  const shipped = {
    ...m(),
    tools: {
      answer: { description: "Send a review", risk: "write", audiences: ["customer", "public"] },
    },
    permissions: { operations: ["intake.answer"], objects: {}, modules: [] },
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
});

const asTool = (overrides: Partial<OutsideInvocationContext> = {}): OutsideInvocationContext =>
  outside(PUBLIC, { tool: { extension: EXT, tool: "answer" }, ...overrides });

async function asked(state?: "sent" | "cancelled") {
  const person = await invoke("person.create", { givenName: unique("Asked") }, context(admin));
  const ask = await invoke(
    "record.create",
    { object: ASK, values: { person: person.id, about: "Strength" } },
    context(admin),
  );
  if (state) {
    await invoke("record.update", { object: ASK, id: ask.id, values: { state } }, context(admin));
  }
  return { personId: person.id as string, askId: ask.id as string };
}

async function linkFor(personId: string, askId: string, at = new Date().toISOString()) {
  const made = await ensureLink(db.query, {
    personId,
    formObject: REVIEW,
    formId: null,
    recordObject: ASK,
    recordId: askId,
    madeFor: unique("reviews.ask:run"),
    days: 14,
    now: at,
  });
  if ("refused" in made) throw new Error("no link");
  return { id: made.id, token: await linkToken(db.query, made.id, personId, at) };
}

const answer = (token: string, values: Record<string, unknown> = { rating: 5, words: "Great" }) =>
  call("intake.answer", { object: REVIEW, values, link: token }, asTool());

const reviewsOf = (askId: string) =>
  rawSql.all<Record<string, unknown>>(`SELECT * FROM x_${EXT}_review WHERE ask = ?`, askId);
const askState = async (askId: string) =>
  (await rawSql.first<{ state: string }>(`SELECT state FROM x_${EXT}_ask WHERE id = ?`, askId))
    ?.state;

const REFUSED = { ok: false, error: { code: "not_found" } };

describe("the contract", () => {
  it("takes the fixture, and refuses a declared intake the host could not hold", () => {
    expect(messages(m())).toBe("");
    const withIntake = (intake: Record<string, unknown>) =>
      m({ ...reviewObject, intake: { ...reviewObject.intake, ...intake } });
    expect(messages(withIntake({ fields: ["rating", "person"] }))).toContain(
      "is the host's to set",
    );
    expect(messages(withIntake({ fields: ["rating", "state"] }))).toContain("is the host's to set");
    expect(messages(withIntake({ fields: ["rating", "ask"] }))).toContain(
      "must be a writable field",
    );
    expect(messages(withIntake({ answered: "done" }))).toContain('"done" is not a state of ask');
    expect(messages(withIntake({ open: ["cancelled"] }))).toContain(
      'ask needs a host move from "cancelled" to "answered"',
    );
    // Staff may not be able to mark an ask answered: an answer is the only way there.
    const staffMoves = {
      ...askObject,
      states: {
        ...askObject.states,
        moves: [
          { from: "pending", to: "sent", by: ["host", "staff"] },
          { from: ["pending", "sent"], to: "answered", by: ["host", "staff"], final: true },
        ],
      },
    };
    expect(messages(m(reviewObject, staffMoves))).toContain(
      'Only the host moves ask to "answered"',
    );
    const { customer: _customer, ...noAuthor } = reviewObject;
    expect(messages(m(noAuthor))).toContain("must declare a customer");
  });
});

describe("an answer by a personal link", () => {
  it("keeps one review as the link's Person's, marks the ask answered and uses the link up", async () => {
    const { personId, askId } = await asked("sent");
    const { id, token } = await linkFor(personId, askId);
    const sent = await answer(token, { rating: 4, words: "Friendly coaches", shownName: "Sam" });
    expect(sent).toMatchObject({ ok: true, value: { received: true } });
    const rows = await reviewsOf(askId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      person: personId,
      ask: askId,
      rating: 4,
      words: "Friendly coaches",
      shown_name: "Sam",
      state: "private",
    });
    expect(await askState(askId)).toBe("answered");
    const used = await rawSql.first<{ used_at: string | null; submission_id: string | null }>(
      "SELECT used_at, submission_id FROM core_intake_link WHERE id = ?",
      id,
    );
    expect(used?.used_at).toBeTruthy();
    expect(used?.submission_id).toBe(rows[0]?.id);
  });

  it("refuses a second answer by the same link, keeping the first", async () => {
    const { personId, askId } = await asked();
    const { token } = await linkFor(personId, askId);
    expect((await answer(token)).ok).toBe(true);
    expect(await answer(token, { rating: 1, words: "Changed my mind" })).toMatchObject(REFUSED);
    const rows = await reviewsOf(askId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ rating: 5 });
  });

  it("of five answers at once by one link, keeps exactly one", async () => {
    const { personId, askId } = await asked();
    const { token } = await linkFor(personId, askId);
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, n) => answer(token, { rating: n + 1 })),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await reviewsOf(askId)).toHaveLength(1);
    expect(await askState(askId)).toBe("answered");
  });

  it("gives a guessed, malformed or missing link the one refusal, and keeps nothing", async () => {
    const { personId, askId } = await asked();
    const { token } = await linkFor(personId, askId);
    const flipped = `${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`;
    for (const guess of ["A".repeat(43), flipped, "x", `${token}x`]) {
      expect(await answer(guess), guess).toMatchObject(REFUSED);
    }
    const none = await call("intake.answer", { object: REVIEW, values: { rating: 5 } }, asTool());
    expect(none).toMatchObject(REFUSED);
    expect(await reviewsOf(askId)).toHaveLength(0);
    expect(await askState(askId)).toBe("pending");
    // The real link still works after the guesses.
    expect((await answer(token)).ok).toBe(true);
  });

  it("refuses an expired link and a link whose ask was cancelled, with the same answer", async () => {
    const old = await asked();
    const expired = await linkFor(
      old.personId,
      old.askId,
      new Date(Date.now() - 15 * 86_400_000).toISOString(),
    );
    expect(await answer(expired.token)).toMatchObject(REFUSED);
    expect(await reviewsOf(old.askId)).toHaveLength(0);

    const off = await asked();
    const { id, token } = await linkFor(off.personId, off.askId);
    await invoke(
      "record.update",
      { object: ASK, id: off.askId, values: { state: "cancelled" } },
      context(admin),
    );
    expect(await answer(token)).toMatchObject(REFUSED);
    expect(await reviewsOf(off.askId)).toHaveLength(0);
    // Nothing was kept, so the link was not used either.
    const row = await rawSql.first<{ used_at: string | null }>(
      "SELECT used_at FROM core_intake_link WHERE id = ?",
      id,
    );
    expect(row?.used_at).toBeNull();
  });

  it("refuses a link made for a form, and a link about another object's record", async () => {
    const { personId, askId } = await asked();
    const now = new Date().toISOString();
    const toForm = await ensureLink(db.query, {
      personId,
      formObject: REVIEW,
      formId: unique("rec_form"),
      recordObject: ASK,
      recordId: askId,
      madeFor: unique("run"),
      days: 7,
      now,
    });
    const elsewhere = await ensureLink(db.query, {
      personId,
      formObject: REVIEW,
      formId: null,
      recordObject: "bookings.booking",
      recordId: askId,
      madeFor: unique("run"),
      days: 7,
      now,
    });
    for (const made of [toForm, elsewhere]) {
      if ("refused" in made) throw new Error("no link");
      const token = await linkToken(db.query, made.id, personId, now);
      expect(await answer(token)).toMatchObject(REFUSED);
    }
    expect(await reviewsOf(askId)).toHaveLength(0);
  });

  it("takes only the declared fields: never a Person, an ask, a state or a staff field", async () => {
    const { personId, askId } = await asked();
    const other = await asked();
    const { token } = await linkFor(personId, askId);
    for (const extra of [
      { person: other.personId },
      { ask: other.askId },
      { state: "consented" },
      { staffNote: "x" },
    ]) {
      const sent = await answer(token, { rating: 5, ...extra });
      expect(sent, JSON.stringify(extra)).toMatchObject({
        ok: false,
        error: { code: "invalid_input" },
      });
    }
    // A value the field refuses is refused as any write is.
    expect((await answer(token, { rating: 9 })).ok).toBe(false);
    expect(await reviewsOf(askId)).toHaveLength(0);
    expect(await askState(askId)).toBe("pending");
    expect((await answer(token, { rating: 5 })).ok).toBe(true);
  });

  it("leaves the ask open and the link good when an answer's value is refused", async () => {
    const { personId, askId } = await asked("sent");
    const { id, token } = await linkFor(personId, askId);
    for (const values of [{ rating: 0 }, { rating: 6 }, { rating: "five" }]) {
      const sent = await answer(token, values);
      expect(sent, JSON.stringify(values)).toMatchObject({ ok: false });
      expect((sent as { error: { code: string } }).error.code).not.toBe("not_found");
    }
    expect(await reviewsOf(askId)).toHaveLength(0);
    expect(await askState(askId)).toBe("sent");
    const link = await rawSql.first<{ used_at: string | null }>(
      "SELECT used_at FROM core_intake_link WHERE id = ?",
      id,
    );
    expect(link?.used_at).toBeNull();
    expect((await answer(token, { rating: 5 })).ok).toBe(true);
    expect(await askState(askId)).toBe("answered");
  });

  it("answers a filled honeypot as received, keeping nothing and leaving the link good", async () => {
    const { personId, askId } = await asked();
    const { token } = await linkFor(personId, askId);
    const sent = await call(
      "intake.answer",
      { object: REVIEW, values: { rating: 5 }, link: token, honeypot: "https://spam.example" },
      asTool(),
    );
    expect(sent).toMatchObject({ ok: true, value: { received: true } });
    expect(await reviewsOf(askId)).toHaveLength(0);
    expect((await answer(token)).ok).toBe(true);
  });

  it("is reached only from the pack's own tool, for its own object, and never by staff", async () => {
    const { personId, askId } = await asked();
    const { token } = await linkFor(personId, askId);
    const input = { object: REVIEW, values: { rating: 5 }, link: token };
    expect((await call("intake.answer", input, outside(PUBLIC))).ok).toBe(false);
    expect(
      (await call("intake.answer", input, asTool({ tool: { extension: "forms", tool: "submit" } })))
        .ok,
    ).toBe(false);
    await expect(invoke("intake.answer", input, context(admin))).rejects.toThrow();
    expect(await reviewsOf(askId)).toHaveLength(0);
  });

  it("turns answers away once the hour's cap is reached", async () => {
    const { personId, askId } = await asked();
    const { token } = await linkFor(personId, askId);
    // A clock an hour ahead sees none of this file's answers; one a minute ahead sees them all.
    const later = new Date(Date.now() + 2 * 3_600_000);
    const count = await rawSql.first<{ n: number }>(`SELECT count(*) AS n FROM x_${EXT}_review`);
    const filler = DECLARED_HOURLY_CAP - Number(count?.n ?? 0);
    const stamp = new Date(later.getTime() - 60_000).toISOString();
    const person = await invoke("person.create", { givenName: unique("Filler") }, context(admin));
    for (let n = 0; n < filler; n += 1) {
      await rawSql.run(
        `INSERT INTO x_${EXT}_review (id, person, rating, state, created_at, updated_at) VALUES (?, ?, 5, 'private', ?, ?)`,
        unique("rec_fill"),
        person.id,
        stamp,
        stamp,
      );
    }
    await rawSql.run(`UPDATE x_${EXT}_review SET created_at = ?`, stamp);
    const capped = await call(
      "intake.answer",
      { object: REVIEW, values: { rating: 5 }, link: token },
      asTool({ clock: () => later }),
    );
    expect(capped).toMatchObject({
      ok: false,
      error: { code: "rate_limited", details: { rule: "intake_cap" } },
    });
    expect(await askState(askId)).toBe("pending");
  });
});
