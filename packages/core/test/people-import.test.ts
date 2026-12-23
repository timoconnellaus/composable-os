// person.import and organisation.import (ADR 1760), end to end through the pipeline on real
// Postgres: a key makes a record once, a second run changes only what the source changed, an edit
// here is a conflict and is left, someone already on file is never changed or made twice, and
// nothing an import writes starts an automation. Every name and number here is invented.
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  eventOriginOf,
  invoke,
  isBulkOperation,
  memoryEventSink,
} from "../src/index.ts";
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
/** A number nobody else in this database has, and nobody anywhere: no phone number starts 0000. */
const mobile = () => `0000 ${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const normalise = (n: string) => n.replace(/\s/g, "");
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
    const later = await invoke("person.get", { id: onFile.id }, ctx());
    expect(later.phones.map((p) => p.number)).toEqual([number]);
    expect(later.givenName).toBe("Oskar");
    // Another customer of the source with that email is not put onto them as well.
    expect(
      await people([{ key: unique("C"), givenName: "Una", emails: [email], phones: [mobile()] }]),
    ).toMatchObject([{ outcome: "invalid", id: null, fields: ["emails"] }]);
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

  it("joins nobody: a second customer of the source with the first one's email is refused", async () => {
    const email = `${unique("shared")}@example.com`.toLowerCase();
    const family = unique("Couple");
    const first = { key: unique("C"), givenName: "Ana", familyName: family, emails: [email] };
    const second = {
      key: unique("C"),
      givenName: "Ben",
      familyName: family,
      emails: [email],
      phones: [mobile()],
    };
    const [made] = await people([first]);
    expect(await people([second])).toMatchObject([
      { outcome: "invalid", id: null, fields: ["emails"] },
    ]);
    const person = await invoke("person.get", { id: made?.id as string }, ctx());
    expect(person.phones).toEqual([]);
    expect(await people([first])).toMatchObject([{ outcome: "unchanged" }]);
    expect(await countPeople(family)).toBe(1);
  });

  it("keeps what someone changed here: another field, a shown name, a phone's label", async () => {
    const family = unique("Keeper");
    const number = mobile();
    const row = {
      key: unique("C"),
      givenName: "Rhea",
      familyName: family,
      phones: [number],
      tags: ["Regular"],
    };
    const [made] = await people([row]);
    const id = made?.id as string;
    // Edited here: a tag added, the shown name, the phone's label.
    await invoke(
      "person.update",
      {
        id,
        displayName: "Rhea (side gate)",
        tags: ["Regular", "Rental"],
        phones: [{ number, label: "work" }],
      } as never,
      ctx(),
    );
    // The source changed nothing: nothing to say, whatever was edited here.
    expect(await people([row])).toMatchObject([{ outcome: "unchanged", id }]);
    // The same number written another way, or twice, is the same number.
    expect(await people([{ ...row, phones: [number.replace(" ", ""), number] }])).toMatchObject([
      { outcome: "unchanged" },
    ]);
    // The source corrects the family name and adds a second number: both are taken, the edits kept.
    const second = mobile();
    const next = { ...row, familyName: `${family}-Jones`, phones: [number, second] };
    expect(await people([next])).toMatchObject([
      { outcome: "updated", id, fields: ["familyName", "phones"] },
    ]);
    const person = await invoke("person.get", { id }, ctx());
    expect(person).toMatchObject({
      familyName: `${family}-Jones`,
      displayName: "Rhea (side gate)",
      tags: ["Regular", "Rental"],
    });
    expect(person.phones.map((p) => [normalise(p.number), p.label])).toEqual([
      [normalise(number), "work"],
      [normalise(second), "mobile"],
    ]);
    // The source now changes the tags, which were edited here: a conflict on tags alone.
    expect(await people([{ ...next, tags: ["Regular", "VIP"] }])).toMatchObject([
      { outcome: "conflict", id, fields: ["tags"] },
    ]);
    expect((await invoke("person.get", { id }, ctx())).tags).toEqual(["Regular", "Rental"]);
    // A family name corrected here stays when the source changes only the given name.
    const pair = { key: unique("C"), givenName: "Ada", familyName: unique("Lace") };
    const [ada] = await people([pair]);
    await invoke("person.update", { id: ada?.id as string, familyName: "King" } as never, ctx());
    expect(await people([{ ...pair, givenName: "Augusta" }])).toMatchObject([
      { outcome: "updated", fields: ["givenName"] },
    ]);
    expect(await invoke("person.get", { id: ada?.id as string }, ctx())).toMatchObject({
      givenName: "Augusta",
      familyName: "King",
      displayName: `Ada ${pair.familyName}`,
    });
    // A hand-edited name of an imported person whose shown name still follows: it follows on.
    const plain = { key: unique("C"), givenName: "Ivo", familyName: unique("Plain") };
    const [other] = await people([plain]);
    await people([{ ...plain, givenName: "Ivor" }]);
    expect((await invoke("person.get", { id: other?.id as string }, ctx())).displayName).toBe(
      `Ivor ${plain.familyName}`,
    );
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
    expect((await refusal(people([{ key: unique("C"), givenName: " " }]))).code).toBe(
      "invalid_input",
    );
  });

  it("is a person's door, and what it writes starts no automation", async () => {
    const assistant = context(user, { actor: "assistant" });
    expect(
      (
        await refusal(
          invoke(
            "person.import",
            { people: [{ key: unique("C"), givenName: "Sol" }] } as never,
            assistant,
          ),
        )
      ).code,
    ).toBe("forbidden");
    // Through the pipeline: every event of what it wrote says it was imported.
    const events = memoryEventSink();
    await invoke(
      "person.import",
      { people: [{ key: unique("C"), givenName: "Sol", familyName: unique("Event") }] } as never,
      context(user, { events }),
    );
    const written = events.messages.filter((m) => m.kind === "record");
    expect(written.length).toBeGreaterThan(0);
    expect(written.every((m) => m.origin.imported === true && m.origin.bulk)).toBe(true);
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
    // The name is changed here. The source changing another field is still taken; the source
    // changing the name is a conflict, and the name here stays.
    await invoke("organisation.update", { id, name: `${name} Pty Ltd` }, ctx());
    expect(await organisations([{ ...row, description: "Other" }])).toMatchObject([
      { outcome: "updated", id, fields: ["description"] },
    ]);
    expect(
      await organisations([{ ...row, description: "Other", name: `${name} Group` }]),
    ).toMatchObject([{ outcome: "conflict", id, fields: ["name"] }]);
    expect(await invoke("organisation.get", { id }, ctx())).toMatchObject({
      name: `${name} Pty Ltd`,
      description: "Other",
    });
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
