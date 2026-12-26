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
  kid_max: "Max Cole",
};
const PARENTS: Record<string, string[]> = { kid_leo: ["per_dana"], kid_max: [] };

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
  ]);
  expect(found.noParent).toEqual(["Max Cole"]);
});

it("adds a parent for their child, and refuses the child or somebody else's parent", async () => {
  const { host, members } = gym();
  const add = (input: object) => host.runTool("addPerson", { groupId: "grp_kids", ...input });
  await expect(add({ personId: "kid_leo" })).rejects.toThrow(/add their parent/);
  await expect(add({ personId: "per_tom", childId: "kid_leo" })).rejects.toThrow(/add their/);
  // Naming a grown-up as the child is no way in either.
  await expect(add({ personId: "per_tom", childId: "per_tom" })).rejects.toThrow(/add their/);
  expect(members()).toEqual([]);
  expect(await add({ personId: "per_dana", childId: "kid_leo" })).toEqual({ added: true });
  expect(await add({ personId: "per_dana", childId: "kid_leo" })).toEqual({ added: false });
  expect(members()).toMatchObject([{ person: "per_dana", forChild: "kid_leo", state: "in" }]);
});

it("takes someone out, lists them no more, and puts them back on the same record", async () => {
  const { host, members } = gym([
    { id: "mem_1", group: "grp_kids", person: "per_dana", forChild: "kid_leo", state: "in" },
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
      childId: "kid_leo",
    },
    { memberId: "mem_2", personId: "per_tom", name: "Tom Ferreira", forChild: null, childId: null },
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
