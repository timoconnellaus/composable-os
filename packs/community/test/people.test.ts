// Who is in a group, for staff: a child is never offered, added or listed as in it (ADR 2191).
import { createTestHost } from "@composable-os/sdk/testing";
import { expect, it } from "vitest";
import extension from "../index.ts";

const MEMBER = "community.member";
const GROUP = "community.group";
type Row = { id: string } & Record<string, unknown>;
const NAMES: Record<string, string> = {
  per_dana: "Dana Whitlock",
  per_tom: "Tom Ferreira",
  kid_leo: "Leo Whitlock",
  kid_ivy: "Ivy Whitlock",
  kid_max: "Max Cole",
};
const PARENTS: Record<string, string[]> = {
  kid_leo: ["per_dana"],
  kid_ivy: ["per_dana"],
  kid_max: [],
};

function gym(members: Row[] = [], group: Partial<Row> = {}) {
  const host = createTestHost(extension, {
    records: {
      [GROUP]: [
        { id: "grp_kids", name: "Little Movers", state: "active", people: "join", ...group },
      ],
      [MEMBER]: members,
    },
    operations: {
      "person.find": () => ({
        items: Object.entries(NAMES).map(([id, name]) => ({ id, name, email: null })),
      }),
      "person.list": () => ({
        items: Object.entries(NAMES).map(([id, displayName]) => ({ id, displayName })),
        nextCursor: null,
      }),
      "circle.whoJoins": (input) => ({
        people: (input.people as string[]).map((person) => ({
          person,
          child: person in PARENTS,
          join: PARENTS[person] ?? [person],
        })),
      }),
    },
  });
  return { host, members: () => [...(host.records.get(MEMBER)?.values() ?? [])] as Row[] };
}

it("offers a child's parents in their place, and says when there is none", async () => {
  const { host } = gym([{ id: "mem_1", group: "grp_kids", person: "per_tom", state: "in" }]);
  const found = (await host.runTool("findPeople", { groupId: "grp_kids", find: "co" })) as {
    people: { personId: string; name: string; child: { id: string; name: string } | null }[];
    noParent: string[];
  };
  expect(found.people).toEqual([
    { personId: "per_dana", name: "Dana Whitlock", child: null },
    { personId: "per_dana", name: "Dana Whitlock", child: { id: "kid_leo", name: "Leo Whitlock" } },
    { personId: "per_dana", name: "Dana Whitlock", child: { id: "kid_ivy", name: "Ivy Whitlock" } },
  ]);
  expect(found.noParent).toEqual(["Max Cole"]);
});

it("adds a parent for their child, and refuses the child or somebody else's parent", async () => {
  const { host, members } = gym();
  const add = (input: object) => host.runTool("addPerson", { groupId: "grp_kids", ...input });
  await expect(add({ personId: "kid_leo" })).rejects.toThrow(/add their parent/);
  await expect(add({ personId: "per_tom", childIds: ["kid_leo"] })).rejects.toThrow(/add their/);
  // Naming a grown-up as the child is no way in either.
  await expect(add({ personId: "per_tom", childIds: ["per_tom"] })).rejects.toThrow(/add their/);
  expect(members()).toEqual([]);
  expect(await add({ personId: "per_dana", childIds: ["kid_leo"] })).toEqual({ added: true });
  expect(await add({ personId: "per_dana", childIds: ["kid_leo"] })).toEqual({ added: false });
  expect(members()).toMatchObject([{ person: "per_dana", forChild: ["kid_leo"], state: "in" }]);
});

it("keeps a parent of two there for both, and drops the children when they come back themselves", async () => {
  const { host, members } = gym();
  const run = (tool: string, input: object) =>
    host.runTool<{ people: Row[] }>(tool, { groupId: "grp_kids", ...input });
  await run("addPerson", { personId: "per_dana", childIds: ["kid_leo"] });
  // In it for Leo, they are still offered for Ivy, and no longer for Leo.
  const found = await run("findPeople", { find: "whit" });
  const danas = found.people.filter((one) => one.personId === "per_dana");
  expect(danas.map((one) => one.child)).toEqual([{ id: "kid_ivy", name: "Ivy Whitlock" }]);
  expect(await run("addPerson", { personId: "per_dana", childIds: ["kid_ivy"] })).toEqual({
    added: true,
  });
  expect(members()).toHaveLength(1);
  expect((await run("groupPeople", {})).people).toMatchObject([
    { forChild: "Leo Whitlock and Ivy Whitlock", childIds: ["kid_leo", "kid_ivy"] },
  ]);
  const place = String(members()[0]?.id);
  await host.runTool("takeOut", { memberId: place });
  await run("addPerson", { personId: "per_dana", childIds: ["kid_leo", "kid_ivy"] });
  expect(members()).toMatchObject([{ state: "in", forChild: ["kid_leo", "kid_ivy"] }]);
  await host.runTool("takeOut", { memberId: place });
  await run("addPerson", { personId: "per_dana" });
  expect(members()).toMatchObject([{ state: "in", forChild: null }]);
  // There for themselves, a child who books changes nothing.
  expect(await run("addPerson", { personId: "per_dana", childIds: ["kid_ivy"] })).toEqual({
    added: false,
  });
});

it("takes someone out, lists them no more, and puts them back on the same record", async () => {
  const { host, members } = gym([
    { id: "mem_1", group: "grp_kids", person: "per_dana", forChild: ["kid_leo"], state: "in" },
    { id: "mem_2", group: "grp_kids", person: "per_tom", state: "in" },
  ]);
  const listed = async () =>
    ((await host.runTool("groupPeople", { groupId: "grp_kids" })) as { people: Row[] }).people;
  expect(await listed()).toEqual([
    {
      memberId: "mem_1",
      personId: "per_dana",
      name: "Dana Whitlock",
      forChild: "Leo Whitlock",
      childIds: ["kid_leo"],
    },
    { memberId: "mem_2", personId: "per_tom", name: "Tom Ferreira", forChild: null, childIds: [] },
  ]);
  await host.runTool("takeOut", { memberId: "mem_2" });
  expect(await listed()).toHaveLength(1);
  await host.runTool("addPerson", { groupId: "grp_kids", personId: "per_tom" });
  expect(members()).toHaveLength(2);
  expect(await listed()).toHaveLength(2);
});

it("lists nobody in a group everyone is in", async () => {
  const { host } = gym([], { people: "everyone" });
  expect(await host.runTool("groupPeople", { groupId: "grp_kids" })).toEqual({
    everyone: true,
    people: [],
    nextCursor: null,
  });
});
