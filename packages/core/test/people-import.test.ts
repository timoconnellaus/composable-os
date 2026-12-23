// person.import and organisation.import (ADR 1760), end to end through the pipeline on real
// Postgres: a key makes a record once, a second run changes only what the source changed, an edit
// here is a conflict and is left, someone already on file is never changed or made twice, and
// nothing an import writes starts an automation. Every name and number here is invented.
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, eventOriginOf, invoke, isBulkOperation } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { context, createUser, refusal, unique } from "./helpers.ts";

let user: ActingUser;
const ctx = () => context(user);

beforeAll(async () => {
  user = await createUser("member");
});

const people = (rows: Record<string, unknown>[], dryRun = false) =>
  invoke("person.import", { people: rows, dryRun } as never, ctx()).then((r) => r.results);
const organisations = (rows: Record<string, unknown>[], dryRun = false) =>
  invoke("organisation.import", { organisations: rows, dryRun } as never, ctx()).then(
    (r) => r.results,
  );
/** A mobile nobody else in this database has. */
const mobile = () => `04${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const countPeople = async (familyName: string) =>
  (
    await rawSql.first<{ n: number }>(
      "SELECT count(*)::int AS n FROM core_person WHERE family_name = ? AND deleted_at IS NULL",
      familyName,
    )
  )?.n;

describe("person.import", () => {
  it("makes a person with a mobile and no email once, and a second run writes nothing", async () => {
    const family = unique("Tannock");
    const row = {
      key: unique("C"),
      givenName: "Mira",
      familyName: family,
      phones: [mobile()],
      tags: ["Regular"],
    };
    expect(await people([row], true)).toMatchObject([{ outcome: "created", id: null }]);
    expect(await countPeople(family)).toBe(0);

    const [made] = await people([row]);
    expect(made).toMatchObject({ key: row.key, outcome: "created", problems: [], matches: [] });
    const person = await invoke("person.get", { id: made?.id as string }, ctx());
    expect(person).toMatchObject({
      displayName: `Mira ${family}`,
      emails: [],
      phones: [{ number: row.phones[0], primary: true }],
      tags: ["Regular"],
    });

    expect(await people([row], true)).toMatchObject([{ outcome: "unchanged", id: made?.id }]);
    expect(await people([row])).toMatchObject([{ outcome: "unchanged", id: made?.id }]);
    expect(await countPeople(family)).toBe(1);
  });

  it("updates what the source changed, and leaves a person someone edited here", async () => {
    const family = unique("Quarrie");
    const row = {
      key: unique("C"),
      givenName: "Pell",
      familyName: family,
      phones: [mobile()],
      description: "Rings first",
    };
    const [made] = await people([row]);
    const id = made?.id as string;

    const next = { ...row, givenName: "Pella", description: "Rings first. Side gate" };
    expect(await people([next], true)).toMatchObject([
      { outcome: "updated", id, fields: ["givenName", "description"] },
    ]);
    expect((await invoke("person.get", { id }, ctx())).givenName).toBe("Pell");
    expect(await people([next])).toMatchObject([{ outcome: "updated", id }]);
    expect(await invoke("person.get", { id }, ctx())).toMatchObject({
      givenName: "Pella",
      displayName: `Pella ${family}`,
      description: "Rings first. Side gate",
    });

    // Edited in the app since: the import leaves it, whatever the file now says.
    await invoke("person.update", { id, description: "Call after 3 pm" }, ctx());
    expect(await people([{ ...next, description: "From the old system" }])).toMatchObject([
      { outcome: "conflict", id, fields: ["description"] },
    ]);
    expect((await invoke("person.get", { id }, ctx())).description).toBe("Call after 3 pm");

    await invoke("person.delete", { id }, ctx());
    expect(await people([next])).toMatchObject([{ outcome: "conflict", id, fields: [] }]);
  });

  it("takes the same email as someone on file to be that person, and changes nothing of theirs", async () => {
    const email = `${unique("mira")}@example.com`;
    const family = unique("Lind");
    const onFile = await invoke(
      "person.create",
      { givenName: "Oskar", familyName: family, emails: [{ email }] },
      ctx(),
    );
    const number = mobile();
    const row = {
      key: unique("C"),
      givenName: "Oz",
      familyName: "Other",
      emails: [email.toUpperCase()],
      phones: [number],
    };
    expect(await people([row], true)).toMatchObject([{ outcome: "on_file", id: onFile.id }]);
    expect(await people([row])).toMatchObject([{ outcome: "on_file", id: onFile.id }]);
    const after = await invoke("person.get", { id: onFile.id }, ctx());
    // Their name stays; the mobile they did not have is added.
    expect(after).toMatchObject({ givenName: "Oskar", familyName: family });
    expect(after.phones.map((p) => p.number)).toEqual([number]);
    // A later run with other values never changes them.
    expect(await people([{ ...row, givenName: "Changed", phones: [mobile()] }])).toMatchObject([
      { outcome: "on_file", id: onFile.id },
    ]);
    expect((await invoke("person.get", { id: onFile.id }, ctx())).phones).toHaveLength(1);
    expect(await countPeople("Other")).toBe(0);
  });

  it("writes nobody who may be on file until the row says which", async () => {
    const number = mobile();
    const family = unique("Marsh");
    const onFile = await invoke(
      "person.create",
      { givenName: "Jo", familyName: family, phones: [{ number }] },
      ctx(),
    );
    const row = {
      key: unique("C"),
      givenName: "Joanne",
      familyName: unique("Marsh"),
      phones: [number],
    };
    const [asked] = await people([row]);
    expect(asked).toMatchObject({ outcome: "possible_duplicate", id: null });
    expect(asked?.matches).toEqual([{ id: onFile.id, rules: ["same_phone"] }]);
    // The answer names nobody: ids and rules only.
    expect(JSON.stringify(asked)).not.toContain(family);
    expect(await countPeople(row.familyName)).toBe(0);

    expect(await people([{ ...row, sameAs: "per_nobody" }])).toMatchObject([
      { outcome: "invalid", fields: ["sameAs"] },
    ]);
    expect(await people([{ ...row, sameAs: onFile.id }])).toMatchObject([
      { outcome: "on_file", id: onFile.id },
    ]);
    expect(await countPeople(row.familyName)).toBe(0);

    const other = { ...row, key: unique("C"), sameAs: "new" };
    const [made] = await people([other]);
    expect(made?.outcome).toBe("created");
    expect(await countPeople(row.familyName)).toBe(1);
  });

  it("does not take two customers of the source for one person", async () => {
    const number = mobile();
    const family = unique("Doyle");
    const first = { key: unique("C"), givenName: "Margaret", familyName: family, phones: [number] };
    const second = {
      key: unique("C"),
      givenName: "Margaret",
      familyName: family,
      phones: [number],
    };
    expect(await people([first, second], true)).toMatchObject([
      { outcome: "created" },
      { outcome: "created" },
    ]);
    // In two calls, as a long file goes: the second is still new.
    expect(await people([first])).toMatchObject([{ outcome: "created" }]);
    expect(await people([second])).toMatchObject([{ outcome: "created" }]);
    expect(await countPeople(family)).toBe(2);
  });

  it("puts a person with their organisation, by its key", async () => {
    const orgKey = unique("B");
    const [org] = await organisations([{ key: orgKey, name: unique("Harbour Lane Property") }]);
    const row = {
      key: unique("C"),
      givenName: "Pell",
      familyName: unique("Agent"),
      phones: [mobile()],
      organisationKey: orgKey,
    };
    const [made] = await people([row]);
    const person = await invoke("person.get", { id: made?.id as string }, ctx());
    expect(person.primaryAffiliation?.organisationId).toBe(org?.id);

    // A dry run may come before the organisations are written; the write may not.
    const orphan = {
      ...row,
      key: unique("C"),
      phones: [mobile()],
      familyName: unique("Agent"),
      organisationKey: unique("B"),
    };
    expect(await people([orphan], true)).toMatchObject([{ outcome: "created" }]);
    expect(await people([orphan])).toMatchObject([
      { outcome: "invalid", fields: ["organisationKey"] },
    ]);
  });

  it("refuses a key or an email twice in a call, and a row with no name", async () => {
    const key = unique("C");
    const row = { key, givenName: "Sol", phones: [mobile()] };
    expect((await refusal(people([row, row]))).details).toMatchObject({ reason: "key_twice" });
    const email = `${unique("sol")}@example.com`;
    expect(
      (
        await refusal(
          people([
            { ...row, emails: [email] },
            { ...row, key: unique("C"), emails: [email] },
          ]),
        )
      ).details,
    ).toMatchObject({ reason: "email_twice" });
    await expect(people([{ key: unique("C"), givenName: " " }])).rejects.toThrow();
  });

  it("is a person's door, and what it writes starts no automation", async () => {
    const assistant = context(user, { actor: "assistant" });
    await expect(
      invoke(
        "person.import",
        { people: [{ key: unique("C"), givenName: "Sol" }] } as never,
        assistant,
      ),
    ).rejects.toThrow();
    for (const operation of ["person.import", "organisation.import"]) {
      expect(
        eventOriginOf({
          actor: "human",
          userId: "u",
          origin: { surface: "ui" },
          operation,
          auditId: "aud_1",
          bulk: isBulkOperation(operation, 1),
        }),
      ).toMatchObject({ bulk: true, imported: true });
    }
  });
});

describe("organisation.import", () => {
  it("makes an organisation once, updates what changed, and leaves one edited here", async () => {
    const name = unique("Tallow Street Strata");
    const row = { key: unique("B"), name, tags: ["strata"] };
    expect(await organisations([row], true)).toMatchObject([{ outcome: "created", id: null }]);
    const [made] = await organisations([row]);
    const id = made?.id as string;
    expect(await invoke("organisation.get", { id }, ctx())).toMatchObject({
      name,
      tags: ["strata"],
    });
    expect(await organisations([row])).toMatchObject([{ outcome: "unchanged", id }]);

    expect(
      await organisations([{ ...row, description: "Email: office@example.com" }]),
    ).toMatchObject([{ outcome: "updated", id, fields: ["description"] }]);
    await invoke("organisation.update", { id, name: `${name} Pty Ltd` }, ctx());
    expect(await organisations([{ ...row, description: "Other" }])).toMatchObject([
      { outcome: "conflict", id, fields: ["name"] },
    ]);
  });

  it("writes nothing that may be on file until the row says which", async () => {
    const name = unique("Hartley Homes");
    const onFile = await invoke("organisation.create", { name }, ctx());
    const row = { key: unique("B"), name };
    const [asked] = await organisations([row]);
    expect(asked).toMatchObject({ outcome: "possible_duplicate", id: null });
    expect(asked?.matches.map((m) => m.id)).toEqual([onFile.id]);
    expect(await organisations([{ ...row, sameAs: onFile.id }])).toMatchObject([
      { outcome: "on_file", id: onFile.id },
    ]);
    expect(await organisations([{ ...row, name: "Renamed in the file" }])).toMatchObject([
      { outcome: "on_file", id: onFile.id },
    ]);
    expect((await invoke("organisation.get", { id: onFile.id }, ctx())).name).toBe(name);
    const [made] = await organisations([{ key: unique("B"), name, sameAs: "new" }]);
    expect(made?.outcome).toBe("created");
  });
});
